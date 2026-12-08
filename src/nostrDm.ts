/**
 * A Nostr direct message from the signed-in npub, sent from the browser.
 *
 * NIP-17: the message is a kind-14 rumor, sealed (kind 13) by the sender and
 * gift-wrapped (kind 1059) under a throwaway key, once to the recipient and
 * once to the sender, so the sender's own client shows what was sent. The
 * sender is any `Signer` (`signer.ts`): by default the session key, or a
 * NIP-07 extension that can encrypt NIP-44. No key leaves the page; relays
 * see only ciphertext.
 *
 * Relays: the recipient's kind-10050 inbox relays, where it lists any, and
 * the shared `DM_RELAYS`, unless the caller names the relays (a Secure Courier
 * reply goes to its rendezvous relay only).
 */

import { finalizeEvent, generateSecretKey, getEventHash, nip44, type Event as NostrEvent } from "nostr-tools";
import { SimplePool } from "nostr-tools/pool";
import { translate } from "./i18n/index.ts";
import { npubToHex } from "./npubInput.ts";
import { defaultSigner, type Signer } from "./signer.ts";

/** Public write relays every DM goes to. */
export const DM_RELAYS = [
  "wss://relay.damus.io",
  "wss://nos.lol",
  "wss://relay.primal.net",
  "wss://offchain.pub",
] as const;

/** How long to wait for a recipient's inbox relay list. */
const INBOX_WAIT_MS = 3000;

/** The signed-in npub can sign a DM here: a session key, or a NIP-07 signer that encrypts NIP-44. */
export function canSendDm(): boolean {
  return defaultSigner() !== null;
}

export function recipientPubkeyHex(npubBech32: string): string {
  const trimmed = npubBech32.trim();
  if (!trimmed.startsWith("npub1")) throw new Error(translate("dm.recipientMustBeNpub"));
  try {
    return npubToHex(trimmed);
  } catch {
    throw new Error(translate("dm.npubUnreadable"));
  }
}

export interface DmResult {
  ok: number;
  total: number;
  /** Relays that took the recipient's wrap. */
  accepted: string[];
  /** Short per-relay failure notes; never the message. */
  errors: string[];
}

export type Publish = (wrap: NostrEvent, relays: readonly string[]) => Promise<DmResult>;
export type InboxLookup = (pubkeyHex: string) => Promise<string[]>;

const nowSeconds = () => Math.floor(Date.now() / 1000);

/**
 * The kind-1059 gift wrap of `seal` for `recipientHex`, from a throwaway key,
 * stamped with the real time.
 *
 * NIP-59 suggests blurring the seal's and wrap's times up to two days back
 * (nostr-tools' `createWrap` does). We do not: DM relays drop or never serve an
 * event that looks old (memlay, behind relay.snort.social, silently lost wraps
 * backdated 45 hours or more while acknowledging them), and an old-looking wrap
 * is a reply that never arrives. Delivery matters here; the wrap's author, the
 * seal and the rumor stay hidden and encrypted, which is the confidentiality
 * NIP-17 is for. Readers still look three days back, for other clients' wraps.
 */
function giftWrap(seal: NostrEvent, recipientHex: string): NostrEvent {
  const throwaway = generateSecretKey();
  return finalizeEvent({
    kind: 1059,
    content: nip44.encrypt(JSON.stringify(seal), nip44.getConversationKey(throwaway, recipientHex)),
    created_at: nowSeconds(),
    tags: [["p", recipientHex]],
  }, throwaway);
}

/**
 * `body` from the signer to `to`, NIP-17 wrapped: the recipient's wrap, and the
 * sender's own copy. `tags` ride on the rumor after its `p` tag, encrypted.
 */
export async function wrapDm(
  signer: Signer, body: string, to: string, tags: string[][] = [],
): Promise<{ toThem: NostrEvent; toMe: NostrEvent }> {
  const me = await signer.getPublicKey();
  const rumor = {
    kind: 14, content: body, tags: [["p", to], ...tags],
    created_at: nowSeconds(), pubkey: me, id: "",
  };
  rumor.id = getEventHash(rumor);
  const seal = async (who: string) => signer.signEvent({
    kind: 13, tags: [],
    created_at: nowSeconds(),
    content: await signer.nip44Encrypt(who, JSON.stringify(rumor)),
  });
  return { toThem: giftWrap(await seal(to), to), toMe: giftWrap(await seal(me), me) };
}

async function inboxRelays(pubkeyHex: string): Promise<string[]> {
  const pool = new SimplePool();
  try {
    const found = await pool.querySync([...DM_RELAYS], { kinds: [10050], authors: [pubkeyHex], limit: 1 }, { maxWait: INBOX_WAIT_MS });
    const newest = found.sort((a, b) => b.created_at - a.created_at)[0];
    return (newest?.tags ?? []).filter((t) => t[0] === "relay" && /^wss:\/\//.test(t[1] ?? "")).map((t) => t[1]).slice(0, 5);
  } catch {
    return [];
  } finally {
    try { pool.close([...DM_RELAYS]); } catch { /* already quiet */ }
  }
}

async function poolPublish(wrap: NostrEvent, relays: readonly string[]): Promise<DmResult> {
  const pool = new SimplePool();
  const accepted: string[] = [];
  const errors: string[] = [];
  try {
    const settled = await Promise.allSettled(pool.publish([...relays], wrap));
    settled.forEach((r, i) => {
      const url = relays[i] ?? `relay-${i}`;
      if (r.status === "fulfilled") accepted.push(url);
      else errors.push(`${url}: refused`);
    });
  } finally {
    try { pool.close([...relays]); } catch { /* already quiet */ }
  }
  return { ok: accepted.length, total: relays.length, accepted, errors };
}

/**
 * Send `body` to `to` (an npub) as the signed-in npub. Throws on a bad npub or
 * no signer; a relay that refuses is reported in the result. The sender's copy
 * is best effort and never changes the result.
 */
export async function sendDm(opts: {
  to: string;
  body: string;
  /** Who signs. Defaults to the session key, else a NIP-07 extension. */
  signer?: Signer;
  /** Private rumor tags, e.g. a courier reply's `e` tag. */
  tags?: string[][];
  /** Publish only here, with no inbox lookup. */
  relays?: readonly string[];
  /** Also send the sender's own copy (default true). */
  copyToSelf?: boolean;
  /** Injected for tests; the real path fans out with a SimplePool. */
  publish?: Publish;
  lookup?: InboxLookup;
}): Promise<DmResult> {
  const to = recipientPubkeyHex(opts.to);
  const signer = opts.signer ?? defaultSigner();
  if (!signer) throw new Error(translate("dm.noSigner"));
  const { toThem, toMe } = await wrapDm(signer, opts.body, to, opts.tags);
  const publish = opts.publish ?? poolPublish;
  const copy = opts.copyToSelf ?? true;
  if (opts.relays) {
    const result = await publish(toThem, opts.relays);
    if (copy) await publish(toMe, opts.relays).catch(() => undefined);
    return result;
  }
  const lookup = opts.lookup ?? inboxRelays;
  const [theirs, mine] = await Promise.all([lookup(to), copy ? lookup(toMe.tags.find((t) => t[0] === "p")?.[1] ?? "") : []]);
  const relays = (extra: string[]) => [...new Set([...extra, ...DM_RELAYS])];
  const result = await publish(toThem, relays(theirs));
  if (copy) await publish(toMe, relays(mine)).catch(() => undefined);
  return result;
}
