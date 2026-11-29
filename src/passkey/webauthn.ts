/**
 * The two passkey ceremonies PasskeySigner needs: create one bound to a Nostr
 * pubkey, and evaluate its PRF.
 *
 * Discoverable (resident) credential, user verification required, rpId
 * `tollbooth-dpyc.com`, user.id = the 32-byte pubkey, so an unlock with no
 * credential list still says which key the patron picked.
 */

import { hexToBytes } from "@noble/hashes/utils.js";
import { fromBase64, hex, PRF_INPUT, toBase64 } from "./kek.ts";

/** The part of `navigator.credentials` used here; injected in tests. */
export interface Credentials {
  create(options: CredentialCreationOptions): Promise<Credential | null>;
  get(options: CredentialRequestOptions): Promise<Credential | null>;
}

export class PrfUnsupportedError extends Error {
  constructor() {
    super("This browser or passkey cannot derive a key (WebAuthn PRF). Use a Nostr extension or a bunker instead.");
    this.name = "PrfUnsupportedError";
  }
}

export function toBase64Url(bytes: Uint8Array): string {
  return toBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromBase64Url(text: string): Uint8Array {
  const b = text.replace(/-/g, "+").replace(/_/g, "/");
  return fromBase64(b + "=".repeat((4 - (b.length % 4)) % 4));
}

function challenge(): ArrayBuffer {
  return globalThis.crypto.getRandomValues(new Uint8Array(32)).buffer as ArrayBuffer;
}

function bytes(buf: ArrayBuffer | ArrayBufferView | undefined): Uint8Array | undefined {
  if (!buf) return undefined;
  return buf instanceof ArrayBuffer ? new Uint8Array(buf) : new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
}

interface PrfResults { prf?: { enabled?: boolean; results?: { first?: ArrayBuffer | ArrayBufferView } } }

function prfOf(cred: PublicKeyCredential): { enabled?: boolean; first?: Uint8Array } {
  const ext = cred.getClientExtensionResults() as PrfResults;
  return { enabled: ext.prf?.enabled, first: bytes(ext.prf?.results?.first) };
}

const prfInput = () => PRF_INPUT.slice().buffer as ArrayBuffer;

export interface CreatedPasskey {
  credentialId: string;
  /** Present when the authenticator evaluated PRF at creation; otherwise call `evaluatePrf`. */
  prf?: Uint8Array;
}

export async function createPasskey(opts: {
  credentials: Credentials;
  rpId: string;
  pubkey: string;
  userName: string;
  rpName?: string;
}): Promise<CreatedPasskey> {
  const cred = await opts.credentials.create({
    publicKey: {
      rp: { id: opts.rpId, name: opts.rpName ?? "Tollbooth Courier" },
      user: { id: hexToBytes(opts.pubkey).buffer as ArrayBuffer, name: opts.userName, displayName: opts.userName },
      challenge: challenge(),
      pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
      // Discoverable, UV required (the PRF is the UV hmac-secret). No
      // authenticatorAttachment or hints: the OS sheet may offer every
      // provider on the device (Apple Passwords, 1Password, and others).
      authenticatorSelection: { residentKey: "required", requireResidentKey: true, userVerification: "required" },
      extensions: { prf: { eval: { first: prfInput() } } } as AuthenticationExtensionsClientInputs,
    },
  }) as PublicKeyCredential | null;
  if (!cred) throw new Error("No passkey was created.");
  const prf = prfOf(cred);
  // enabled===false, or a missing flag, only means create did not evaluate
  // PRF. Some providers still yield results on get(); the caller must try
  // evaluatePrf for this credential and throw only when that also has none.
  return { credentialId: toBase64Url(new Uint8Array(cred.rawId)), prf: prf.first };
}

export interface PrfAssertion {
  credentialId: string;
  /** Hex pubkey from the credential's user handle, when the authenticator returns it. */
  pubkey?: string;
  prf: Uint8Array;
}

/**
 * Ask the patron to verify with a passkey and return its PRF output. With no
 * `credentialIds` (or an empty list) allowCredentials is empty, so the OS
 * sheet lists every discoverable passkey for `rpId` — whatever providers the
 * user has on the device. After create(), pass only the new credential's id.
 */
export async function evaluatePrf(opts: {
  credentials: Credentials;
  rpId: string;
  credentialIds?: string[];
}): Promise<PrfAssertion> {
  const cred = await opts.credentials.get({
    publicKey: {
      rpId: opts.rpId,
      challenge: challenge(),
      userVerification: "required",
      allowCredentials: (opts.credentialIds ?? []).map((id) => ({
        type: "public-key" as const, id: fromBase64Url(id).buffer as ArrayBuffer,
      })),
      // No hints and no authenticatorAttachment: do not exclude a provider.
      extensions: { prf: { eval: { first: prfInput() } } } as AuthenticationExtensionsClientInputs,
    },
  }) as PublicKeyCredential | null;
  if (!cred) throw new Error("No passkey was chosen.");
  const prf = prfOf(cred).first;
  if (!prf) throw new PrfUnsupportedError();
  const handle = bytes((cred.response as AuthenticatorAssertionResponse).userHandle ?? undefined);
  return {
    credentialId: toBase64Url(new Uint8Array(cred.rawId)),
    pubkey: handle && handle.length === 32 ? hex(handle) : undefined,
    prf,
  };
}
