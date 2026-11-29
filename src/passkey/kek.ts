/**
 * The passkey key-encryption key, and the wrap it puts on an nsec.
 *
 * A WebAuthn PRF passkey gives the same 32 secret bytes for the same input on
 * every unlock, and only after user verification. HKDF-SHA256 (salt
 * `tollbooth-courier/kek/v1`) turns them into a non-extractable AES-GCM-256
 * key. The nsec is wrapped under it with a fresh 96-bit IV, and the AAD binds
 * the wrap to its version and pubkey, so a record cannot be relabelled as
 * another key.
 *
 * Runs in the key-holder Worker. Nothing here stores or sends anything.
 */

import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { getPublicKey } from "nostr-tools";

export const COURIER_RP_ID = "tollbooth-dpyc.com";
export const KEK_SALT = "tollbooth-courier/kek/v1";
const KEK_INFO = "tollbooth-courier/nsec-wrap/aes-gcm-256";
const WRAP_AAD = "tollbooth-courier/nsec/v1:";
/** The PRF input every unlock evaluates. Fixed, so the output is too. */
export const PRF_INPUT: Uint8Array = sha256(new TextEncoder().encode("tollbooth-courier/prf/v1"));

export interface WrappedKey {
  v: 1;
  /** Hex pubkey of the wrapped nsec. */
  pubkey: string;
  /** Base64 AES-GCM IV (12 bytes) and ciphertext with tag. */
  iv: string;
  ct: string;
}

const enc = new TextEncoder();
const subtle = () => globalThis.crypto.subtle;

export function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

export function fromBase64(text: string): Uint8Array {
  const s = atob(text);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

function ab(bytes: Uint8Array): ArrayBuffer {
  return bytes.slice().buffer as ArrayBuffer;
}

/** The AES-GCM key a PRF output derives. Non-extractable. */
export async function deriveKek(prfOutput: Uint8Array): Promise<CryptoKey> {
  if (prfOutput.length < 32) throw new Error("PRF output is too short.");
  const ikm = await subtle().importKey("raw", ab(prfOutput), "HKDF", false, ["deriveKey"]);
  return subtle().deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: ab(enc.encode(KEK_SALT)), info: ab(enc.encode(KEK_INFO)) },
    ikm, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"],
  );
}

export async function wrapSecretKey(kek: CryptoKey, sk: Uint8Array): Promise<WrappedKey> {
  if (sk.length !== 32) throw new Error("A Nostr secret key is 32 bytes.");
  const pubkey = getPublicKey(sk);
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await subtle().encrypt(
    { name: "AES-GCM", iv: ab(iv), additionalData: ab(enc.encode(WRAP_AAD + pubkey)) }, kek, ab(sk),
  ));
  return { v: 1, pubkey, iv: toBase64(iv), ct: toBase64(ct) };
}

/** The nsec bytes, or a throw if the passkey, the record or its pubkey is wrong. */
export async function unwrapSecretKey(kek: CryptoKey, wrapped: WrappedKey): Promise<Uint8Array> {
  if (wrapped.v !== 1) throw new Error(`Unknown wrap version ${String(wrapped.v)}.`);
  let plain: ArrayBuffer;
  try {
    plain = await subtle().decrypt(
      { name: "AES-GCM", iv: ab(fromBase64(wrapped.iv)), additionalData: ab(enc.encode(WRAP_AAD + wrapped.pubkey)) },
      kek, ab(fromBase64(wrapped.ct)),
    );
  } catch {
    throw new Error("This passkey does not open this key.");
  }
  const sk = new Uint8Array(plain);
  if (sk.length !== 32 || getPublicKey(sk) !== wrapped.pubkey) {
    sk.fill(0);
    throw new Error("The unwrapped key does not match its pubkey.");
  }
  return sk;
}

/** Hex of bytes, for user.id / userHandle comparisons. */
export const hex = bytesToHex;
