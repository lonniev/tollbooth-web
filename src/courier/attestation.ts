/**
 * Verify an operator's provenance attestation, exactly as tollbooth-dpyc's
 * `identity_proof.verify_provenance_attestation` does.
 *
 * A courier request may be delivered from a throwaway key. The attestation in
 * its private `attestation` rumor tag is a kind-27235 event the operator signs
 * with its registered key, binding the delivering key (`sender`), the patron
 * (`subject`), the service and the one-time nonce (`challenge`). This checks
 * the signature and the bound facts only. Whether `operatorPubkeyHex` is a
 * registered DPYC operator is the caller's question.
 */

import { getEventHash, verifyEvent, type Event as NostrEvent } from "nostr-tools";

export const PROOF_EVENT_KIND = 27235;
export const PROVENANCE_ATTESTATION_TOOL = "npub_proof_request";
export const MAX_PROOF_JSON_BYTES = 64 * 1024;

export type AttestationReason =
  | "ok" | "malformed" | "bad_signature" | "wrong_kind" | "not_attestation"
  | "sender_mismatch" | "subject_mismatch" | "challenge_mismatch";

export interface AttestationVerdict {
  valid: boolean;
  /** The signer, whenever the signature verified, even if a bound field did not match. */
  operatorPubkeyHex: string | null;
  reason: AttestationReason;
  /** What the operator signed in to show the patron, when present. */
  service?: string;
  statedReason?: string;
  origin?: string;
  verifyAt?: string;
}

const isEventShape = (e: unknown): e is NostrEvent => {
  const x = e as Record<string, unknown>;
  return !!x && typeof x === "object" && typeof x.pubkey === "string"
    && typeof x.sig === "string" && typeof x.kind === "number" && typeof x.created_at === "number"
    && typeof x.content === "string" && Array.isArray(x.tags)
    && x.tags.every((t) => Array.isArray(t) && t.every((s) => typeof s === "string"));
};

export function verifyProvenanceAttestation(
  attestationJson: unknown,
  expected: { senderPubkeyHex: string; subjectNpub: string; challenge: string },
): AttestationVerdict {
  const verdict = (reason: AttestationReason, operatorPubkeyHex: string | null = null): AttestationVerdict =>
    ({ valid: reason === "ok", operatorPubkeyHex, reason });
  if (typeof attestationJson !== "string" || new TextEncoder().encode(attestationJson).length > MAX_PROOF_JSON_BYTES) {
    return verdict("malformed");
  }
  let event: unknown;
  try { event = JSON.parse(attestationJson); } catch { return verdict("malformed"); }
  if (!isEventShape(event)) return verdict("malformed");
  let signed = false;
  // Like pynostr's Event.from_dict + verify: the id is recomputed, never taken from the JSON.
  try { signed = verifyEvent({ ...event, id: getEventHash(event) }); } catch { signed = false; }
  if (!signed) return verdict("bad_signature");
  const signer = event.pubkey;
  if (event.kind !== PROOF_EVENT_KIND) return verdict("wrong_kind", signer);
  const tag = (name: string) => event.tags.find((t) => t.length >= 2 && t[0] === name)?.[1];
  if (tag("u") !== PROVENANCE_ATTESTATION_TOOL) return verdict("not_attestation", signer);
  if (tag("sender") !== expected.senderPubkeyHex) return verdict("sender_mismatch", signer);
  if (tag("subject") !== expected.subjectNpub) return verdict("subject_mismatch", signer);
  if (tag("challenge") !== expected.challenge) return verdict("challenge_mismatch", signer);
  const ok = verdict("ok", signer);
  const extras: [keyof AttestationVerdict, string][] = [["service", "service"], ["statedReason", "reason"], ["origin", "origin"], ["verifyAt", "verify_at"]];
  for (const [key, name] of extras) {
    const v = tag(name);
    if (v !== undefined) (ok as unknown as Record<string, string>)[key] = v;
  }
  return ok;
}
