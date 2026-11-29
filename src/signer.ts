/**
 * A Nostr signer: whatever holds the patron's key and can sign and encrypt
 * for them, without the page touching the key itself where it can avoid it.
 *
 * Four kinds share one interface:
 *   - `session`: the browser-held session nsec (`sessionNsec.ts`), read each
 *     time it is needed, never cached here.
 *   - `nip07`: a browser extension at `window.nostr` (Alby, nos2x, …).
 *   - `nip46`: a remote bunker (Amber, Clave, Pricing Studio) through
 *     nostr-tools' `BunkerSigner`.
 *   - `passkey`: a key wrapped under a WebAuthn PRF passkey (PasskeySigner).
 * `key` is a plain in-memory key, for tests and one-shot tools.
 *
 * NIP-44 encrypt and decrypt are required: Secure Courier speaks NIP-17. NIP-04
 * decrypt is optional and only reads legacy kind-4 DMs.
 */

import { finalizeEvent, getPublicKey, nip04, nip44, type EventTemplate, type VerifiedEvent } from "nostr-tools";
import { getSessionNsecBytes, hasSessionNsec } from "./sessionNsec.ts";

export type SignerKind = "key" | "session" | "nip07" | "nip46" | "passkey";

export interface Signer {
  readonly kind: SignerKind;
  /** Hex pubkey of the key that signs. */
  getPublicKey(): Promise<string>;
  signEvent(template: EventTemplate): Promise<VerifiedEvent>;
  nip44Encrypt(pubkeyHex: string, plaintext: string): Promise<string>;
  nip44Decrypt(pubkeyHex: string, ciphertext: string): Promise<string>;
  /** Reads a legacy NIP-04 kind-4 DM. Absent when the signer cannot. */
  nip04Decrypt?(pubkeyHex: string, ciphertext: string): Promise<string>;
}

/** The signing and encryption a raw secret key can do. Shared by `key`, `session` and the passkey worker. */
export function keyOps(sk: Uint8Array) {
  return {
    getPublicKey: () => getPublicKey(sk),
    signEvent: (t: EventTemplate) => finalizeEvent(t, sk),
    nip44Encrypt: (pub: string, text: string) => nip44.encrypt(text, nip44.getConversationKey(sk, pub)),
    nip44Decrypt: (pub: string, data: string) => nip44.decrypt(data, nip44.getConversationKey(sk, pub)),
    nip04Decrypt: (pub: string, data: string) => nip04.decrypt(sk, pub, data),
  };
}

/** A signer over a key held in memory. Copies the key; the caller may wipe its own. */
export function secretKeySigner(secretKey: Uint8Array): Signer {
  const ops = keyOps(Uint8Array.from(secretKey));
  return {
    kind: "key",
    getPublicKey: async () => ops.getPublicKey(),
    signEvent: async (t) => ops.signEvent(t),
    nip44Encrypt: async (p, s) => ops.nip44Encrypt(p, s),
    nip44Decrypt: async (p, s) => ops.nip44Decrypt(p, s),
    nip04Decrypt: async (p, s) => ops.nip04Decrypt(p, s),
  };
}

/** The session nsec, read from storage on each call so sign-out takes effect at once. */
export function sessionKeySigner(): Signer {
  const ops = () => keyOps(getSessionNsecBytes());
  return {
    kind: "session",
    getPublicKey: async () => ops().getPublicKey(),
    signEvent: async (t) => ops().signEvent(t),
    nip44Encrypt: async (p, s) => ops().nip44Encrypt(p, s),
    nip44Decrypt: async (p, s) => ops().nip44Decrypt(p, s),
    nip04Decrypt: async (p, s) => ops().nip04Decrypt(p, s),
  };
}

/** The part of a NIP-07 extension this package uses. */
export interface Nip07 {
  getPublicKey(): Promise<string>;
  signEvent(event: EventTemplate & { pubkey?: string }): Promise<VerifiedEvent>;
  nip44?: {
    encrypt(pubkey: string, plaintext: string): Promise<string>;
    decrypt?(pubkey: string, ciphertext: string): Promise<string>;
  };
  nip04?: { decrypt?(pubkey: string, ciphertext: string): Promise<string> };
}

export function nip07Extension(): Nip07 | undefined {
  return (globalThis as { nostr?: Nip07 }).nostr;
}

/**
 * The NIP-07 extension as a Signer, or null when there is none or it cannot
 * encrypt NIP-44. An extension without NIP-44 decrypt can still send; its
 * `nip44Decrypt` then throws, so it cannot read a courier request.
 */
export function nip07Signer(ext: Nip07 | undefined = nip07Extension()): Signer | null {
  const n44 = ext?.nip44;
  if (!ext || typeof n44?.encrypt !== "function") return null;
  const n04 = ext.nip04?.decrypt;
  return {
    kind: "nip07",
    getPublicKey: () => ext.getPublicKey(),
    signEvent: (t) => ext.signEvent(t),
    nip44Encrypt: (p, s) => n44.encrypt(p, s),
    nip44Decrypt: (p, s) => {
      if (typeof n44.decrypt !== "function") return Promise.reject(new Error("This extension cannot decrypt NIP-44."));
      return n44.decrypt(p, s);
    },
    ...(typeof n04 === "function" ? { nip04Decrypt: (p: string, s: string) => n04.call(ext.nip04, p, s) } : {}),
  };
}

/** What a NIP-46 bunker connection offers; nostr-tools' `BunkerSigner` fits. */
export interface BunkerLike {
  getPublicKey(): Promise<string>;
  signEvent(t: EventTemplate): Promise<VerifiedEvent>;
  nip44Encrypt(pubkey: string, plaintext: string): Promise<string>;
  nip44Decrypt(pubkey: string, ciphertext: string): Promise<string>;
  nip04Decrypt(pubkey: string, ciphertext: string): Promise<string>;
}

/** A connected NIP-46 bunker as a Signer. The key never leaves the bunker. */
export function nip46Signer(bunker: BunkerLike): Signer {
  return {
    kind: "nip46",
    getPublicKey: () => bunker.getPublicKey(),
    signEvent: (t) => bunker.signEvent(t),
    nip44Encrypt: (p, s) => bunker.nip44Encrypt(p, s),
    nip44Decrypt: (p, s) => bunker.nip44Decrypt(p, s),
    nip04Decrypt: (p, s) => bunker.nip04Decrypt(p, s),
  };
}

/**
 * Connect to a bunker from a `bunker://…` URL or a NIP-05 name and return it
 * as a Signer. `clientSecretKey` is this page's key for talking to the bunker
 * (not the patron's key); keep it to reconnect without a new approval.
 */
export async function connectBunker(
  input: string,
  clientSecretKey: Uint8Array,
  opts: { onauth?: (url: string) => void; timeoutMs?: number } = {},
): Promise<Signer & { close(): Promise<void> }> {
  const { BunkerSigner, parseBunkerInput } = await import("nostr-tools/nip46");
  const pointer = await parseBunkerInput(input.trim());
  if (!pointer) throw new Error("Not a bunker:// URL or a NIP-05 name with a bunker.");
  const bunker = BunkerSigner.fromBunker(clientSecretKey, pointer, { onauth: opts.onauth, timeout: opts.timeoutMs });
  await bunker.connect();
  return { ...nip46Signer(bunker), close: () => bunker.close() };
}

/** The signer this page has without asking: the session key, else a NIP-44 capable extension. */
export function defaultSigner(): Signer | null {
  if (hasSessionNsec()) return sessionKeySigner();
  return nip07Signer();
}
