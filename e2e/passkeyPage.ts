// The page script for the passkey e2e test: the real PasskeySigner, a real
// module Worker, IndexedDB, and Chromium's virtual authenticator with PRF.

import { finalizeEvent, generateSecretKey, getPublicKey, nip44, verifyEvent } from "nostr-tools";
import { workerChannel } from "../src/passkey/keyHolder.ts";
import { PasskeySigner } from "../src/passkey/passkeySigner.ts";
import { indexedDbVault } from "../src/passkey/vault.ts";

const rpId = location.hostname;
const channel = () => workerChannel(new Worker("/worker.js", { type: "module" }));

const api = {
  async enroll(windowMs?: number) {
    const { signer, nsecShownOnce } = await PasskeySigner.enroll({ channel: channel(), rpId, windowMs });
    (globalThis as { signer?: PasskeySigner }).signer = signer;
    return { pubkey: signer.pubkey, shown: nsecShownOnce };
  },
  async unlock() {
    const signer = await PasskeySigner.unlock({ channel: channel(), rpId });
    (globalThis as { signer?: PasskeySigner }).signer = signer;
    return signer.pubkey;
  },
  async sign() {
    const signer = (globalThis as { signer?: PasskeySigner }).signer!;
    const ev = await signer.signEvent({ kind: 1, created_at: Math.floor(Date.now() / 1000), tags: [], content: "from the courier page" });
    return { ok: verifyEvent(ev), pubkey: ev.pubkey };
  },
  async roundTrip() {
    const signer = (globalThis as { signer?: PasskeySigner }).signer!;
    const peer = generateSecretKey();
    const ct = nip44.encrypt("a courier request", nip44.getConversationKey(peer, signer.pubkey));
    const opened = await signer.nip44Decrypt(getPublicKey(peer), ct);
    const sent = await signer.nip44Encrypt(getPublicKey(peer), "a reply");
    return { opened, back: nip44.decrypt(sent, nip44.getConversationKey(peer, signer.pubkey)), probe: !!finalizeEvent };
  },
  async stored() {
    return indexedDbVault().list();
  },
  async forget() {
    await (globalThis as { signer?: PasskeySigner }).signer!.forget();
    return indexedDbVault().list();
  },
};

(globalThis as { courier?: typeof api }).courier = api;
