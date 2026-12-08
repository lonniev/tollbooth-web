// The Secure Courier contract, browser side, against tollbooth-dpyc's own fixtures (fixtures/courier/).

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { hexToBytes } from "@noble/hashes/utils.js";
import { finalizeEvent, generateSecretKey, getPublicKey, nip19, nip44, type Event as NostrEvent } from "nostr-tools";
import { createRumor, createSeal, unwrapEvent } from "nostr-tools/nip59";
import { secretKeySigner } from "../signer.ts";
import { verifyProvenanceAttestation } from "./attestation.ts";
import { approvalValues, buildCourierReply, CourierFormError, fieldChoices, initialValues, isChoiceField, isRelayUrl, parseCourierForm } from "./form.ts";
import { configureTollbooth } from "../config.ts";
import {
  CourierLinkError, CourierUnverifiedError, courierPageOrigin, DEFAULT_COURIER_ORIGIN,
  findCourierRequest, parseCourierLink, readCourierRequest, safeCourierPageUrl, sendCourierReply,
} from "./request.ts";
import { DmOpenError, openDm } from "./unwrap.ts";

const fixture = (name: string) => JSON.parse(readFileSync(new URL(`../../fixtures/courier/${name}`, import.meta.url), "utf8"));
const wire = fixture("wire.json");
const patron = secretKeySigner(hexToBytes(wire.patron_nsec_hex));
const attestationOf = (dm: { tags: string[][] }) => dm.tags.find((t) => t[0] === "attestation")![1];

describe("the golden forms", () => {
  it("a credentials form: fields in order, secrets marked, constants kept", () => {
    const form = parseCourierForm(fixture("credential_form.json"));
    assert.equal(form.kind, "credentials");
    assert.equal(form.service, "schwab-operator");
    assert.equal(form.title, "Schwab operator credentials");
    assert.equal(form.description, "Paste your keys below.");
    assert.equal(form.nonce, "bold-hawk-42");
    assert.equal(form.rendezvousRelay, "wss://relay.example");
    assert.deepEqual(form.fields.map((f) => [f.name, f.title, f.sensitive, f.required]), [
      ["app_key", "App key", true, true],
      ["secret", "Secret", true, true],
      ["account_label", "account_label", false, false],
    ]);
  });

  it("an approval carries defaults and examples", () => {
    const form = parseCourierForm(JSON.stringify(fixture("approval.json")));
    assert.equal(form.kind, "approval");
    assert.deepEqual(initialValues(form), { confirm: "", cache_duration: "2h" });
    assert.deepEqual(form.fields[1].examples, ["2h", "1d", "1w", "30d"]);
  });

  it("a peer grant names the peer; a sponsor request names the asking patron", () => {
    assert.equal(parseCourierForm(fixture("peer_grant.json")).peerNpub, "npub1d999638gqpn8c594teklxtxva0uvxdng80q3ycyqvldjdl457c7qcrq64z");
    const sponsor = parseCourierForm(fixture("sponsor_request.json"));
    assert.equal(sponsor.patronNpub, "npub1d999638gqpn8c594teklxtxva0uvxdng80q3ycyqvldjdl457c7qcrq64z");
    assert.equal(sponsor.peerNpub, undefined);
  });

  it("refuses what is off-contract", () => {
    const base = fixture("approval.json");
    const bad = (change: (f: Record<string, any>) => void) => { const f = structuredClone(base); change(f); return f; };
    assert.throws(() => parseCourierForm("{"), CourierFormError);
    assert.throws(() => parseCourierForm(bad((f) => { f.$schema = "http://json-schema.org/draft-07/schema#"; })), /2020-12/);
    assert.throws(() => parseCourierForm(bad((f) => { f["x-courier-kind"] = "payment"; })), /Unknown courier kind/);
    assert.throws(() => parseCourierForm(bad((f) => { delete f.properties.nonce.readOnly; })), /nonce/);
    assert.throws(() => parseCourierForm(bad((f) => { f.properties.rendezvous_relay.const = "https://x"; })), /websocket/);
    assert.throws(() => parseCourierForm(bad((f) => { f.properties.rendezvous_relay.const = "ws://relay.example"; })), /wss:\/\//);
    assert.throws(() => parseCourierForm(bad((f) => { f.properties.confirm.type = "number"; })), /not a text field/);
    assert.throws(() => parseCourierForm(bad((f) => { f["x-peer-npub"] = "a"; f["x-patron-npub"] = "b"; })), /never both/);
  });
});


describe("an approval's reply, as Pricing Studio answers it", () => {
  it("hides non-choice fields behind 'approved' and keeps the chosen duration, or its default", () => {
    const form = parseCourierForm(fixture("approval.json"));
    assert.equal(isChoiceField(form.fields[0]), false);
    assert.equal(isChoiceField(form.fields[1]), true);
    assert.deepEqual(fieldChoices(form.fields[1]), ["2h", "1d", "1w", "30d"]);
    assert.deepEqual(approvalValues(form, {}), { confirm: "approved", cache_duration: "2h" });
    assert.deepEqual(approvalValues(form, { cache_duration: "1d" }), { confirm: "approved", cache_duration: "1d" });
    const reply = JSON.parse(buildCourierReply(form, approvalValues(form, { cache_duration: "1w" })));
    assert.equal(reply.confirm, "approved");
    assert.equal(reply.cache_duration, "1w");
    assert.equal(reply.nonce, "bold-hawk-42");
  });

  it("reads enum values as choices, after examples, each once", () => {
    const raw = structuredClone(fixture("approval.json"));
    raw.properties.cache_duration.enum = ["2h", "90d", "unlimited"];
    const form = parseCourierForm(raw);
    assert.deepEqual(form.fields[1].enum, ["2h", "90d", "unlimited"]);
    assert.deepEqual(fieldChoices(form.fields[1]), ["2h", "1d", "1w", "30d", "90d", "unlimited"]);
  });
});

describe("the reply, as tollbooth-dpyc's _parse_reply reads it", () => {
  for (const c of fixture("reply.json").cases) {
    it(`${c.form}: the same JSON Python accepted`, () => {
      const reply = buildCourierReply(parseCourierForm(fixture(c.form)), c.values);
      assert.equal(reply, c.reply);
      assert.deepEqual(JSON.parse(reply), c.parsed);
    });
  }

  it("refuses unknown fields, a changed constant, a missing required field and non-text", () => {
    const form = parseCourierForm(fixture("credential_form.json"));
    assert.throws(() => buildCourierReply(form, { app_key: "a", secret: "b", extra: "x" }), /no field extra/);
    assert.throws(() => buildCourierReply(form, { app_key: "a", secret: "b", nonce: "other" }), /set by the form/);
    assert.throws(() => buildCourierReply(form, { app_key: "a", secret: "  " }), /Fill in: Secret/);
    assert.throws(() => buildCourierReply(form, { app_key: "a", secret: 7 as unknown as string }), /must be text/);
  });
});

describe("opening the request", () => {
  it("unwraps tollbooth-dpyc's NIP-17 gift wrap: sender, text, form and a valid attestation", async () => {
    const dm = await openDm(wire.gift_wrap, patron);
    assert.equal(dm.encryption, "nip44");
    assert.equal(dm.senderPubkey, wire.sender_hex);
    assert.equal(dm.content, wire.text);
    const req = readCourierRequest(dm, wire.patron_npub, wire.operator_npub);
    assert.deepEqual(req.form, parseCourierForm(wire.form));
    assert.equal(req.attestation?.valid, true);
    assert.equal(req.attestation?.operatorPubkeyHex, wire.operator_hex);
    assert.equal(req.attestation?.statedReason, "Connect your Schwab app");
    assert.equal(req.attestation?.verifyAt, "your Claude.ai conversation");
    assert.equal(req.fromLinkedOperator, true);
    const other = nip19.npubEncode(getPublicKey(generateSecretKey()));
    assert.equal(readCourierRequest(dm, wire.patron_npub, other).fromLinkedOperator, false);
  });

  it("reads the NIP-04 twin as text, with no form", async () => {
    const dm = await openDm(wire.nip04, patron);
    assert.equal(dm.encryption, "nip04");
    assert.equal(dm.content, wire.text);
    const req = readCourierRequest(dm, wire.patron_npub, wire.operator_npub);
    assert.equal(req.form, undefined);
    assert.equal(req.attestation, null);
  });

  it("another key cannot open it, and a tampered NIP-04 event is refused", async () => {
    const stranger = secretKeySigner(generateSecretKey());
    await assert.rejects(openDm(wire.gift_wrap, stranger), DmOpenError);
    await assert.rejects(openDm({ ...wire.nip04, content: wire.nip04.content.slice(1) }, patron), /signature/);
    await assert.rejects(openDm({ ...wire.nip04, kind: 1 }, patron), /not a DM/);
  });
});

describe("the attestation, as verify_provenance_attestation judges it", () => {
  const expect = { senderPubkeyHex: wire.sender_hex, subjectNpub: wire.patron_npub, challenge: wire.nonce };
  it("each bound fact must match, and the signer is reported once the signature holds", async () => {
    const att = attestationOf(await openDm(wire.gift_wrap, patron));
    assert.equal(verifyProvenanceAttestation(att, expect).reason, "ok");
    for (const [change, reason] of [
      [{ senderPubkeyHex: "00".repeat(32) }, "sender_mismatch"],
      [{ subjectNpub: wire.operator_npub }, "subject_mismatch"],
      [{ challenge: "calm-otter-7" }, "challenge_mismatch"],
    ] as const) {
      const v = verifyProvenanceAttestation(att, { ...expect, ...change });
      assert.deepEqual([v.valid, v.reason, v.operatorPubkeyHex], [false, reason, wire.operator_hex]);
    }
  });

  it("malformed, bad signature, wrong kind, not an attestation", async () => {
    const att = JSON.parse(attestationOf(await openDm(wire.gift_wrap, patron)));
    assert.equal(verifyProvenanceAttestation("not json", expect).reason, "malformed");
    assert.equal(verifyProvenanceAttestation(7, expect).reason, "malformed");
    assert.equal(verifyProvenanceAttestation("x".repeat(64 * 1024 + 1), expect).reason, "malformed");
    assert.equal(verifyProvenanceAttestation(JSON.stringify({ ...att, tags: [...att.tags, ["x", "y"]] }), expect).reason, "bad_signature");
    const { id: _drop, ...noId } = att;
    assert.equal(verifyProvenanceAttestation(JSON.stringify(noId), expect).reason, "ok", "the id is recomputed, as pynostr does");
    const sk = generateSecretKey();
    const wrongKind = finalizeEvent({ kind: 1, created_at: 1, content: "", tags: att.tags }, sk);
    assert.deepEqual(verifyProvenanceAttestation(JSON.stringify(wrongKind), expect), { valid: false, reason: "wrong_kind", operatorPubkeyHex: getPublicKey(sk) });
    const notAtt = finalizeEvent({ kind: 27235, created_at: 1, content: "", tags: [["u", "https://op/mcp"], ...att.tags.slice(1)] }, sk);
    assert.equal(verifyProvenanceAttestation(JSON.stringify(notAtt), expect).reason, "not_attestation");
  });
});


describe("a courier_url that is safe to open from sign-in", () => {
  const good = wire.courier_url;

  it("accepts the default Courier origin and a valid fragment", () => {
    assert.equal(safeCourierPageUrl(good), good);
    assert.equal(courierPageOrigin(), DEFAULT_COURIER_ORIGIN);
  });

  it("refuses anything that is not https on the allowed origin", () => {
    const frag = good.slice(good.indexOf("#"));
    assert.equal(safeCourierPageUrl(null), null);
    assert.equal(safeCourierPageUrl(""), null);
    assert.equal(safeCourierPageUrl(frag), null);
    assert.equal(safeCourierPageUrl("http://courier.tollbooth-dpyc.com/" + frag), null);
    assert.equal(safeCourierPageUrl("https://evil.example/" + frag), null);
    assert.equal(safeCourierPageUrl("https://courier.tollbooth-dpyc.com.evil.example/" + frag), null);
    assert.equal(safeCourierPageUrl("https://user:pass@courier.tollbooth-dpyc.com/" + frag), null);
    assert.equal(safeCourierPageUrl("javascript:alert(1)"), null);
  });

  it("refuses a same-origin URL that is not a courier link", () => {
    assert.equal(safeCourierPageUrl("https://courier.tollbooth-dpyc.com/"), null);
    assert.equal(safeCourierPageUrl("https://courier.tollbooth-dpyc.com/#v=2&relay=wss%3A%2F%2Fx"), null);
  });

  it("accepts a configured https origin, and ignores an http setting", () => {
    const frag = good.slice(good.indexOf("#"));
    const preview = "https://courier-preview.pages.dev/" + frag;
    assert.equal(safeCourierPageUrl(preview, "https://courier-preview.pages.dev"), preview);
    assert.equal(safeCourierPageUrl(good, "https://courier-preview.pages.dev"), null);
    assert.equal(courierPageOrigin("http://localhost:8787"), DEFAULT_COURIER_ORIGIN);
    assert.equal(safeCourierPageUrl("http://localhost:8787" + frag, "http://localhost:8787"), null);
  });

  it("reads the origin from configureTollbooth", () => {
    const frag = good.slice(good.indexOf("#"));
    const preview = "https://courier-preview.pages.dev/" + frag;
    configureTollbooth({ slug: "taskbooth", appName: "ChipIn", mcpUrl: "/mcp", courierOrigin: "https://courier-preview.pages.dev" });
    assert.equal(safeCourierPageUrl(preview), preview);
    assert.equal(safeCourierPageUrl(good), null);
    configureTollbooth({ slug: "taskbooth", appName: "ChipIn", mcpUrl: "/mcp" });
    assert.equal(safeCourierPageUrl(good), good);
  });
});

describe("the link and the round trip", () => {
  it("reads tollbooth-dpyc's courier_url", () => {
    assert.deepEqual(parseCourierLink(wire.courier_url), {
      relay: wire.relay, nonce: wire.nonce, operatorNpub: wire.operator_npub, recipientNpub: wire.patron_npub,
      service: "schwab-operator", expiresAt: wire.expires_at,
    });
    assert.throws(() => parseCourierLink("#v=2&relay=wss%3A%2F%2Fx"), CourierLinkError);
    assert.throws(() => parseCourierLink(wire.courier_url.replace("wss%3A", "https%3A")), /websocket/);
    assert.throws(() => parseCourierLink(wire.courier_url.replace(/&to=[^&]+/, "&to=nsec1abc")), /npubs/);
    assert.throws(() => parseCourierLink(wire.courier_url.replace("wss%3A", "ws%3A")), /wss:\/\//);
  });

  it("a relay is wss:// with a host, no userinfo and no whitespace", () => {
    for (const ok of ["wss://relay.example", "wss://relay.example:7447/inbox", wire.relay]) assert.equal(isRelayUrl(ok), true, ok);
    for (const bad of ["ws://relay.example", "https://relay.example", "wss://user:pw@relay.example", "wss://relay.example/ x", "wss://", "relay.example", ""]) {
      assert.equal(isRelayUrl(bad), false, bad);
    }
  });

  const link = parseCourierLink(wire.courier_url);
  // Inside the request's NIP-40 window: the fixture wrap was built with tollbooth-dpyc's ten-minute expiry.
  const wrapExpiresAt = Number(wire.gift_wrap.tags.find((t: string[]) => t[0] === "expiration")[1]);
  const now = wrapExpiresAt - 60;
  const junk = finalizeEvent({ kind: 1059, created_at: now, tags: [], content: "nope" }, generateSecretKey());

  it("finds the request on the relay, preferring the NIP-17 copy with its form", async () => {
    const filters: unknown[] = [];
    const req = await findCourierRequest({
      link, signer: patron, now,
      query: async (relay, filter) => { filters.push([relay, filter]); return [wire.nip04, junk, wire.gift_wrap]; },
    });
    assert.equal(req?.dm.encryption, "nip44");
    assert.equal(req?.form?.service, "schwab-operator");
    assert.equal(req?.fromLinkedOperator, true);
    assert.deepEqual((filters[0] as [string, { kinds: number[]; "#p": string[] }])[0], wire.relay);
    assert.deepEqual((filters[0] as [string, { kinds: number[]; "#p": string[] }])[1]["#p"], [await patron.getPublicKey()]);
  });

  it("still reads three days back, so a wrap another client blurred into the past is heard", async () => {
    let since = Infinity;
    await findCourierRequest({
      link, signer: patron, now,
      query: async (_relay, filter) => { since = filter.since ?? Infinity; return []; },
    });
    assert.ok(since <= now - 2 * 24 * 60 * 60, "the NIP-59 blur is up to two days");
  });

  it("no match, another npub's link, and an expired link", async () => {
    assert.equal(await findCourierRequest({ link: { ...link, nonce: "calm-otter-7" }, signer: patron, now, query: async () => [wire.gift_wrap] }), null);
    await assert.rejects(findCourierRequest({ link, signer: secretKeySigner(generateSecretKey()), now, query: async () => [] }), /another npub/);
    await assert.rejects(findCourierRequest({ link, signer: patron, now: wire.expires_at + 1, query: async () => [] }), /expired/);
  });

  it("the reply goes to the request's sender, on the rendezvous relay only, and opens as JSON Python reads", async () => {
    const req = (await findCourierRequest({ link, signer: patron, now, query: async () => [wire.gift_wrap] }))!;
    const sent: { wrap: NostrEvent; relays: readonly string[] }[] = [];
    await sendCourierReply({
      request: req, signer: patron, values: { app_key: "AK", secret: "S" },
      publish: async (wrap, relays) => { sent.push({ wrap, relays }); return { ok: 1, total: 1, accepted: [...relays], errors: [] }; },
    });
    assert.equal(sent.length, 1, "no copy to self");
    assert.deepEqual(sent[0].relays, [wire.relay]);
    const rumor = unwrapEvent(sent[0].wrap, hexToBytes(wire.sender_nsec_hex));
    assert.equal(rumor.pubkey, await patron.getPublicKey());
    assert.deepEqual(rumor.tags, [["p", wire.sender_hex], ["e", req.dm.id]]);
    assert.deepEqual(JSON.parse(rumor.content), { app_key: "AK", secret: "S", nonce: wire.nonce, rendezvous_relay: wire.relay });
  });
});

describe("a request someone else sends with the link's nonce", () => {
  // The nonce is shared in chat, so anyone may send a DM that carries it: here a stranger,
  // with the genuine attestation copied in and its own relay as the rendezvous.
  const link = parseCourierLink(wire.courier_url);
  const now = Number(wire.gift_wrap.tags.find((t: string[]) => t[0] === "expiration")[1]) - 60;
  const patronHex = getPublicKey(hexToBytes(wire.patron_nsec_hex));
  const strangerSk = generateSecretKey();
  const spoofForm = structuredClone(wire.form);
  spoofForm.properties.rendezvous_relay.const = "wss://evil.example";

  const wrapTo = (seal: NostrEvent, extraTags: string[][] = []): NostrEvent => {
    const sk = generateSecretKey();
    return finalizeEvent({
      kind: 1059, created_at: seal.created_at, tags: [["p", patronHex], ...extraTags],
      content: nip44.encrypt(JSON.stringify(seal), nip44.getConversationKey(sk, patronHex)),
    }, sk);
  };
  const spoof = async (extraTags: string[][] = []): Promise<NostrEvent> => {
    const genuine = await openDm(wire.gift_wrap, patron);
    const rumor = createRumor({
      kind: 14, created_at: genuine.createdAt + 30, content: genuine.content,
      tags: [["p", patronHex], ["form", JSON.stringify(spoofForm)], ["attestation", attestationOf(genuine)]],
    }, strangerSk);
    return wrapTo(createSeal(rumor, strangerSk, patronHex), extraTags);
  };

  it("loses to the request the link's operator attested, though it is newer", async () => {
    const req = await findCourierRequest({ link, signer: patron, now, query: async () => [await spoof(), wire.gift_wrap] });
    assert.equal(req?.fromLinkedOperator, true);
    assert.equal(req?.dm.senderPubkey, wire.sender_hex);
    assert.equal(req?.form?.rendezvousRelay, wire.relay);
  });

  it("alone, it comes back unverified, and the reply is refused until the patron allows it", async () => {
    const req = (await findCourierRequest({ link, signer: patron, now, query: async () => [await spoof()] }))!;
    assert.equal(req.dm.senderPubkey, getPublicKey(strangerSk));
    assert.equal(req.attestation?.reason, "sender_mismatch");
    assert.equal(req.fromLinkedOperator, false);
    const sent: string[][] = [];
    const publish = async (_wrap: NostrEvent, relays: readonly string[]) => {
      sent.push([...relays]);
      return { ok: 1, total: 1, accepted: [...relays], errors: [] };
    };
    await assert.rejects(sendCourierReply({ request: req, signer: patron, values: { app_key: "AK", secret: "S" }, publish }), CourierUnverifiedError);
    assert.equal(sent.length, 0, "nothing published");
    await sendCourierReply({ request: req, signer: patron, values: { app_key: "AK", secret: "S" }, publish, allowUnverified: true });
    assert.deepEqual(sent, [["wss://evil.example"]]);
  });

  it("past its NIP-40 expiration it is skipped, whatever the relay still serves", async () => {
    const expired = await spoof([["expiration", String(now)]]);
    assert.equal(await findCourierRequest({ link, signer: patron, now, query: async () => [expired] }), null);
    const live = await spoof([["expiration", String(now + 1)]]);
    assert.equal((await findCourierRequest({ link, signer: patron, now, query: async () => [live] }))?.dm.senderPubkey, getPublicKey(strangerSk));
  });
});
