/**
 * A ledger for the accounting-kind marks: a full Balance card, an invoice,
 * a settled top-up, and a statement with a deposit, a lapse and usage.
 */

export * from "../src/standardTools.ts";
import type {
  AccountStatementResult,
  CheckBalanceResult,
  CheckPaymentResult,
  ListMyCouponsResult,
  PurchaseCreditsResult,
} from "../src/standardTools.ts";

export interface KindsLedger {
  paid: boolean;
}

const g = globalThis as typeof globalThis & { __walletKindsLedger?: KindsLedger };
export const ledger: KindsLedger = (g.__walletKindsLedger ??= { paid: false });

export function resetLedger(): void {
  ledger.paid = false;
}

export async function checkBalance(): Promise<CheckBalanceResult> {
  return {
    success: true,
    balance_api_sats: 753,
    total_deposited_api_sats: 16_550,
    total_consumed_api_sats: 9_187,
    total_expired_api_sats: 6_610,
    active_tranches: 10,
    next_expiration_iso: "2027-01-04T12:36:00Z",
    pending_invoices: 1,
    expiring_within_24h_sats: 40,
  };
}

export async function purchaseCredits(sats: number): Promise<PurchaseCreditsResult> {
  return {
    success: true,
    invoice_id: "inv-kinds",
    amount_sats: sats,
    lightning_invoice: "lnbc10u1kindstest00000000000000000000000000000000",
  };
}

export async function checkPayment(): Promise<CheckPaymentResult> {
  if (ledger.paid) return { success: true, status: "Settled", credits_granted: 500 };
  return { success: true, status: "New" };
}

export async function getAccountStatement(): Promise<AccountStatementResult> {
  return {
    purchase_history: [
      {
        invoice_id: "inv-settled",
        status: "Settled",
        amount_sats: 5_000,
        api_sats_credited: 5_000,
        created_at: "2026-12-01T10:00:00Z",
      },
      {
        invoice_id: "inv-expired",
        status: "Expired",
        amount_sats: 1_000,
        api_sats_credited: 0,
        created_at: "2026-11-12T10:00:00Z",
      },
    ],
    tool_usage_all_time: [{ tool: "post_tweet", calls: 90, api_sats: 900 }],
  };
}

export async function listMyCoupons(): Promise<ListMyCouponsResult> {
  return { success: true, count: 0, coupons: [] };
}
