/**
 * One vocabulary of accounting-kind marks for the wallet. Balance, invoice
 * and statement all read from here, so a deposit looks like a deposit on
 * every card and every site.
 */

export const ACCOUNTING_KIND = {
  balance: "⚡",
  deposited: "📥",
  consumed: "📤",
  expired: "⌛",
  tranches: "🎟️",
  nextExpiry: "⏰",
  invoice: "🧾",
  paid: "✅",
} as const;

export type AccountingKind = keyof typeof ACCOUNTING_KIND;

/** A statement purchase: credited deposits, an open invoice, or a lapsed one. */
export function statementPurchaseKind(status: string, credited?: number): AccountingKind {
  const word = status.toLowerCase();
  if (word.includes("expir") || word.includes("invalid")) return "expired";
  if (!credited && (word.includes("new") || word.includes("pend") || word.includes("process"))) return "invoice";
  return "deposited";
}
