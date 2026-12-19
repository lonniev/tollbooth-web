/**
 * The signed-in patron's balance, kept once for the page.
 *
 * Wallet, a nav chip and a funding row all want the same figure. One store
 * reads it, remembers it, and tells every listener when it changes, so a
 * Refresh or a settled top-up on `/wallet` updates the chip in the bar
 * without a route change.
 *
 * A peer reading another account (`checkBalance({ forNpub })`) never writes
 * here: that is someone else's ledger. Redeeming a coupon records a discount
 * and does not credit sats, so it does not touch this store either.
 *
 * Sign-out and a change of npub drop the figure, so a previous patron's
 * balance never lingers.
 */

import { getStoredNpub, onIdentityChange } from "./identity.ts";
import { checkBalance, type CheckBalanceResult } from "./standardTools.ts";

/** What a subscriber reads: the last answer, any error, and whose it is. */
export interface BalanceState {
  /** The last successful `check_balance` answer, or null before one. */
  bal: CheckBalanceResult | null;
  /** The last failed read, or null. */
  error: string | null;
  /** The npub this snapshot belongs to. Empty when signed out. */
  npub: string;
}

const EMPTY: BalanceState = { bal: null, error: null, npub: "" };

let state: BalanceState = EMPTY;
const listeners = new Set<() => void>();
let inflight: Promise<CheckBalanceResult> | null = null;
let inflightNpub = "";
let watchingIdentity = false;

type BalanceReader = () => Promise<CheckBalanceResult>;
let readOwnBalance: BalanceReader = () => checkBalance();

/**
 * Tests stand in for the ledger. Pass null to restore the real read.
 * Not part of the public API.
 */
export function setBalanceReader(read: BalanceReader | null): void {
  readOwnBalance = read ?? (() => checkBalance());
}

function emit(): void {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      /* a listener error must not stop the rest */
    }
  }
}

function watchIdentity(): void {
  if (watchingIdentity) return;
  watchingIdentity = true;
  onIdentityChange(() => {
    if (getStoredNpub() !== state.npub || !getStoredNpub()) resetBalance();
  });
}

function samePatron(): boolean {
  return state.npub === getStoredNpub();
}

/** Drop the remembered figure and tell every listener. */
export function resetBalance(): void {
  inflight = null;
  inflightNpub = "";
  if (state === EMPTY) return;
  state = EMPTY;
  emit();
}

/**
 * The remembered balance. The same object until something changes, so a
 * snapshot reader (`useSyncExternalStore`) can use it as-is. A figure that
 * belongs to another npub reads as empty.
 */
export function currentBalance(): BalanceState {
  watchIdentity();
  if (state !== EMPTY && !samePatron()) return EMPTY;
  return state;
}

/** Hear every change of the remembered balance. Returns an unsubscribe function. */
export function onBalanceChange(fn: () => void): () => void {
  watchIdentity();
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export interface LoadBalanceOptions {
  /**
   * Read the ledger even when this npub already has a figure. Refresh, a
   * settled top-up and a funding check pass this; a chip that mounts after
   * Wallet already read does not.
   */
  force?: boolean;
}

/**
 * Read the signed-in patron's balance and publish it. Concurrent callers
 * share one request. Without `force`, a figure already read for this npub
 * is returned as-is, so a second subscriber does not call the service again.
 */
export async function loadBalance(opts: LoadBalanceOptions = {}): Promise<CheckBalanceResult> {
  watchIdentity();
  const npub = getStoredNpub();
  if (state !== EMPTY && state.npub !== npub) resetBalance();

  if (inflight && inflightNpub === npub) return inflight;
  if (!opts.force && state.bal && state.npub === npub && !state.error) return state.bal;

  inflightNpub = npub;
  let pending!: Promise<CheckBalanceResult>;
  pending = (async () => {
    try {
      const r = await readOwnBalance();
      if (getStoredNpub() !== npub) return r;
      if (r.error) state = { bal: state.npub === npub ? state.bal : null, error: r.error, npub };
      else state = { bal: r, error: null, npub };
      emit();
      return r;
    } catch (e) {
      if (getStoredNpub() === npub) {
        state = { bal: state.npub === npub ? state.bal : null, error: (e as Error).message, npub };
        emit();
      }
      throw e;
    } finally {
      if (inflight === pending) {
        inflight = null;
        inflightNpub = "";
      }
    }
  })();
  inflight = pending;
  return pending;
}
