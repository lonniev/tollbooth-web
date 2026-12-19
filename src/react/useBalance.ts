/**
 * The signed-in patron's balance as React state. A nav chip, the wallet and
 * a funding row share one reading: a Refresh or a settled top-up on the
 * wallet re-renders every subscriber, with no route change.
 *
 * Unknown is null, never 0 — showing 0 to someone with funds sends them to
 * buy credits they already own. Sign-out and a change of npub clear it.
 */

import { useCallback, useEffect, useSyncExternalStore } from "react";
import {
  currentBalance,
  loadBalance,
  onBalanceChange,
  type BalanceState,
} from "../balance.ts";
import type { CheckBalanceResult } from "../standardTools.ts";

const onServer = (): BalanceState => ({ bal: null, error: null, npub: "" });

export interface UseBalanceOptions {
  /**
   * Read the ledger on mount even when this npub already has a figure.
   * Wallet passes this so opening `/wallet` is a fresh read; a chip does not.
   */
  fresh?: boolean;
}

export interface BalanceHandle {
  bal: CheckBalanceResult | null;
  error: string | null;
  /** Whole sats, or null when unknown. */
  sats: number | null;
  /** Read the ledger again and publish the answer. */
  refresh: () => Promise<void>;
}

export function useBalance({ fresh = false }: UseBalanceOptions = {}): BalanceHandle {
  const snap = useSyncExternalStore(onBalanceChange, currentBalance, onServer);
  const refresh = useCallback(async () => {
    try {
      await loadBalance({ force: true });
    } catch {
      /* the error is on the store */
    }
  }, []);
  useEffect(() => {
    void loadBalance({ force: fresh }).catch(() => {});
  }, [fresh]);
  const sats =
    snap.error || typeof snap.bal?.balance_api_sats !== "number" ? null : snap.bal.balance_api_sats;
  return { bal: snap.bal, error: snap.error, sats, refresh };
}
