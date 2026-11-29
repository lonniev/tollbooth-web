import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getPublicKey, nip19 } from "nostr-tools";

import { recipientPubkeyHex } from "./nostrDm.ts";
import { isNpub, nip05Names, NotAnNpubError, npubToHex } from "./npubInput.ts";

/** Every shape of text a site has been handed where an npub belongs. NSEC is NPUB's own secret key. */
const SECRET = new Uint8Array(32).fill(7);
const HEX = getPublicKey(SECRET);
const NPUB = nip19.npubEncode(HEX);
const INPUTS: Record<string, unknown> = {
  valid: NPUB,
  uppercase: NPUB.toUpperCase(),
  mixedCase: `N${NPUB.slice(1)}`,
  hex: HEX,
  leadingSpace: ` ${NPUB}`,
  trailingWhitespace: `${NPUB}\n`,
  nostrUri: `nostr:${NPUB}`,
  badChecksum: NPUB.slice(0, -1) + (NPUB.endsWith("q") ? "p" : "q"),
  nsec: nip19.nsecEncode(SECRET),
  note: nip19.noteEncode("22".repeat(32)),
  nprofile: nip19.nprofileEncode({ pubkey: HEX, relays: [] }),
  npub33Bytes: nip19.encodeBytes("npub", new Uint8Array(33).fill(0x33)),
  npub31Bytes: nip19.encodeBytes("npub", new Uint8Array(31).fill(0x31)),
  truncated: "npub1abc123",
  empty: "",
  null: null,
};

/** What `fn` returns for each input, or the message it throws. */
function outcomes(fn: (text: string) => unknown): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(INPUTS).map(([name, text]) => {
      try {
        return [name, fn(text as string)];
      } catch (e) {
        return [name, `throws ${(e as Error).message}`];
      }
    }),
  );
}

describe("the npub decodes the SDK made before npubToHex", () => {
  it("recipientPubkeyHex trims, wants a lowercase npub1 and a 64-hex key", () => {
    const mustBeNpub = "throws Recipient must be an npub1… address.";
    const unreadable = "throws Could not read that npub.";
    assert.deepEqual(outcomes(recipientPubkeyHex), {
      valid: HEX,
      uppercase: mustBeNpub,
      mixedCase: mustBeNpub,
      hex: mustBeNpub,
      leadingSpace: HEX,
      trailingWhitespace: HEX,
      nostrUri: mustBeNpub,
      badChecksum: unreadable,
      nsec: mustBeNpub,
      note: mustBeNpub,
      nprofile: mustBeNpub,
      npub33Bytes: unreadable,
      npub31Bytes: unreadable,
      truncated: unreadable,
      empty: mustBeNpub,
      null: "throws Cannot read properties of null (reading 'trim')",
    });
  });

  it("nip05Names is true only for an npub whose key the address names", async () => {
    const answers = (key: string) => async () => new Response(JSON.stringify({ names: { ada: key } }), { status: 200 });
    const seen: Record<string, boolean> = {};
    for (const [name, text] of Object.entries(INPUTS)) seen[name] = await nip05Names("ada@example.org", text as string, answers(HEX));
    assert.deepEqual(seen, {
      valid: true, uppercase: true, mixedCase: false, hex: false, leadingSpace: false, trailingWhitespace: false,
      nostrUri: false, badChecksum: false, nsec: false, note: false, nprofile: false, npub33Bytes: false,
      npub31Bytes: false, truncated: false, empty: false, null: false,
    });
  });
});

describe("npubToHex", () => {
  it("reads an exact npub, all-lowercase or all-uppercase, and nothing more forgiving", () => {
    /** Text that is not bech32 gets nostr-tools' own message, passed through unchanged. */
    const asNostrTools = (text: unknown) => {
      try {
        nip19.decode(text as string);
        return "decodes";
      } catch (e) {
        return `throws ${(e as Error).message}`;
      }
    };
    const notAnNpub = (name: string) => `throws Not an npub: ${(INPUTS[name] as string).slice(0, 24)}`;
    assert.deepEqual(outcomes(npubToHex), {
      valid: HEX,
      uppercase: HEX,
      mixedCase: asNostrTools(INPUTS.mixedCase),
      hex: asNostrTools(INPUTS.hex),
      leadingSpace: asNostrTools(INPUTS.leadingSpace),
      trailingWhitespace: asNostrTools(INPUTS.trailingWhitespace),
      nostrUri: asNostrTools(INPUTS.nostrUri),
      badChecksum: asNostrTools(INPUTS.badChecksum),
      nsec: notAnNpub("nsec"),
      note: notAnNpub("note"),
      nprofile: notAnNpub("nprofile"),
      npub33Bytes: notAnNpub("npub33Bytes"),
      npub31Bytes: notAnNpub("npub31Bytes"),
      truncated: asNostrTools(INPUTS.truncated),
      empty: asNostrTools(INPUTS.empty),
      null: asNostrTools(INPUTS.null),
    });
  });

  it("refuses an nsec with its own error rather than decoding the secret, so a site can word it", () => {
    assert.throws(() => npubToHex(INPUTS.nsec as string), NotAnNpubError);
    assert.throws(() => npubToHex(INPUTS.badChecksum as string), (e) => !(e instanceof NotAnNpubError));
  });
});

describe("isNpub", () => {
  it("is true exactly where npubToHex reads the text", () => {
    for (const [name, text] of Object.entries(INPUTS)) {
      let reads = true;
      try {
        npubToHex(text as string);
      } catch {
        reads = false;
      }
      assert.equal(isNpub(text as string), reads, name);
    }
  });
});
