/**
 * Open a DM addressed to the signer: a NIP-17 gift wrap (kind 1059 → seal 13
 * → rumor 14) or a legacy NIP-04 kind 4. The signer decrypts; this checks the
 * layers the way tollbooth-dpyc's receive side does: the seal is a kind-13
 * event signed by its pubkey, the rumor is kind 14 from that same pubkey, and
 * the rumor's id is its NIP-01 hash.
 */

import { getEventHash, verifyEvent, type Event as NostrEvent } from "nostr-tools";
import type { Signer } from "../signer.ts";

export interface OpenedDm {
  encryption: "nip44" | "nip04";
  /** Hex pubkey of whoever sent it: the seal's signer, or the kind-4 author. */
  senderPubkey: string;
  content: string;
  /** Rumor tags (NIP-17), or the kind-4 event's tags. */
  tags: string[][];
  createdAt: number;
  /** The rumor id (NIP-17) or event id (NIP-04): what a reply's `e` tag quotes. */
  id: string;
  /** The outer event's id, as relays know it. */
  wrapId: string;
}

export class DmOpenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DmOpenError";
  }
}

function json(text: string, what: string): Record<string, unknown> {
  try {
    const v = JSON.parse(text);
    if (v && typeof v === "object" && !Array.isArray(v)) return v as Record<string, unknown>;
  } catch { /* fall through */ }
  throw new DmOpenError(`The ${what} is not a JSON event.`);
}

const strTags = (t: unknown): string[][] =>
  Array.isArray(t) ? t.filter((x): x is string[] => Array.isArray(x) && x.every((s) => typeof s === "string")) : [];

export async function openDm(event: NostrEvent, signer: Signer): Promise<OpenedDm> {
  if (event.kind === 1059) {
    let sealText: string;
    try { sealText = await signer.nip44Decrypt(event.pubkey, event.content); } catch { throw new DmOpenError("This gift wrap is not addressed to this key."); }
    const seal = json(sealText, "seal") as unknown as NostrEvent;
    if (seal.kind !== 13) throw new DmOpenError(`Expected a kind 13 seal, got kind ${String(seal.kind)}.`);
    let sealed = false;
    try { sealed = verifyEvent({ ...seal }); } catch { sealed = false; }
    if (!sealed) throw new DmOpenError("The seal's signature does not verify.");
    let rumorText: string;
    try { rumorText = await signer.nip44Decrypt(seal.pubkey, seal.content); } catch { throw new DmOpenError("The seal does not open."); }
    const rumor = json(rumorText, "rumor");
    if (rumor.kind !== 14) throw new DmOpenError(`Expected a kind 14 message, got kind ${String(rumor.kind)}.`);
    if (rumor.pubkey !== seal.pubkey) throw new DmOpenError("The message's author is not the seal's signer.");
    if (typeof rumor.content !== "string" || typeof rumor.created_at !== "number") throw new DmOpenError("The message is malformed.");
    const tags = strTags(rumor.tags);
    const id = getEventHash({ kind: 14, pubkey: seal.pubkey, created_at: rumor.created_at, tags, content: rumor.content });
    if (rumor.id !== undefined && rumor.id !== id) throw new DmOpenError("The message's id is not its hash.");
    return { encryption: "nip44", senderPubkey: seal.pubkey, content: rumor.content, tags, createdAt: rumor.created_at, id, wrapId: event.id };
  }
  if (event.kind === 4) {
    let signed = false;
    try { signed = verifyEvent({ ...event }); } catch { signed = false; }
    if (!signed) throw new DmOpenError("The message's signature does not verify.");
    if (!signer.nip04Decrypt) throw new DmOpenError("This signer cannot read NIP-04 messages.");
    let content: string;
    try { content = await signer.nip04Decrypt(event.pubkey, event.content); } catch { throw new DmOpenError("This message is not addressed to this key."); }
    return { encryption: "nip04", senderPubkey: event.pubkey, content, tags: event.tags, createdAt: event.created_at, id: event.id, wrapId: event.id };
  }
  throw new DmOpenError(`Kind ${event.kind} is not a DM.`);
}
