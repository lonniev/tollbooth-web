import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  compactOrigin,
  compactUserAgent,
  grantsToolsListed,
  isMissingGrantsTool,
  operatorListLooksReady,
  isSelfHolderRevoke,
  parseListActiveGrants,
  parseRevokeHolderGrants,
  parseRevokePeerGrants,
  pollHolderStepUp,
  pruneSelected,
  shouldForceLogout,
  toggleSelected,
  type HolderRevokeOutcome,
  type StepUpChallenge,
} from "./grants.ts";

const PATRON = "npub1d999638gqpn8c594teklxtxva0uvxdng80q3ycyqvldjdl457c7qcrq64z";
const PEER = "npub1aamuuuk9myts9nw69udvsdcx6m62a3em4rkaaghcq6a2v4rerqmq72kmz8";
const HOLDER = "hld_current";
const OTHER = "hld_other";

const listed = {
  success: true,
  patron_npub: PATRON,
  current_holder_id: HOLDER,
  auth_mode: "holder_session",
  holder_grants: [
    {
      holder_id: HOLDER,
      client_label: "ChipIn Web",
      origin: "https://chipin.tollbooth-dpyc.com",
      user_agent: "Safari 18 / macOS",
      granted_at: 1766680000,
      expires_at: 1766766400,
      is_current_holder: true,
    },
    {
      holder_id: OTHER,
      client_label: "GoodEarth Web",
      origin: "https://goodearth.tollbooth-dpyc.com",
      user_agent: "Firefox",
      granted_at: 1766681000,
      expires_at: 1766766400,
      is_current_holder: false,
    },
  ],
  peer_grants: [{ peer_npub: PEER, expires_at: 1766766400 }],
};

describe("list_active_grants", () => {
  it("reads holder sessions and peer grants", () => {
    const got = parseListActiveGrants(listed);
    assert.equal(got.kind, "ok");
    if (got.kind !== "ok") return;
    assert.equal(got.grants.current_holder_id, HOLDER);
    assert.equal(got.grants.auth_mode, "holder_session");
    assert.equal(got.grants.holder_grants.length, 2);
    assert.equal(got.grants.holder_grants[0].is_current_holder, true);
    assert.equal(got.grants.peer_grants[0].peer_npub, PEER);
  });

  it("drops a grant with no id and fills a missing auth mode", () => {
    const got = parseListActiveGrants({
      success: true,
      patron_npub: PATRON,
      current_holder_id: null,
      holder_grants: [{ client_label: "no id" }, { holder_id: HOLDER, is_current_holder: true }],
      peer_grants: [{ expires_at: 1 }, { peer_npub: PEER, expires_at: "1766766400" }],
    });
    assert.equal(got.kind, "ok");
    if (got.kind !== "ok") return;
    assert.equal(got.grants.auth_mode, "direct_nostr");
    assert.equal(got.grants.holder_grants.length, 1);
    assert.equal(got.grants.peer_grants[0].expires_at, 1766766400);
  });

  it("reports a refused list", () => {
    assert.deepEqual(parseListActiveGrants({ success: false, error: "no proof" }), {
      kind: "failed",
      message: "no proof",
    });
  });
});

describe("revoke_holder_grants answers", () => {
  it("reads a step-up challenge and keeps only a safe courier URL", () => {
    const step = parseRevokeHolderGrants({
      success: false,
      status: "step_up_required",
      error_code: "step_up_required",
      nonce: "bold-hawk",
      courier_url: "https://evil.example/not-courier",
      expires_at: 1766766400,
      message: "Approve in Nostr.",
    });
    assert.equal(step.kind, "step_up");
    if (step.kind !== "step_up") return;
    assert.equal(step.challenge.nonce, "bold-hawk");
    assert.equal(step.challenge.courier_url, "");
    assert.equal(step.challenge.expires_at, 1766766400);
  });

  it("reads pending, denied, expired, and success", () => {
    assert.deepEqual(parseRevokeHolderGrants({ success: false, status: "pending", error_code: "approval_pending", nonce: "n1" }), {
      kind: "pending",
      nonce: "n1",
    });
    assert.equal(parseRevokeHolderGrants({ success: false, status: "denied", error: "no" }).kind, "denied");
    assert.equal(parseRevokeHolderGrants({ success: false, error_code: "expired" }).kind, "expired");
    const ok = parseRevokeHolderGrants({
      success: true,
      patron_npub: PATRON,
      revoked_holder_ids: [OTHER],
      revoked_all: false,
      revoked_count: 1,
      revoked_current_holder: false,
    });
    assert.deepEqual(ok, {
      kind: "ok",
      revoked_holder_ids: [OTHER],
      revoked_all: false,
      revoked_count: 1,
      revoked_current_holder: false,
    });
  });
});

describe("revoke_peer_grants answers", () => {
  it("reads a successful peer revoke", () => {
    assert.deepEqual(
      parseRevokePeerGrants({
        success: true,
        patron_npub: PATRON,
        revoked_peer_npubs: [PEER],
        revoked_all: false,
        revoked_count: 1,
      }),
      { kind: "ok", revoked_peer_npubs: [PEER], revoked_all: false, revoked_count: 1 },
    );
  });

  it("reads a refused peer revoke", () => {
    assert.deepEqual(parseRevokePeerGrants({ success: false, error: "gone" }), { kind: "failed", message: "gone" });
  });
});

describe("selection and revocation", () => {
  it("toggles and prunes a multi-select", () => {
    let selected = toggleSelected(new Set(), HOLDER);
    selected = toggleSelected(selected, OTHER);
    assert.deepEqual([...selected].sort(), [HOLDER, OTHER].sort());
    selected = toggleSelected(selected, HOLDER);
    assert.deepEqual([...selected], [OTHER]);
    assert.deepEqual([...pruneSelected(selected, [HOLDER])], []);
  });

  it("treats only this session as a self-revoke", () => {
    assert.equal(isSelfHolderRevoke(HOLDER, { holder_ids: [HOLDER] }), true);
    assert.equal(isSelfHolderRevoke(HOLDER, { holder_ids: [HOLDER, OTHER] }), false);
    assert.equal(isSelfHolderRevoke(HOLDER, { holder_ids: [OTHER] }), false);
    assert.equal(isSelfHolderRevoke(HOLDER, { revoke_all: true }), false);
    assert.equal(isSelfHolderRevoke(null, { holder_ids: [HOLDER] }), false);
  });

  it("signs out when this holder was revoked, or revoke-all ran on a holder session", () => {
    const one: Extract<HolderRevokeOutcome, { kind: "ok" }> = {
      kind: "ok",
      revoked_holder_ids: [HOLDER],
      revoked_all: false,
      revoked_count: 1,
      revoked_current_holder: true,
    };
    assert.equal(shouldForceLogout(one, { holder_ids: [HOLDER] }, "holder_session"), true);
    const other: Extract<HolderRevokeOutcome, { kind: "ok" }> = {
      kind: "ok",
      revoked_holder_ids: [OTHER],
      revoked_all: false,
      revoked_count: 1,
      revoked_current_holder: false,
    };
    assert.equal(shouldForceLogout(other, { holder_ids: [OTHER] }, "holder_session"), false);
    const all: Extract<HolderRevokeOutcome, { kind: "ok" }> = {
      kind: "ok",
      revoked_holder_ids: [HOLDER, OTHER],
      revoked_all: true,
      revoked_count: 2,
      revoked_current_holder: false,
    };
    assert.equal(shouldForceLogout(all, { revoke_all: true }, "holder_session"), true);
    assert.equal(shouldForceLogout(all, { revoke_all: true }, "direct_nostr"), false);
  });
});

describe("step-up polling", () => {
  const challenge: StepUpChallenge = { nonce: "bold-hawk", courier_url: "", expires_at: 0, message: "Approve." };

  it("keeps polling while approval is pending, then returns success", async () => {
    const answers = [
      { success: false, status: "pending", error_code: "approval_pending", nonce: "bold-hawk" },
      {
        success: true,
        revoked_holder_ids: [OTHER],
        revoked_all: false,
        revoked_count: 1,
        revoked_current_holder: false,
      },
    ];
    let i = 0;
    const got = await pollHolderStepUp(async () => answers[i++], challenge, {
      intervalMs: 1,
      sleep: async () => {},
    });
    assert.equal(got.kind, "ok");
    assert.equal(i, 2);
  });

  it("stops on denial, expiry, and abort", async () => {
    const denied = await pollHolderStepUp(async () => ({ success: false, status: "denied", error: "no" }), challenge, {
      sleep: async () => {},
    });
    assert.equal(denied.kind, "denied");

    const expired = await pollHolderStepUp(
      async () => ({ success: false, status: "pending", error_code: "approval_pending" }),
      { ...challenge, expires_at: 10 },
      { now: () => 11_000, sleep: async () => {} },
    );
    assert.equal(expired.kind, "expired");

    const ac = new AbortController();
    ac.abort();
    const cancelled = await pollHolderStepUp(async () => ({ success: true }), challenge, { signal: ac.signal });
    assert.equal(cancelled.kind, "failed");
  });
});

describe("tool listing and compact labels", () => {
  it("recognises prefixed and bare grants tools", () => {
    assert.equal(grantsToolsListed(["chipin_check_balance"]), false);
    assert.equal(grantsToolsListed(["chipin_list_active_grants"]), true);
    assert.equal(grantsToolsListed(["list_active_grants"]), true);
  });

  it("treats an unknown-tool error as a missing grants tool", () => {
    assert.equal(isMissingGrantsTool(new Error("chipin_list_active_grants: Unknown tool")), true);
    assert.equal(isMissingGrantsTool(new Error("Unknown tool")), true);
    assert.equal(isMissingGrantsTool(new Error("network down")), false);
  });

  it("treats a list with service_status as a ready operator", () => {
    assert.equal(operatorListLooksReady(["chipin_service_status", "chipin_check_balance"]), true);
    assert.equal(operatorListLooksReady(["chipin_service_status"]), false);
    assert.equal(operatorListLooksReady(["oracle_about"]), false);
  });

  it("shortens origin and user agent for the row", () => {
    assert.equal(compactOrigin("https://chipin.tollbooth-dpyc.com/app"), "chipin.tollbooth-dpyc.com");
    assert.equal(compactUserAgent("Safari 18 / macOS"), "Safari 18 / macOS");
    assert.ok(compactUserAgent("A".repeat(80)).endsWith("…"));
  });
});
