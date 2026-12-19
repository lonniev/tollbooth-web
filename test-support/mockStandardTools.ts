/**
 * A ledger the Wallet sync tests drive: balance reads, a Lightning top-up,
 * and coupon redeem, with no MCP connection.
 */

export * from "../src/standardTools.ts";
import type {
  CheckBalanceResult,
  CheckPaymentResult,
  ListMyCouponsResult,
  PurchaseCreditsResult,
  RedeemCouponResult,
} from "../src/standardTools.ts";

export interface Ledger {
  reads: number;
  balance: number;
  nextBalance: number;
  purchases: number;
  redeems: number;
}

const g = globalThis as typeof globalThis & { __walletSyncLedger?: Ledger };

function fresh(): Ledger {
  return { reads: 0, balance: 340, nextBalance: 340, purchases: 0, redeems: 0 };
}

/** Shared with the bundled Wallet app: both sides read the same object. */
export const ledger: Ledger = (g.__walletSyncLedger ??= fresh());

export function resetLedger(): void {
  Object.assign(ledger, fresh());
}

export async function checkBalance(): Promise<CheckBalanceResult> {
  ledger.reads++;
  ledger.balance = ledger.nextBalance;
  return {
    success: true,
    balance_api_sats: ledger.balance,
    total_deposited_api_sats: ledger.balance,
    total_consumed_api_sats: 0,
    active_tranches: 1,
  };
}

export async function purchaseCredits(sats: number): Promise<PurchaseCreditsResult> {
  ledger.purchases++;
  return {
    success: true,
    invoice_id: "inv-1",
    amount_sats: sats,
    lightning_invoice: "lnbc1testinvoice",
  };
}

export async function checkPayment(): Promise<CheckPaymentResult> {
  ledger.nextBalance = ledger.balance + 500;
  return { success: true, status: "Settled", credits_granted: 500 };
}

export async function getAccountStatement(): Promise<{ purchase_history: []; tool_usage_all_time: [] }> {
  return { purchase_history: [], tool_usage_all_time: [] };
}

export async function listMyCoupons(): Promise<ListMyCouponsResult> {
  return { success: true, count: 0, coupons: [] };
}

export async function redeemCoupon(): Promise<RedeemCouponResult> {
  ledger.redeems++;
  return {
    success: true,
    coupon_id: "c1",
    name: "SPRING",
    discount_percent: 20,
    uses_remaining: 1,
  };
}

export async function forgetCoupon(): Promise<{ success: true }> {
  return { success: true };
}
