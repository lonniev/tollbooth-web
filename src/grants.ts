/**
 * Active sessions (holder grants) and peer grants: typed calls, parsed
 * answers, and the selection / step-up / sign-out rules the Account panel
 * uses. Framework-free and tested.
 *
 * Older operators that do not yet list `list_active_grants` are treated as
 * unavailable: the panel hides, and the Account page stays up.
 */

import { callTool, listTools, type CallOptions } from "./client.ts";
import { safeCourierPageUrl } from "./courier/request.ts";
import { translate } from "./i18n/index.ts";
import type { PeerGrant } from "./standardTools.ts";

export const LIST_ACTIVE_GRANTS = "list_active_grants";
export const REVOKE_HOLDER_GRANTS = "revoke_holder_grants";
export const REVOKE_PEER_GRANTS = "revoke_peer_grants";

/** How often the panel asks whether a step-up DM was approved. */
export const STEP_UP_POLL_MS = 2_000;

export type AuthMode = "direct_nostr" | "holder_session";

export interface HolderGrant {
  holder_id: string;
  client_label: string;
  origin: string;
  user_agent: string;
  /** Unix seconds. */
  granted_at: number;
  /** Unix seconds. */
  expires_at: number;
  is_current_holder: boolean;
}

export interface ActiveGrants {
  success: true;
  patron_npub: string;
  current_holder_id: string | null;
  auth_mode: AuthMode;
  holder_grants: HolderGrant[];
  peer_grants: PeerGrant[];
}

export interface ListActiveGrantsResult {
  success?: boolean;
  patron_npub?: string;
  current_holder_id?: string | null;
  auth_mode?: string;
  holder_grants?: unknown;
  peer_grants?: unknown;
  error?: string;
  error_code?: string;
  message?: string;
}

export interface RevokeHolderGrantsResult {
  success?: boolean;
  status?: string;
  error_code?: string;
  error?: string;
  message?: string;
  nonce?: string;
  courier_url?: string;
  expires_at?: number | string;
  patron_npub?: string;
  revoked_holder_ids?: string[];
  revoked_all?: boolean;
  revoked_count?: number;
  revoked_current_holder?: boolean;
}

export interface RevokePeerGrantsResult {
  success?: boolean;
  patron_npub?: string;
  revoked_peer_npubs?: string[];
  revoked_all?: boolean;
  revoked_count?: number;
  error?: string;
  error_code?: string;
  message?: string;
}

export interface StepUpChallenge {
  nonce: string;
  courier_url: string;
  expires_at: number;
  message: string;
}

export type HolderRevokeOutcome =
  | { kind: "ok"; revoked_holder_ids: string[]; revoked_all: boolean; revoked_count: number; revoked_current_holder: boolean }
  | { kind: "step_up"; challenge: StepUpChallenge }
  | { kind: "pending"; nonce: string }
  | { kind: "denied"; message: string }
  | { kind: "expired"; message: string }
  | { kind: "failed"; message: string };

export type PeerRevokeOutcome =
  | { kind: "ok"; revoked_peer_npubs: string[]; revoked_all: boolean; revoked_count: number }
  | { kind: "failed"; message: string };

export type ListActiveGrantsOutcome =
  | { kind: "ok"; grants: ActiveGrants }
  | { kind: "unavailable" }
  | { kind: "failed"; message: string };

export interface HolderRevokeRequest {
  holder_ids?: string[];
  revoke_all?: boolean;
  step_up_nonce?: string;
}

export interface PeerRevokeRequest {
  peer_npubs?: string[];
  revoke_all?: boolean;
}

const asRecord = (v: unknown): Record<string, unknown> | null =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

const asString = (v: unknown): string => (typeof v === "string" ? v : "");

const asNumber = (v: unknown): number | null => {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() && Number.isFinite(Number(v))) return Number(v);
  return null;
};

const asBool = (v: unknown): boolean => v === true;

/** True when `tools/list` (prefixed or bare names) includes the grants tools. */
export function grantsToolsListed(names: readonly string[]): boolean {
  return names.some((n) => n === LIST_ACTIVE_GRANTS || n.endsWith(`_${LIST_ACTIVE_GRANTS}`));
}

/** A call that never reached a tool the operator does not have. */
export function isMissingGrantsTool(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  if (/unknown tool/i.test(msg)) return true;
  return /tool not found|not found|method not found|does not exist/i.test(msg)
    && /list_active_grants|revoke_holder_grants|revoke_peer_grants/i.test(msg);
}

/** True when `tools/list` looks like a ready operator, not a cold bootstrap. */
export function operatorListLooksReady(names: readonly string[]): boolean {
  return names.some((n) => n === "check_balance" || n.endsWith("_check_balance"));
}

function readHolderGrant(raw: unknown): HolderGrant | null {
  const r = asRecord(raw);
  if (!r) return null;
  const holder_id = asString(r.holder_id);
  if (!holder_id) return null;
  return {
    holder_id,
    client_label: asString(r.client_label) || holder_id,
    origin: asString(r.origin),
    user_agent: asString(r.user_agent),
    granted_at: asNumber(r.granted_at) ?? 0,
    expires_at: asNumber(r.expires_at) ?? 0,
    is_current_holder: asBool(r.is_current_holder),
  };
}

function readPeerGrant(raw: unknown): PeerGrant | null {
  const r = asRecord(raw);
  if (!r) return null;
  const peer_npub = asString(r.peer_npub);
  if (!peer_npub) return null;
  return { peer_npub, expires_at: asNumber(r.expires_at) ?? 0 };
}

function readAuthMode(v: unknown, currentHolderId: string | null): AuthMode {
  if (v === "direct_nostr" || v === "holder_session") return v;
  return currentHolderId ? "holder_session" : "direct_nostr";
}

/** Normalize a `list_active_grants` answer, or say why it cannot be shown. */
export function parseListActiveGrants(raw: unknown): ListActiveGrantsOutcome {
  const r = asRecord(raw);
  if (!r) return { kind: "failed", message: translate("grants.unreadable") };
  if (r.success === false) {
    return { kind: "failed", message: asString(r.error) || asString(r.message) || translate("grants.unreadable") };
  }
  const current = r.current_holder_id == null || r.current_holder_id === "" ? null : asString(r.current_holder_id) || null;
  const holders = Array.isArray(r.holder_grants) ? r.holder_grants.map(readHolderGrant).filter((g): g is HolderGrant => g !== null) : [];
  const peers = Array.isArray(r.peer_grants) ? r.peer_grants.map(readPeerGrant).filter((g): g is PeerGrant => g !== null) : [];
  return {
    kind: "ok",
    grants: {
      success: true,
      patron_npub: asString(r.patron_npub),
      current_holder_id: current,
      auth_mode: readAuthMode(r.auth_mode, current),
      holder_grants: holders,
      peer_grants: peers,
    },
  };
}

function problemOf(r: Record<string, unknown>, fallback: string): string {
  return asString(r.error) || asString(r.message) || fallback;
}

function readExpiresAt(v: unknown): number {
  const n = asNumber(v);
  if (n == null) return 0;
  // Seconds, or milliseconds if a server sent those.
  return n > 1e12 ? Math.floor(n / 1000) : n;
}

/** Normalize a `revoke_holder_grants` answer, including step-up and pending. */
export function parseRevokeHolderGrants(raw: unknown): HolderRevokeOutcome {
  const r = asRecord(raw);
  if (!r) return { kind: "failed", message: translate("grants.notRevoked") };
  const status = asString(r.status);
  const code = asString(r.error_code);
  if (status === "step_up_required" || code === "step_up_required") {
    const nonce = asString(r.nonce);
    if (!nonce) return { kind: "failed", message: problemOf(r, translate("grants.notRevoked")) };
    return {
      kind: "step_up",
      challenge: {
        nonce,
        courier_url: safeCourierPageUrl(r.courier_url) ?? "",
        expires_at: readExpiresAt(r.expires_at),
        message: asString(r.message) || translate("grants.stepUp"),
      },
    };
  }
  if (status === "pending" || code === "approval_pending") {
    return { kind: "pending", nonce: asString(r.nonce) };
  }
  if (status === "denied" || code === "denied" || code === "approval_denied" || status === "approval_denied") {
    return { kind: "denied", message: problemOf(r, translate("grants.denied")) };
  }
  if (status === "expired" || code === "expired" || code === "approval_expired") {
    return { kind: "expired", message: problemOf(r, translate("grants.expired")) };
  }
  if (r.success === true) {
    const ids = Array.isArray(r.revoked_holder_ids) ? r.revoked_holder_ids.filter((id): id is string => typeof id === "string") : [];
    return {
      kind: "ok",
      revoked_holder_ids: ids,
      revoked_all: asBool(r.revoked_all),
      revoked_count: asNumber(r.revoked_count) ?? ids.length,
      revoked_current_holder: asBool(r.revoked_current_holder),
    };
  }
  return { kind: "failed", message: problemOf(r, translate("grants.notRevoked")) };
}

/** Normalize a `revoke_peer_grants` answer. */
export function parseRevokePeerGrants(raw: unknown): PeerRevokeOutcome {
  const r = asRecord(raw);
  if (!r) return { kind: "failed", message: translate("grants.notRevoked") };
  if (r.success === true) {
    const ids = Array.isArray(r.revoked_peer_npubs) ? r.revoked_peer_npubs.filter((id): id is string => typeof id === "string") : [];
    return {
      kind: "ok",
      revoked_peer_npubs: ids,
      revoked_all: asBool(r.revoked_all),
      revoked_count: asNumber(r.revoked_count) ?? ids.length,
    };
  }
  return { kind: "failed", message: problemOf(r, translate("grants.notRevoked")) };
}

/** Toggle one id in a selection, keeping a new Set. */
export function toggleSelected(selected: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(selected);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

/** Drop ids that are no longer on the list. */
export function pruneSelected(selected: ReadonlySet<string>, live: readonly string[]): Set<string> {
  const keep = new Set(live);
  return new Set([...selected].filter((id) => keep.has(id)));
}

/**
 * Holder self-revoke: this session alone, not revoke-all. That call runs at
 * once; any other holder, or revoke-all, needs a step-up from a holder session.
 */
export function isSelfHolderRevoke(
  currentHolderId: string | null,
  request: HolderRevokeRequest,
): boolean {
  if (request.revoke_all) return false;
  const ids = request.holder_ids ?? [];
  return Boolean(currentHolderId) && ids.length === 1 && ids[0] === currentHolderId;
}

/** Whether this revoke, once it succeeds, must sign the browser out. */
export function shouldForceLogout(
  outcome: Extract<HolderRevokeOutcome, { kind: "ok" }>,
  request: HolderRevokeRequest,
  authMode: AuthMode,
): boolean {
  if (outcome.revoked_current_holder) return true;
  if (outcome.revoked_all || request.revoke_all) return authMode === "holder_session" || outcome.revoked_current_holder;
  return false;
}

/** Compact origin: the host, or the raw value when it is not a URL. */
export function compactOrigin(origin: string): string {
  const raw = origin.trim();
  if (!raw) return "";
  try {
    return new URL(raw).host || raw;
  } catch {
    return raw;
  }
}

/** Compact user-agent: keep it short enough for one line. */
export function compactUserAgent(ua: string, max = 42): string {
  const s = ua.trim().replace(/\s+/g, " ");
  if (s.length <= max) return s;
  return `${s.slice(0, Math.max(1, max - 1))}…`;
}

function grantArgs(patronNpub: string | undefined, extra: Record<string, unknown>): Record<string, unknown> {
  return patronNpub ? { patron_npub: patronNpub, ...extra } : extra;
}

let listedYes = false;

/** Whether this operator lists `list_active_grants`. A yes is cached; a no is asked again. */
export async function grantsToolsAvailable(): Promise<boolean> {
  if (listedYes) return true;
  try {
    const tools = await listTools();
    listedYes = grantsToolsListed(tools.map((t) => t.name));
    return listedYes;
  } catch {
    return false;
  }
}

/** Forget the cached tool-list answer, for tests. */
export function resetGrantsToolsCache(): void {
  listedYes = false;
}

/**
 * Active holder sessions and peer grants for the signed-in patron. Free.
 * An older operator without the tool answers `{ kind: "unavailable" }`.
 */
export async function listActiveGrants(patronNpub?: string, opts?: CallOptions): Promise<ListActiveGrantsOutcome> {
  try {
    let names: string[] | null = null;
    try {
      names = (await listTools()).map((t) => t.name);
    } catch {
      names = null;
    }
    if (names && grantsToolsListed(names)) listedYes = true;
    // A ready operator that does not list the tool is an older wheel: hide.
    // A cold list, or a failed list, still tries the call.
    if (names && operatorListLooksReady(names) && !grantsToolsListed(names)) return { kind: "unavailable" };
    const raw = await callTool<ListActiveGrantsResult>(
      LIST_ACTIVE_GRANTS,
      grantArgs(patronNpub, {}),
      { bestEffort: true, ...opts },
    );
    return parseListActiveGrants(raw);
  } catch (e) {
    if (isMissingGrantsTool(e)) return { kind: "unavailable" };
    return { kind: "failed", message: e instanceof Error ? e.message : translate("grants.unreadable") };
  }
}

/** Revoke holder sessions. Self-revoke runs at once; anything wider may step up. Free. */
export async function revokeHolderGrants(
  request: HolderRevokeRequest,
  patronNpub?: string,
  opts?: CallOptions,
): Promise<HolderRevokeOutcome> {
  try {
    const raw = await callTool<RevokeHolderGrantsResult>(
      REVOKE_HOLDER_GRANTS,
      grantArgs(patronNpub, {
        ...(request.holder_ids ? { holder_ids: request.holder_ids } : {}),
        ...(request.revoke_all ? { revoke_all: true } : {}),
        ...(request.step_up_nonce ? { step_up_nonce: request.step_up_nonce } : {}),
      }),
      opts,
    );
    return parseRevokeHolderGrants(raw);
  } catch (e) {
    return { kind: "failed", message: e instanceof Error ? e.message : translate("grants.notRevoked") };
  }
}

/** Revoke peer grants this patron issued. Free. */
export async function revokePeerGrants(
  request: PeerRevokeRequest,
  patronNpub?: string,
  opts?: CallOptions,
): Promise<PeerRevokeOutcome> {
  try {
    const raw = await callTool<RevokePeerGrantsResult>(
      REVOKE_PEER_GRANTS,
      grantArgs(patronNpub, {
        ...(request.peer_npubs ? { peer_npubs: request.peer_npubs } : {}),
        ...(request.revoke_all ? { revoke_all: true } : {}),
      }),
      opts,
    );
    return parseRevokePeerGrants(raw);
  } catch (e) {
    return { kind: "failed", message: e instanceof Error ? e.message : translate("grants.notRevoked") };
  }
}

export interface PollStepUpOptions {
  intervalMs?: number;
  signal?: AbortSignal;
  now?: () => number;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
}

function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
      return;
    }
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(t);
      reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
    }, { once: true });
  });
}

const HOLDER_KINDS = new Set(["ok", "step_up", "pending", "denied", "expired", "failed"]);

function asHolderOutcome(raw: unknown): HolderRevokeOutcome {
  const r = asRecord(raw);
  if (r && typeof r.kind === "string" && HOLDER_KINDS.has(r.kind)) return raw as HolderRevokeOutcome;
  return parseRevokeHolderGrants(raw);
}

/**
 * Poll `revoke_holder_grants` with `step_up_nonce` until the DM is approved,
 * denied, expired, or the caller aborts. Pending answers keep waiting.
 * `poll` may return a raw tool answer or an already parsed outcome.
 */
export async function pollHolderStepUp(
  poll: () => Promise<unknown>,
  challenge: StepUpChallenge,
  opts: PollStepUpOptions = {},
): Promise<HolderRevokeOutcome> {
  const interval = opts.intervalMs ?? STEP_UP_POLL_MS;
  const now = opts.now ?? Date.now;
  const sleep = opts.sleep ?? defaultSleep;
  for (;;) {
    if (opts.signal?.aborted) return { kind: "failed", message: translate("grants.cancelled") };
    if (challenge.expires_at > 0 && now() / 1000 >= challenge.expires_at) {
      return { kind: "expired", message: translate("grants.expired") };
    }
    let outcome: HolderRevokeOutcome;
    try {
      outcome = asHolderOutcome(await poll());
    } catch (e) {
      if (opts.signal?.aborted) return { kind: "failed", message: translate("grants.cancelled") };
      return { kind: "failed", message: e instanceof Error ? e.message : translate("grants.notRevoked") };
    }
    if (outcome.kind !== "pending" && outcome.kind !== "step_up") return outcome;
    try {
      await sleep(interval, opts.signal);
    } catch {
      return { kind: "failed", message: translate("grants.cancelled") };
    }
  }
}
