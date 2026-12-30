import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import { configureTollbooth } from "./config.ts";
import { clearDebug, debugEntries } from "./debugLog.ts";
import { en } from "./i18n/en.ts";
import {
  dropFromProofInvalid,
  dropFromTokenError,
  readSignInDrop,
  recordSignInDrop,
  signInDropNotice,
  signInLapseNotice,
  storageWasCleared,
} from "./signInDrop.ts";
import { writeTimezonePref } from "./timezone.ts";

class MemoryStorage {
  #m = new Map<string, string>();
  getItem(k: string) { return this.#m.get(k) ?? null; }
  setItem(k: string, v: string) { this.#m.set(k, String(v)); }
  removeItem(k: string) { this.#m.delete(k); }
}

function define(name: string, value: unknown) {
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
}

beforeEach(() => {
  define("localStorage", new MemoryStorage());
  configureTollbooth({ slug: "chart", appName: "ChartRemotely", mcpUrl: "/mcp", operatorUrl: "https://op.example" });
  writeTimezonePref("America/New_York");
  clearDebug();
});

// 2026-12-29 15:40 in America/New_York (EST, UTC−5).
const ENDED_AT = Date.UTC(2026, 11, 29, 20, 40, 0) / 1000;

test("each reset code maps to the reset reason", () => {
  assert.deepEqual(dropFromTokenError("holder_reset:refresh_replayed"), { kind: "reset" });
  assert.deepEqual(dropFromTokenError("holder_reset:refresh_replayed extra"), { kind: "reset" });
  assert.deepEqual(dropFromTokenError("refresh_expired"), { kind: "reset" });
  assert.deepEqual(dropFromTokenError("refresh_unknown"), { kind: "reset" });
});

test("an older token refusal with no code stays unknown", () => {
  assert.deepEqual(dropFromTokenError(undefined), { kind: "unknown" });
  assert.deepEqual(dropFromTokenError(""), { kind: "unknown" });
  assert.deepEqual(dropFromTokenError("refresh is unknown, expired or already used"), { kind: "unknown" });
});

test("an expired grant with end time and lifetime maps to expired", () => {
  assert.deepEqual(
    dropFromProofInvalid({
      success: false, error_code: "proof_invalid", reason: "expired",
      expires_at: ENDED_AT, expires_in_seconds: 7200,
    }),
    { kind: "expired", expiresAt: ENDED_AT, lifetimeSec: 7200 },
  );
});

test("an expired grant missing the end time or lifetime stays unknown", () => {
  assert.deepEqual(
    dropFromProofInvalid({ success: false, error_code: "proof_invalid", reason: "expired" }),
    { kind: "unknown" },
  );
  assert.deepEqual(
    dropFromProofInvalid({
      success: false, error_code: "proof_invalid", reason: "expired", expires_at: ENDED_AT,
    }),
    { kind: "unknown" },
  );
});

test("a revoked grant maps to revoked", () => {
  assert.deepEqual(
    dropFromProofInvalid({ success: false, error_code: "proof_invalid", reason: "revoked" }),
    { kind: "revoked" },
  );
});

test("the expired notice names the length and the local end time", () => {
  const notice = signInDropNotice({ kind: "expired", expiresAt: ENDED_AT, lifetimeSec: 7200 });
  assert.equal(notice, "Your 2-hour sign-in ended at 3:40 PM.");
  assert.doesNotMatch(notice, /expires_at|proof_invalid|holder_reset/);
});

test("reset, storage and revoked notices are the plain lines", () => {
  assert.equal(signInDropNotice({ kind: "reset" }), en["signin.drop.reset"]);
  assert.equal(signInDropNotice({ kind: "storage" }), en["signin.drop.storage"]);
  assert.equal(signInDropNotice({ kind: "revoked" }), en["signin.drop.revoked"]);
});

test("an unknown reason falls back to today's generic line", () => {
  assert.equal(signInDropNotice({ kind: "unknown" }), en["signin.sessionLapsed"]);
  assert.equal(signInLapseNotice(), en["signin.sessionLapsed"]);
});

test("storage cleared is remembered npub or recent login with no holder tokens", () => {
  assert.equal(storageWasCleared(), false);
  localStorage.setItem("chart:patron_npub:v1", "npub1example");
  assert.equal(storageWasCleared(), true);
  localStorage.removeItem("chart:patron_npub:v1");
  localStorage.setItem("chart:recent-logins:v1", JSON.stringify([{ npub: "npub1example", expiresAt: 1, lastUsed: 1 }]));
  assert.equal(storageWasCleared(), true);
  localStorage.setItem("chart:holder:v1", JSON.stringify({
    clientId: "c", accessToken: "a", refreshToken: "r", expiresAt: Date.now() + 1000,
  }));
  assert.equal(storageWasCleared(), false);
});

test("the lapse notice prefers a recorded reason, then storage, then the generic line", () => {
  localStorage.setItem("chart:patron_npub:v1", "npub1example");
  assert.equal(signInLapseNotice(), en["signin.drop.storage"]);
  recordSignInDrop({ kind: "reset" });
  assert.equal(signInLapseNotice(), en["signin.drop.reset"]);
  recordSignInDrop({ kind: "unknown" });
  assert.equal(signInLapseNotice(), en["signin.sessionLapsed"]);
});

test("recording a reason keeps it and writes the same words to the debug log", () => {
  recordSignInDrop({ kind: "revoked" });
  assert.deepEqual(readSignInDrop(), { kind: "revoked" });
  assert.equal(debugEntries()[0]?.message, en["signin.drop.revoked"]);
});
