/**
 * The page's one balance: listeners hear a read, concurrent readers share it,
 * and a sign-out or a change of npub drops the previous patron's figure.
 */

import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  currentBalance,
  loadBalance,
  onBalanceChange,
  resetBalance,
  setBalanceReader,
} from "./balance.ts";
import { configureTollbooth } from "./config.ts";
import { logOut, setStoredNpub } from "./identity.ts";
import type { CheckBalanceResult, RedeemCouponResult } from "./standardTools.ts";
import { readFileSync } from "node:fs";

class MemoryStorage {
  #m = new Map<string, string>();
  getItem(k: string) { return this.#m.get(k) ?? null; }
  setItem(k: string, v: string) { this.#m.set(k, String(v)); }
  removeItem(k: string) { this.#m.delete(k); }
}

const NPUB_A = "npub1aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const NPUB_B = "npub1bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";

let reads = 0;
let answer: CheckBalanceResult = { success: true, balance_api_sats: 340 };
let delay: Promise<void> | null = null;

beforeEach(() => {
  Object.defineProperty(globalThis, "localStorage", { value: new MemoryStorage(), configurable: true });
  configureTollbooth({ slug: "chart", appName: "ChartRemotely", mcpUrl: "/mcp" });
  reads = 0;
  answer = { success: true, balance_api_sats: 340 };
  delay = null;
  setBalanceReader(async () => {
    reads++;
    if (delay) await delay;
    return answer;
  });
  setStoredNpub(NPUB_A);
  resetBalance();
});

afterEach(() => {
  setBalanceReader(null);
  resetBalance();
});

describe("the shared balance", () => {
  it("tells every subscriber when a read lands", async () => {
    const seen: Array<number | null> = [];
    const other: Array<number | null> = [];
    const stop = onBalanceChange(() => seen.push(currentBalance().bal?.balance_api_sats ?? null));
    const stopOther = onBalanceChange(() => other.push(currentBalance().bal?.balance_api_sats ?? null));
    await loadBalance();
    assert.deepEqual(seen, [340]);
    assert.deepEqual(other, [340]);
    assert.equal(currentBalance().bal?.balance_api_sats, 340);
    stop();
    stopOther();
  });

  it("lets a later subscriber keep the figure without reading the ledger again", async () => {
    await loadBalance();
    assert.equal(reads, 1);
    const heard: number[] = [];
    const stop = onBalanceChange(() => heard.push(currentBalance().bal?.balance_api_sats ?? -1));
    const again = await loadBalance();
    assert.equal(again.balance_api_sats, 340);
    assert.equal(reads, 1);
    assert.deepEqual(heard, []);
    stop();
  });

  it("shares one in-flight read among concurrent callers", async () => {
    let release!: () => void;
    delay = new Promise((resolve) => {
      release = resolve;
    });
    const a = loadBalance();
    const b = loadBalance();
    const c = loadBalance({ force: true });
    assert.equal(reads, 1);
    release();
    const [ra, rb, rc] = await Promise.all([a, b, c]);
    assert.equal(ra.balance_api_sats, 340);
    assert.equal(rb.balance_api_sats, 340);
    assert.equal(rc.balance_api_sats, 340);
    assert.equal(reads, 1);
  });

  it("reads again when asked to, and publishes the new figure", async () => {
    await loadBalance();
    answer = { success: true, balance_api_sats: 840 };
    const heard: number[] = [];
    const stop = onBalanceChange(() => heard.push(currentBalance().bal?.balance_api_sats ?? -1));
    await loadBalance({ force: true });
    assert.equal(reads, 2);
    assert.deepEqual(heard, [840]);
    stop();
  });

  it("drops the figure on sign-out so the next patron never sees it", async () => {
    await loadBalance();
    assert.equal(currentBalance().bal?.balance_api_sats, 340);
    const heard: Array<number | null> = [];
    const stop = onBalanceChange(() => heard.push(currentBalance().bal?.balance_api_sats ?? null));
    logOut();
    assert.equal(currentBalance().bal, null);
    assert.equal(currentBalance().npub, "");
    assert.deepEqual(heard, [null]);
    stop();
  });

  it("drops the figure when the npub changes", async () => {
    await loadBalance();
    const heard: Array<number | null> = [];
    const stop = onBalanceChange(() => heard.push(currentBalance().bal?.balance_api_sats ?? null));
    setStoredNpub(NPUB_B);
    assert.equal(currentBalance().bal, null);
    assert.deepEqual(heard, [null]);
    answer = { success: true, balance_api_sats: 12 };
    await loadBalance();
    assert.equal(currentBalance().bal?.balance_api_sats, 12);
    assert.equal(currentBalance().npub, NPUB_B);
    stop();
  });

  it("ignores a late answer that belongs to the previous npub", async () => {
    let release!: () => void;
    delay = new Promise((resolve) => {
      release = resolve;
    });
    const pending = loadBalance();
    setStoredNpub(NPUB_B);
    answer = { success: true, balance_api_sats: 999 };
    release();
    await pending;
    assert.equal(currentBalance().bal, null);
    delay = null;
    await loadBalance();
    assert.equal(currentBalance().bal?.balance_api_sats, 999);
    assert.equal(currentBalance().npub, NPUB_B);
  });
});

describe("coupon redemption and the balance", () => {
  it("records a discount and credits no sats, so the store stays put", async () => {
    await loadBalance();
    const before = currentBalance();
    let notices = 0;
    const stop = onBalanceChange(() => notices++);
    const redeemed: RedeemCouponResult = {
      success: true,
      coupon_id: "c1",
      name: "SPRING",
      discount_percent: 20,
      uses_remaining: 1,
    };
    assert.equal("balance_api_sats" in redeemed, false);
    assert.equal("credits_granted" in redeemed, false);
    assert.equal("api_sats" in redeemed, false);
    const coupons = readFileSync(new URL("./react/CouponsPanel.tsx", import.meta.url), "utf8");
    assert.match(coupons, /redeemCoupon/);
    assert.doesNotMatch(coupons, /loadBalance|checkBalance|onBalanceChange/);
    const tools = readFileSync(new URL("./standardTools.ts", import.meta.url), "utf8");
    assert.match(tools, /Redeem an operator's code once; the discount then applies on its own/);
    assert.equal(currentBalance(), before);
    assert.equal(notices, 0);
    assert.equal(reads, 1);
    stop();
  });
});
