// PasskeySigner: a device key wrapped under a WebAuthn PRF passkey, opened only in the key holder.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { generateSecretKey, getPublicKey, nip19, nip44, verifyEvent } from "nostr-tools";
import { COURIER_RP_ID, deriveKek, PRF_INPUT, unwrapSecretKey, wrapSecretKey } from "./kek.ts";
import { createKeyHolder, inThreadChannel, workerChannel, type HolderRequest } from "./keyHolder.ts";
import { PasskeySigner } from "./passkeySigner.ts";
import { memoryVault } from "./vault.ts";
import { PrfUnsupportedError, toBase64Url, type Credentials } from "./webauthn.ts";

type Opts = { publicKey: Record<string, unknown> & { extensions?: { prf?: { eval?: { first: ArrayBuffer } } } } };

/** A platform authenticator: discoverable credentials with an hmac-secret style PRF. */
function authenticator(cfg: { prf?: boolean; prfOnCreate?: boolean | "false" | "omit"; pick?: number } = {}) {
  const creds: { id: Uint8Array; rpId: string; user: Uint8Array; secret: Uint8Array }[] = [];
  const seen = { creates: [] as Opts[], gets: [] as Opts[] };
  const prfOut = (secret: Uint8Array, o: Opts) => {
    const first = o.publicKey.extensions?.prf?.eval?.first;
    return first ? hmac(sha256, secret, new Uint8Array(first)).buffer : undefined;
  };
  const credentials: Credentials = {
    create: async (options) => {
      const o = options as unknown as Opts;
      seen.creates.push(o);
      const pk = o.publicKey as { rp: { id: string }; user: { id: ArrayBuffer } };
      const c = { id: crypto.getRandomValues(new Uint8Array(16)), rpId: pk.rp.id, user: new Uint8Array(pk.user.id), secret: crypto.getRandomValues(new Uint8Array(32)) };
      creds.push(c);
      const prf = cfg.prf === false ? { enabled: false }
        : cfg.prfOnCreate === false ? { enabled: true }
        : cfg.prfOnCreate === "false" ? { enabled: false }
        : cfg.prfOnCreate === "omit" ? {}
        : { enabled: true, results: { first: prfOut(c.secret, o) } };
      return { rawId: c.id.buffer, response: {}, getClientExtensionResults: () => ({ prf }) } as unknown as Credential;
    },
    get: async (options) => {
      const o = options as unknown as Opts;
      seen.gets.push(o);
      const pk = o.publicKey as { rpId: string; allowCredentials: { id: ArrayBuffer }[] };
      const allowed = pk.allowCredentials.map((a) => bytesToHex(new Uint8Array(a.id)));
      const usable = creds.filter((c) => c.rpId === pk.rpId && (!allowed.length || allowed.includes(bytesToHex(c.id))));
      const c = usable[cfg.pick ?? 0];
      if (!c) return null;
      const ext = cfg.prf === false ? {} : { prf: { results: { first: prfOut(c.secret, o) } } };
      return { rawId: c.id.buffer, response: { userHandle: c.user.buffer }, getClientExtensionResults: () => ext } as unknown as Credential;
    },
  };
  return { credentials, seen, creds };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("the wrap key", () => {
  it("the same PRF output opens the wrap; another does not; each wrap has a fresh IV", async () => {
    const prf = crypto.getRandomValues(new Uint8Array(32));
    const sk = generateSecretKey();
    const w1 = await wrapSecretKey(await deriveKek(prf), sk);
    const w2 = await wrapSecretKey(await deriveKek(prf), sk);
    assert.notEqual(w1.iv, w2.iv);
    assert.deepEqual(await unwrapSecretKey(await deriveKek(Uint8Array.from(prf)), w1), sk);
    await assert.rejects(unwrapSecretKey(await deriveKek(crypto.getRandomValues(new Uint8Array(32))), w1), /does not open/);
  });

  it("a wrap relabelled with another pubkey does not open (the pubkey is bound in)", async () => {
    const kek = await deriveKek(crypto.getRandomValues(new Uint8Array(32)));
    const w = await wrapSecretKey(kek, generateSecretKey());
    await assert.rejects(unwrapSecretKey(kek, { ...w, pubkey: getPublicKey(generateSecretKey()) }), /does not open/);
  });
});

describe("the key holder", () => {
  it("wipes the key bytes and PRF output it is given, and refuses to sign once locked", async () => {
    const holder = createKeyHolder();
    const sk = generateSecretKey();
    const given = Uint8Array.from(sk);
    const staged = await holder.handle({ op: "stage", secretKey: given });
    assert.ok(staged.ok && staged.pubkey === getPublicKey(sk) && staged.nsec === undefined, "an imported key is never echoed");
    assert.ok(given.every((b) => b === 0));
    const prf = crypto.getRandomValues(new Uint8Array(32));
    const sealed = await holder.handle({ op: "seal", prf });
    assert.ok(sealed.ok);
    assert.ok(prf.every((b) => b === 0));
    assert.ok(!JSON.stringify(sealed).includes(bytesToHex(sk)));
    const signed = await holder.handle({ op: "signEvent", template: { kind: 1, created_at: 1, tags: [], content: "x" } });
    assert.ok(signed.ok && verifyEvent(signed.result as never));
    await holder.handle({ op: "lock" });
    const after = await holder.handle({ op: "signEvent", template: { kind: 1, created_at: 1, tags: [], content: "x" } });
    assert.deepEqual(after.ok ? null : after.code, "locked");
  });

  it("locks itself when the unlock window ends", async () => {
    const holder = createKeyHolder();
    await holder.handle({ op: "stage" });
    await holder.handle({ op: "seal", prf: crypto.getRandomValues(new Uint8Array(32)), windowMs: 15 });
    assert.deepEqual(await holder.handle({ op: "status" }), { ok: true, unlocked: true });
    await sleep(40);
    assert.deepEqual(await holder.handle({ op: "status" }), { ok: true, unlocked: false });
  });

  it("a worker channel transfers what it is told to and matches answers to requests", async () => {
    const holder = createKeyHolder();
    const listeners: ((e: MessageEvent) => void)[] = [];
    const transfers: Transferable[][] = [];
    const worker = {
      addEventListener: (_: string, fn: (e: MessageEvent) => void) => listeners.push(fn),
      postMessage: (msg: { id: number; req: HolderRequest }, transfer: Transferable[]) => {
        transfers.push(transfer);
        void holder.handle(msg.req).then((res) => listeners.forEach((l) => l({ data: { id: msg.id, res } } as MessageEvent)));
      },
    } as unknown as Worker;
    const ch = workerChannel(worker);
    const prf = crypto.getRandomValues(new Uint8Array(32));
    const [a, b] = await Promise.all([ch.call({ op: "stage" }), ch.call({ op: "status" })]);
    assert.ok(a.ok && a.pubkey);
    assert.ok(b.ok && b.unlocked === false);
    await ch.call({ op: "seal", prf }, [prf.buffer]);
    assert.equal(transfers.at(-1)?.[0], prf.buffer);
  });
});

describe("PasskeySigner", () => {
  it("enrols a generated key: shows its nsec once, binds the passkey to the pubkey, stores only the wrap", async () => {
    const a = authenticator();
    const vault = memoryVault();
    const { signer, nsecShownOnce } = await PasskeySigner.enroll({ channel: inThreadChannel(), vault, credentials: a.credentials });
    const sk = nip19.decode(nsecShownOnce!).data as Uint8Array;
    assert.equal(signer.pubkey, getPublicKey(sk));
    assert.equal(signer.kind, "passkey");

    const pk = a.seen.creates[0].publicKey as {
      rp: { id: string }; user: { id: ArrayBuffer }; authenticatorSelection: Record<string, unknown>;
    };
    assert.equal(pk.rp.id, COURIER_RP_ID);
    assert.equal(bytesToHex(new Uint8Array(pk.user.id)), signer.pubkey);
    assert.deepEqual(pk.authenticatorSelection, { residentKey: "required", requireResidentKey: true, userVerification: "required" });
    const created = a.seen.creates[0].publicKey as Record<string, unknown>;
    assert.equal("authenticatorAttachment" in created, false);
    assert.equal("hints" in created, false);
    assert.deepEqual(new Uint8Array(a.seen.creates[0].publicKey.extensions!.prf!.eval!.first), PRF_INPUT);

    const [record] = await vault.list();
    assert.equal(record.pubkey, signer.pubkey);
    assert.equal(record.credentialId, toBase64Url(a.creds[0].id));
    const stored = JSON.stringify(record);
    assert.ok(!stored.includes(bytesToHex(sk)) && !stored.includes(nsecShownOnce!), "no plaintext key on the device");

    const ev = await signer.signEvent({ kind: 1, created_at: 1, tags: [], content: "hello" });
    assert.ok(verifyEvent(ev));
    assert.equal(ev.pubkey, signer.pubkey);
  });

  it("enrols an imported nsec, asking for the PRF separately when creation did not give it", async () => {
    const a = authenticator({ prfOnCreate: false });
    const sk = generateSecretKey();
    const { signer, nsecShownOnce } = await PasskeySigner.enroll({
      channel: inThreadChannel(), vault: memoryVault(), credentials: a.credentials, nsec: nip19.nsecEncode(sk),
    });
    assert.equal(nsecShownOnce, undefined);
    assert.equal(signer.pubkey, getPublicKey(sk));
    assert.equal(a.seen.gets.length, 1);
    const peer = generateSecretKey();
    const ct = nip44.encrypt("for you", nip44.getConversationKey(peer, signer.pubkey));
    assert.equal(await signer.nip44Decrypt(getPublicKey(peer), ct), "for you");
  });

  it("unlocks on a fresh page with the passkey the patron picks", async () => {
    const a = authenticator();
    const vault = memoryVault();
    const first = await PasskeySigner.enroll({ channel: inThreadChannel(), vault, credentials: a.credentials });
    await first.signer.lock();
    const again = await PasskeySigner.unlock({ channel: inThreadChannel(), vault, credentials: a.credentials });
    assert.equal(again.pubkey, first.signer.pubkey);
    const allowed = (a.seen.gets.at(-1)!.publicKey as { allowCredentials: { id: ArrayBuffer }[]; userVerification: string; hints?: unknown; authenticatorAttachment?: unknown });
    assert.equal(allowed.userVerification, "required");
    assert.equal(allowed.allowCredentials.length, 1);
    assert.equal(toBase64Url(new Uint8Array(allowed.allowCredentials[0].id)), (await vault.list())[0].credentialId);
    assert.equal("hints" in allowed, false);
    assert.equal("authenticatorAttachment" in allowed, false);
    assert.ok(verifyEvent(await again.signEvent({ kind: 1, created_at: 1, tags: [], content: "x" })));
  });

  it("after the unlock window, the next operation asks for the passkey again", async () => {
    const a = authenticator();
    const { signer } = await PasskeySigner.enroll({ channel: inThreadChannel(), vault: memoryVault(), credentials: a.credentials, windowMs: 15 });
    const before = a.seen.gets.length;
    await sleep(40);
    assert.ok(verifyEvent(await signer.signEvent({ kind: 1, created_at: 1, tags: [], content: "x" })));
    assert.equal(a.seen.gets.length, before + 1);
  });

  it("a passkey that opens nothing here is refused", async () => {
    const a = authenticator();
    const vault = memoryVault();
    const { signer } = await PasskeySigner.enroll({ channel: inThreadChannel(), vault, credentials: a.credentials });
    const record = (await vault.get(signer.pubkey))!;
    await vault.put({ ...record, ct: record.ct.slice(0, -4) + (record.ct.endsWith("AAAA") ? "BBBB" : "AAAA") });
    await assert.rejects(PasskeySigner.unlock({ channel: inThreadChannel(), vault, credentials: a.credentials }), /does not open|does not match/);
    await assert.rejects(PasskeySigner.unlock({ channel: inThreadChannel(), vault: memoryVault(), credentials: a.credentials }), /No passkey key/);
  });

  it("enrols when create reports prf.enabled false but get yields PRF", async () => {
    const a = authenticator({ prfOnCreate: "false" });
    const { signer } = await PasskeySigner.enroll({ channel: inThreadChannel(), vault: memoryVault(), credentials: a.credentials });
    assert.ok(signer.pubkey);
    assert.equal(a.seen.gets.length, 1);
    const get = a.seen.gets[0].publicKey as { allowCredentials: { id: ArrayBuffer }[] };
    assert.equal(get.allowCredentials.length, 1);
    assert.equal(bytesToHex(new Uint8Array(get.allowCredentials[0].id)), bytesToHex(a.creds[0].id));
    assert.ok(verifyEvent(await signer.signEvent({ kind: 1, created_at: 1, tags: [], content: "x" })));
  });

  it("enrols when create omits prf.enabled and results, and get yields PRF", async () => {
    const a = authenticator({ prfOnCreate: "omit" });
    const { signer } = await PasskeySigner.enroll({ channel: inThreadChannel(), vault: memoryVault(), credentials: a.credentials });
    assert.equal(a.seen.gets.length, 1);
    const get = a.seen.gets[0].publicKey as { allowCredentials: unknown[] };
    assert.equal(get.allowCredentials.length, 1);
    assert.ok(verifyEvent(await signer.signEvent({ kind: 1, created_at: 1, tags: [], content: "x" })));
  });

  it("without PRF, enrolment fails plainly and leaves no key behind", async () => {
    const holder = createKeyHolder();
    const a = authenticator({ prf: false });
    const vault = memoryVault();
    await assert.rejects(
      PasskeySigner.enroll({ channel: inThreadChannel(holder), vault, credentials: a.credentials }),
      PrfUnsupportedError,
    );
    assert.equal(a.seen.creates.length, 1);
    assert.equal(a.seen.gets.length, 1, "get is tried even when create reported enabled false");
    assert.deepEqual(await vault.list(), []);
    const sealed = await holder.handle({ op: "seal", prf: new Uint8Array(32) });
    assert.equal(sealed.ok ? null : sealed.code, "nothing-staged");
  });

  it("forget deletes the device copy", async () => {
    const vault = memoryVault();
    const { signer } = await PasskeySigner.enroll({ channel: inThreadChannel(), vault, credentials: authenticator().credentials });
    await signer.forget();
    assert.deepEqual(await PasskeySigner.stored(vault), []);
  });

  it("a bad nsec is refused before any passkey prompt", async () => {
    const a = authenticator();
    await assert.rejects(PasskeySigner.enroll({ channel: inThreadChannel(), vault: memoryVault(), credentials: a.credentials, nsec: nip19.npubEncode(getPublicKey(generateSecretKey())) }), /nsec/);
    assert.equal(a.seen.creates.length, 0);
  });
});
