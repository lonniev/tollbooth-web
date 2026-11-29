// One Signer interface over the session key, a NIP-07 extension, a NIP-46 bunker and a raw key.

import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { finalizeEvent, generateSecretKey, getPublicKey, nip04, nip19, nip44, verifyEvent, type Event as NostrEvent } from "nostr-tools";
import { unwrapEvent } from "nostr-tools/nip59";
import { configureTollbooth } from "./config.ts";
import { sendDm } from "./nostrDm.ts";
import { clearSessionNsec, setSessionNsec } from "./sessionNsec.ts";
import {
  defaultSigner, keyOps, nip07Signer, nip46Signer, secretKeySigner, sessionKeySigner, type Nip07, type Signer,
} from "./signer.ts";

const kept = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, String(v)),
    removeItem: (k: string) => void kept.delete(k),
  },
});
const g = globalThis as { nostr?: unknown };

function extension(sk: Uint8Array, opts: { decrypt?: boolean; nip04?: boolean } = {}): Nip07 {
  const ops = keyOps(sk);
  return {
    getPublicKey: async () => getPublicKey(sk),
    signEvent: async (e) => finalizeEvent(e, sk),
    nip44: {
      encrypt: async (p, t) => ops.nip44Encrypt(p, t),
      ...(opts.decrypt === false ? {} : { decrypt: async (p: string, t: string) => ops.nip44Decrypt(p, t) }),
    },
    ...(opts.nip04 ? { nip04: { decrypt: async (p: string, t: string) => ops.nip04Decrypt(p, t) } } : {}),
  };
}

function bunker(sk: Uint8Array) {
  const ops = keyOps(sk);
  const calls: string[] = [];
  const log = <T>(name: string, v: T) => { calls.push(name); return v; };
  return {
    calls,
    getPublicKey: async () => log("get_public_key", ops.getPublicKey()),
    signEvent: async (t: Parameters<typeof ops.signEvent>[0]) => log("sign_event", ops.signEvent(t)),
    nip44Encrypt: async (p: string, t: string) => log("nip44_encrypt", ops.nip44Encrypt(p, t)),
    nip44Decrypt: async (p: string, t: string) => log("nip44_decrypt", ops.nip44Decrypt(p, t)),
    nip04Decrypt: async (p: string, t: string) => log("nip04_decrypt", ops.nip04Decrypt(p, t)),
  };
}

/** Every signer must sign as its key and talk NIP-44 both ways with a peer. */
async function behavesAs(signer: Signer, sk: Uint8Array) {
  const peer = generateSecretKey();
  const peerPub = getPublicKey(peer);
  assert.equal(await signer.getPublicKey(), getPublicKey(sk));
  const ev = await signer.signEvent({ kind: 1, created_at: 1, tags: [], content: "hi" });
  assert.ok(verifyEvent(ev));
  assert.equal(ev.pubkey, getPublicKey(sk));
  const sent = await signer.nip44Encrypt(peerPub, "to peer");
  assert.equal(nip44.decrypt(sent, nip44.getConversationKey(peer, getPublicKey(sk))), "to peer");
  const back = nip44.encrypt("from peer", nip44.getConversationKey(peer, getPublicKey(sk)));
  assert.equal(await signer.nip44Decrypt(peerPub, back), "from peer");
}

describe("signers", () => {
  beforeEach(() => { kept.clear(); delete g.nostr; configureTollbooth({ slug: "cm", appName: "CM", mcpUrl: "/mcp" }); });

  it("a raw key signer copies its key, so wiping the caller's copy changes nothing", async () => {
    const sk = generateSecretKey();
    const mine = Uint8Array.from(sk);
    const s = secretKeySigner(mine);
    mine.fill(0);
    assert.equal(s.kind, "key");
    await behavesAs(s, sk);
    const other = generateSecretKey();
    const ct = await nip04.encrypt(other, getPublicKey(sk), "legacy");
    assert.equal(await s.nip04Decrypt!(getPublicKey(other), ct), "legacy");
  });

  it("the session signer reads the session key each time, so sign-out stops it", async () => {
    const sk = generateSecretKey();
    setSessionNsec(nip19.nsecEncode(sk));
    const s = sessionKeySigner();
    await behavesAs(s, sk);
    clearSessionNsec();
    await assert.rejects(s.getPublicKey(), /No session nsec/);
  });

  it("a NIP-07 extension signs and talks NIP-44; NIP-04 only where the extension has it", async () => {
    const sk = generateSecretKey();
    const s = nip07Signer(extension(sk))!;
    assert.equal(s.kind, "nip07");
    await behavesAs(s, sk);
    assert.equal(s.nip04Decrypt, undefined);
    const other = generateSecretKey();
    const withLegacy = nip07Signer(extension(sk, { nip04: true }))!;
    const ct = await nip04.encrypt(other, getPublicKey(sk), "old style");
    assert.equal(await withLegacy.nip04Decrypt!(getPublicKey(other), ct), "old style");
  });

  it("an extension that cannot encrypt NIP-44 is no signer; one that cannot decrypt says so", async () => {
    assert.equal(nip07Signer(undefined), null);
    assert.equal(nip07Signer({ getPublicKey: async () => "", signEvent: async () => ({}) as never }), null);
    const s = nip07Signer(extension(generateSecretKey(), { decrypt: false }))!;
    await assert.rejects(s.nip44Decrypt("00".repeat(32), "x"), /cannot decrypt NIP-44/);
  });

  it("a NIP-46 bunker does every operation remotely", async () => {
    const sk = generateSecretKey();
    const b = bunker(sk);
    const s = nip46Signer(b);
    assert.equal(s.kind, "nip46");
    await behavesAs(s, sk);
    assert.deepEqual(new Set(b.calls), new Set(["get_public_key", "sign_event", "nip44_encrypt", "nip44_decrypt"]));
  });

  it("the default is the session key, then a NIP-44 extension, then none", () => {
    assert.equal(defaultSigner(), null);
    g.nostr = extension(generateSecretKey());
    assert.equal(defaultSigner()?.kind, "nip07");
    setSessionNsec(nip19.nsecEncode(generateSecretKey()));
    assert.equal(defaultSigner()?.kind, "session");
  });
});

describe("sendDm with a chosen signer", () => {
  beforeEach(() => { kept.clear(); delete g.nostr; configureTollbooth({ slug: "cm", appName: "CM", mcpUrl: "/mcp" }); });

  for (const kind of ["key", "nip07", "nip46"] as const) {
    it(`a ${kind} signer's DM opens for the recipient, from the signer's key`, async () => {
      const me = generateSecretKey();
      const them = generateSecretKey();
      const signer = kind === "key" ? secretKeySigner(me) : kind === "nip07" ? nip07Signer(extension(me))! : nip46Signer(bunker(me));
      const seen: NostrEvent[] = [];
      await sendDm({
        to: nip19.npubEncode(getPublicKey(them)), body: "hello", signer, lookup: async () => [],
        publish: async (w, r) => { seen.push(w); return { ok: r.length, total: r.length, accepted: [...r], errors: [] }; },
      });
      const opened = unwrapEvent(seen[0], them);
      assert.equal(opened.content, "hello");
      assert.equal(opened.pubkey, getPublicKey(me));
    });
  }

  it("named relays get the wrap and nothing is looked up; tags ride the rumor; no copy when asked", async () => {
    const me = generateSecretKey();
    const them = generateSecretKey();
    const sent: { wrap: NostrEvent; relays: readonly string[] }[] = [];
    const result = await sendDm({
      to: nip19.npubEncode(getPublicKey(them)), body: "{}", signer: secretKeySigner(me),
      relays: ["wss://rendezvous.example"], tags: [["e", "ab".repeat(32)]], copyToSelf: false,
      lookup: async () => { throw new Error("no lookup when relays are named"); },
      publish: async (wrap, relays) => { sent.push({ wrap, relays }); return { ok: 1, total: 1, accepted: [...relays], errors: [] }; },
    });
    assert.equal(result.ok, 1);
    assert.equal(sent.length, 1);
    assert.deepEqual(sent[0].relays, ["wss://rendezvous.example"]);
    assert.deepEqual(unwrapEvent(sent[0].wrap, them).tags, [["p", getPublicKey(them)], ["e", "ab".repeat(32)]]);
  });
});
