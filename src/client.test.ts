import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { operatorBase, prefixFromTools, proveStartFromProof, remoteFetch, takesNoNpub, toolNameUnder } from "./client.ts";

const wire = JSON.parse(readFileSync(new URL("../fixtures/courier/wire.json", import.meta.url), "utf8"));

test("the Oracle's tools never get the caller's npub", () => {
  assert.equal(takesNoNpub("oracle_lightning_wallets"), true);
  assert.equal(takesNoNpub("oracle_network_advisory"), true);
});

test("standard and site-named bootstrap tools go without it; the rest carry it", () => {
  assert.equal(takesNoNpub("get_pricing_model"), true);
  assert.equal(takesNoNpub("almanac", ["almanac"]), true);
  assert.equal(takesNoNpub("check_balance"), false);
  assert.equal(takesNoNpub("almanac"), false);
});

test("the operator's properties go without an npub, which the SDK's tools refuse", () => {
  // tollbooth-dpyc's get_operator_properties() and set_operator_property(name, value) take no npub;
  // sending one fails as an unexpected argument, and the Operator panel then never appears.
  assert.equal(takesNoNpub("get_operator_properties"), true);
  assert.equal(takesNoNpub("set_operator_property"), true);
});

test("grant list and revoke tools go without an npub, which they do not take", () => {
  assert.equal(takesNoNpub("list_active_grants"), true);
  assert.equal(takesNoNpub("revoke_holder_grants"), true);
  assert.equal(takesNoNpub("revoke_peer_grants"), true);
});

test("an operator's prefix is what its service_status tool names", () => {
  assert.equal(prefixFromTools(["goodearth_check_balance", "goodearth_service_status"]), "goodearth");
  assert.equal(prefixFromTools(["oracle_about"]), null);
});

test("a call to another operator without this tab's key goes anonymous, never with a holder bearer", async () => {
  const seen: Headers[] = [];
  const real = globalThis.fetch;
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    seen.push(new Headers(init?.headers));
    return new Response("{}");
  }) as typeof fetch;
  try {
    await remoteFetch()("https://other.example/mcp", { method: "POST", body: "{}" });
  } finally {
    globalThis.fetch = real;
  }
  assert.equal(seen[0].get("Authorization"), "Bearer anonymous");
});

test("an empty prefix names a tool bare, as the Oracle's are", () => {
  assert.equal(toolNameUnder("", "list_services"), "list_services");
  assert.equal(toolNameUnder("goodearth", "check_balance"), "goodearth_check_balance");
});

test("a remote holder carries its own bearer, never this site's", async () => {
  const seen: Headers[] = [];
  const real = globalThis.fetch;
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    seen.push(new Headers(init?.headers));
    return new Response("{}");
  }) as typeof fetch;
  const holder = {
    isHolder: () => true, connect: async () => {}, forget: async () => {},
    bearer: async () => "remote-bearer", reconnectAfterRefusal: async () => null,
  };
  try {
    await remoteFetch(holder)("https://other.example/mcp", { method: "POST", body: "{}" });
  } finally {
    globalThis.fetch = real;
  }
  assert.equal(seen[0].get("Authorization"), "Bearer remote-bearer");
});

test("an operator's OAuth lives at its origin, beside /mcp", () => {
  assert.equal(operatorBase("https://goodearth-mcp.fastmcp.app/mcp"), "https://goodearth-mcp.fastmcp.app");
  assert.equal(operatorBase("https://x.example/mcp/"), "https://x.example");
});

test("proveStartFromProof keeps a safe courier_url and drops an unsafe one", () => {
  const good = wire.courier_url;
  assert.deepEqual(
    proveStartFromProof({ success: true, nonce: wire.nonce, courier_url: good }),
    { nonce: wire.nonce, courier_url: good },
  );
  const evil = "https://evil.example/" + good.slice(good.indexOf("#"));
  assert.deepEqual(proveStartFromProof({ success: true, nonce: wire.nonce, courier_url: evil }), { nonce: wire.nonce });
  assert.deepEqual(proveStartFromProof({ success: true, nonce: wire.nonce }), { nonce: wire.nonce });
});

test("proveStartFromProof refuses a failed or nonce-less proof", () => {
  assert.throws(() => proveStartFromProof({ success: false, error: "busy" }), /busy/);
  assert.throws(() => proveStartFromProof({ success: true }), /The proof request was not sent/);
});

test("proveStart is only the nonce from that result, so existing callers stay compatible", () => {
  const withLink = proveStartFromProof({ success: true, nonce: wire.nonce, courier_url: wire.courier_url });
  assert.equal(withLink.nonce, wire.nonce);
  assert.equal(typeof withLink.nonce, "string");
});
