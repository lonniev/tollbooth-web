/**
 * Why this browser's sign-in ended, in words a patron can read.
 *
 * A holder drop, a refused grant, or site data that vanished each leave the
 * same signed-out gate. The reason is recorded when it is known, so the gate
 * can say what happened instead of a generic "session lapsed". Older servers
 * that send no code keep today's generic line.
 */

import { debugPush } from "./debugLog.ts";
import { translate } from "./i18n/index.ts";
import { readStored, removeStored, writeStored } from "./storage.ts";
import { displayTimeZone, formatTime } from "./timezone.ts";

const DROP = "holder-drop:v1";
const HOLDER = "holder:v1";
const NPUB = "patron_npub:v1";
const RECENT = "recent-logins:v1";

export type SignInDropKind = "expired" | "reset" | "storage" | "revoked" | "unknown";

export interface SignInDrop {
  kind: SignInDropKind;
  /** Unix seconds, when the service named the end of the grant. */
  expiresAt?: number;
  /** Granted lifetime in seconds, when the service named it. */
  lifetimeSec?: number;
}

const RESET_PREFIXES = ["holder_reset:refresh_replayed", "refresh_expired", "refresh_unknown"] as const;

function asPositive(value: unknown): number | undefined {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

/** A refresh the token endpoint refused. Older servers send no code. */
export function dropFromTokenError(description: string | undefined): SignInDrop {
  const text = String(description ?? "").trim();
  if (RESET_PREFIXES.some((prefix) => text.startsWith(prefix))) return { kind: "reset" };
  return { kind: "unknown" };
}

/**
 * A held grant the service refused for good. Expired needs both the end time
 * and the granted lifetime; without them the generic line stands.
 */
export function dropFromProofInvalid(payload: unknown): SignInDrop {
  if (!payload || typeof payload !== "object") return { kind: "unknown" };
  const p = payload as Record<string, unknown>;
  const reason = String(p.reason ?? "").toLowerCase();
  if (reason === "revoked") return { kind: "revoked" };
  if (reason === "expired") {
    const expiresAt = asPositive(p.expires_at);
    const lifetimeSec =
      asPositive(p.expires_in_seconds) ?? asPositive(p.lifetime_seconds) ?? asPositive(p.ttl_seconds);
    if (expiresAt && lifetimeSec) return { kind: "expired", expiresAt, lifetimeSec };
  }
  return { kind: "unknown" };
}

function hasHolderTokens(): boolean {
  try {
    const t = JSON.parse(readStored(HOLDER) || "null");
    return Boolean(t && typeof t.accessToken === "string" && typeof t.refreshToken === "string");
  } catch {
    return false;
  }
}

function rememberedRecentLogin(): boolean {
  try {
    const parsed = JSON.parse(readStored(RECENT) || "[]");
    return Array.isArray(parsed) && parsed.length > 0;
  } catch {
    return false;
  }
}

/**
 * The browser still remembers who signed in, but the holder tokens are gone.
 * Safari may clear site data after a week away; a partial clear looks like this.
 */
export function storageWasCleared(): boolean {
  if (hasHolderTokens()) return false;
  return Boolean(readStored(NPUB)) || rememberedRecentLogin();
}

export function readSignInDrop(): SignInDrop | null {
  try {
    const parsed = JSON.parse(readStored(DROP) || "null");
    if (!parsed || typeof parsed !== "object") return null;
    const kind = (parsed as SignInDrop).kind;
    if (kind !== "expired" && kind !== "reset" && kind !== "storage" && kind !== "revoked" && kind !== "unknown") {
      return null;
    }
    const drop: SignInDrop = { kind };
    const expiresAt = asPositive((parsed as SignInDrop).expiresAt);
    const lifetimeSec = asPositive((parsed as SignInDrop).lifetimeSec);
    if (expiresAt) drop.expiresAt = expiresAt;
    if (lifetimeSec) drop.lifetimeSec = lifetimeSec;
    return drop;
  } catch {
    return null;
  }
}

export function clearSignInDrop(): void {
  removeStored(DROP);
}

/** Keep the reason, and put the same words in the debug log. */
export function recordSignInDrop(drop: SignInDrop): void {
  writeStored(DROP, JSON.stringify(drop));
  debugPush("info", signInDropNotice(drop));
}

function lengthText(seconds: number): string {
  if (seconds % 86_400 === 0) {
    return translate("signin.drop.days", { count: seconds / 86_400 });
  }
  if (seconds % 3_600 === 0) {
    return translate("signin.drop.hours", { count: seconds / 3_600 });
  }
  if (seconds % 60 === 0) {
    return translate("signin.drop.minutes", { count: seconds / 60 });
  }
  return translate("signin.drop.seconds", { count: seconds });
}

function endedAt(expiresAt: number): string {
  return formatTime(new Date(expiresAt * 1000).toISOString(), displayTimeZone(), {
    hour: "numeric",
    minute: "2-digit",
  });
}

/** The line the gate shows for one recorded reason. */
export function signInDropNotice(drop: SignInDrop): string {
  if (drop.kind === "expired" && drop.expiresAt && drop.lifetimeSec) {
    return translate("signin.drop.expired", {
      length: lengthText(drop.lifetimeSec),
      time: endedAt(drop.expiresAt),
    });
  }
  if (drop.kind === "reset") return translate("signin.drop.reset");
  if (drop.kind === "storage") return translate("signin.drop.storage");
  if (drop.kind === "revoked") return translate("signin.drop.revoked");
  return translate("signin.sessionLapsed");
}

/**
 * What the gate should say now: a recorded reason, else storage that vanished,
 * else today's generic line.
 */
export function signInLapseNotice(): string {
  const recorded = readSignInDrop();
  if (recorded && recorded.kind !== "unknown") return signInDropNotice(recorded);
  if (!recorded && storageWasCleared()) {
    recordSignInDrop({ kind: "storage" });
    return signInDropNotice({ kind: "storage" });
  }
  return translate("signin.sessionLapsed");
}

/** True when the gate should explain a previous sign-in on arrival. */
export function shouldExplainLapseOnArrival(): boolean {
  const recorded = readSignInDrop();
  if (recorded && recorded.kind !== "unknown") return true;
  return !recorded && storageWasCleared();
}
