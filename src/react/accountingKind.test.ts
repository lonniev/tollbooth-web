import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { ACCOUNTING_KIND, statementPurchaseKind } from "./accountingKind.ts";

describe("the wallet's accounting-kind marks", () => {
  it("gives each kind one emoji, shared by Balance, invoice and statement", () => {
    assert.deepEqual(ACCOUNTING_KIND, {
      balance: "⚡",
      deposited: "💰",
      consumed: "💸",
      expired: "⌛",
      tranches: "🎟️",
      nextExpiry: "⏰",
      invoice: "🧾",
      paid: "✅",
    });
  });

  it("reads a statement purchase as a deposit, an open invoice, or a lapse", () => {
    assert.equal(statementPurchaseKind("Settled", 5000), "deposited");
    assert.equal(statementPurchaseKind("Expired", 0), "expired");
    assert.equal(statementPurchaseKind("Invalid", 0), "expired");
    assert.equal(statementPurchaseKind("New", 0), "invoice");
    assert.equal(statementPurchaseKind("Processing", 0), "invoice");
    assert.equal(statementPurchaseKind("Pending", undefined), "invoice");
  });

  it("keeps the marks in one module, not copied into the cards", () => {
    const wallet = readFileSync(new URL("./Wallet.tsx", import.meta.url), "utf8");
    const topUp = readFileSync(new URL("./TopUp.tsx", import.meta.url), "utf8");
    const mark = readFileSync(new URL("./AccountingMark.tsx", import.meta.url), "utf8");
    assert.match(wallet, /AccountingMark/);
    assert.match(topUp, /AccountingMark/);
    assert.match(mark, /aria-hidden="true"/);
    for (const emoji of Object.values(ACCOUNTING_KIND)) {
      assert.equal(wallet.includes(emoji), false, `Wallet.tsx hardcodes ${emoji}`);
      assert.equal(topUp.includes(emoji), false, `TopUp.tsx hardcodes ${emoji}`);
    }
  });
});
