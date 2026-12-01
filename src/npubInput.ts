/**
 * Reading an npub someone typed or pasted, and what Nostr says about it.
 *
 * Pure parsing first (`npubFromInput`, `npubsFromText`), then the two lookups a
 * field makes for each npub it holds: the public kind-0 profile, read by the
 * operator (`get_nostr_profile`, free and unproven), and the NIP-05 check, made
 * from the browser to the domain the address names.
 */

import { nip19 } from "nostr-tools";

import { getNostrProfile, type Kind0 } from "./standardTools.ts";

/** What a typed text is: an npub, a NIP-05 address to resolve, or why it is neither. */
export type NpubReading =
  | { npub: string }
  | { address: string }
  | { problem: "empty" | "secret" | "notNpub" };

const HEX_KEY = /^[0-9a-f]{64}$/i;

/**
 * Thrown by `npubToHex` for bech32 that reads cleanly but is not an npub of a
 * 32-byte key: an nsec, a note, an nprofile, or an npub of the wrong length.
 */
export class NotAnNpubError extends Error {
  constructor(text: string) {
    super(`Not an npub: ${text.slice(0, 24)}`);
    this.name = "NotAnNpubError";
  }
}

/**
 * The 64-hex public key an exact `npub1…` names. Strict where `npubFromInput`
 * is forgiving: nothing is trimmed, and no `nostr:`, hex key, nprofile or NIP-05
 * address is read as one. An all-uppercase npub is accepted, as bech32 allows
 * and as the front ends always have; mixed case is not.
 *
 * Text that is not bech32 at all throws nostr-tools' own error, which says what
 * is wrong (checksum, letter, case). Bech32 of any other kind or length throws
 * `NotAnNpubError`, so a caller can word that case itself.
 */
export function npubToHex(text: string): string {
  const decoded = nip19.decode(text);
  if (decoded.type === "npub" && HEX_KEY.test(decoded.data)) return decoded.data;
  throw new NotAnNpubError(text);
}

/** True when `npubToHex` would read the text: an exact npub of a 32-byte key. */
export function isNpub(text: string): boolean {
  try {
    npubToHex(text);
    return true;
  } catch {
    return false;
  }
}
/** name@domain, as NIP-05 allows: a local part of a-z0-9-_. and a dotted domain. */
const ADDRESS = /^([a-z0-9._-]+)@((?:[a-z0-9-]+\.)+[a-z]{2,})$/i;

/** One typed or pasted npub, in any of the forms people copy one in. */
export function npubFromInput(text: string): NpubReading {
  let word = text.trim().replace(/^nostr:/i, "");
  if (!word) return { problem: "empty" };
  if (/^nsec1/i.test(word)) return { problem: "secret" };
  if (HEX_KEY.test(word)) return { npub: nip19.npubEncode(word.toLowerCase()) };
  if (ADDRESS.test(word)) return { address: word.toLowerCase() };
  word = word.toLowerCase();
  try {
    const decoded = nip19.decode(word);
    if (decoded.type === "npub") return { npub: word };
    if (decoded.type === "nprofile") return { npub: nip19.npubEncode(decoded.data.pubkey) };
  } catch {
    // Not bech32: said below.
  }
  return { problem: "notNpub" };
}

/** Each word of a pasted list, read on its own: spaces, commas, semicolons and lines all separate. */
export function npubsFromText(text: string): NpubReading[] {
  return text.split(/[\s,;]+/).filter(Boolean).map(npubFromInput);
}

/** `list` with `more` added after it, each npub once, keeping the first order. */
export function withNpubs(list: readonly string[], more: readonly string[]): string[] {
  return [...new Set([...list, ...more])];
}

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/**
 * What asking a NIP-05 address's domain found: the hex key it names, or why
 * there is none. `unknown`: the domain answered, and names no such key.
 * `unreachable`: nothing came back (offline, or no such host). `blocked`: the
 * domain is up but does not let a browser read its nostr.json (no CORS header).
 * `garbled`: the domain answered with something that is no nostr.json.
 */
export type Nip05Lookup = { key: string } | { problem: "unknown" | "unreachable" | "blocked" | "garbled" };

/** The one way the browser asks a domain anything: no cookies, no referrer, no redirects. */
const ASK: RequestInit = { redirect: "error", credentials: "omit", referrerPolicy: "no-referrer" };

/**
 * Look a NIP-05 address up at `https://<domain>/.well-known/nostr.json`, and
 * nowhere else. A fetch that fails is asked once more without CORS: an opaque
 * answer means the host is up and only the browser was refused, which is a
 * different fix (the domain's) from being offline (the user's).
 */
export async function lookupNip05(address: string, fetcher: Fetch = fetch): Promise<Nip05Lookup> {
  const m = ADDRESS.exec(address.trim());
  if (!m) return { problem: "unknown" };
  const [, name, domain] = m;
  const url = `https://${domain}/.well-known/nostr.json?name=${encodeURIComponent(name)}`;
  let r: Response;
  try {
    r = await fetcher(url, ASK);
  } catch {
    try {
      await fetcher(url, { ...ASK, mode: "no-cors" });
      return { problem: "blocked" };
    } catch {
      return { problem: "unreachable" };
    }
  }
  if (r.status === 404) return { problem: "unknown" };
  if (!r.ok) return { problem: "garbled" };
  let body: { names?: Record<string, unknown> };
  try {
    body = (await r.json()) as typeof body;
  } catch {
    return { problem: "garbled" };
  }
  const key = body?.names?.[name] ?? body?.names?.[name.toLowerCase()];
  if (key === undefined) return { problem: "unknown" };
  return typeof key === "string" && HEX_KEY.test(key) ? { key: key.toLowerCase() } : { problem: "garbled" };
}

/** The hex key a NIP-05 address names, or null: `lookupNip05` without the reason. */
export async function resolveNip05(address: string, fetcher: Fetch = fetch): Promise<string | null> {
  const found = await lookupNip05(address, fetcher);
  return "key" in found ? found.key : null;
}

/** True when the address names exactly this npub's key. */
export async function nip05Names(address: string, npub: string, fetcher: Fetch = fetch): Promise<boolean> {
  const key = await resolveNip05(address, fetcher);
  if (!key) return false;
  try {
    return npubToHex(npub) === key;
  } catch {
    return false;
  }
}

/** What a chiclet shows for one npub. */
export interface NpubCard {
  name: string;
  picture: string;
  /** The profile's NIP-05 address, when it has one. */
  nip05: string;
  /** The address was checked and names this key. */
  verified: boolean;
}

const cards = new Map<string, Promise<NpubCard>>();

/** The card for an npub, looked up once per page load. A lookup that fails yields a bare card. */
export function npubCard(npub: string): Promise<NpubCard> {
  let card = cards.get(npub);
  if (!card) {
    card = (async () => {
      let profile: Kind0 = {};
      try {
        profile = (await getNostrProfile(npub, { bestEffort: true })).profile ?? {};
      } catch {
        profile = {};
      }
      const nip05 = typeof profile.nip05 === "string" ? profile.nip05.trim().replace(/^_@/, "") : "";
      const address = nip05.includes("@") ? nip05 : nip05 ? `_@${nip05}` : "";
      return {
        name: (profile.display_name || profile.name || "").trim().slice(0, 80),
        picture: typeof profile.picture === "string" && /^https:\/\//.test(profile.picture) ? profile.picture : "",
        nip05,
        verified: address ? await nip05Names(address, npub) : false,
      };
    })();
    cards.set(npub, card);
  }
  return card;
}

/** A stable hue from an npub, so the same person wears the same colour everywhere. */
export function npubHue(npub: string): number {
  let h = 0;
  for (const c of npub) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 360;
}
