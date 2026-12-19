/**
 * The balance card's shell, drawn with no ledger yet: a dash, never 0, and
 * Refresh in the title row. The figures arrive after a read; this is the
 * layout every site shares before that read, and after it.
 */

import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { drawer, text, type Drawer } from "../../test-support/drawReact.ts";
import { en } from "../i18n/en.ts";

let d: Drawer<Record<string, never>>;
before(async () => {
  d = await drawer<Record<string, never>>("./Wallet.tsx");
});
after(() => d.dispose());

describe("the balance card", () => {
  it("puts Refresh with the title and a dash where the amount will be", () => {
    const html = d.draw({});
    const head = html.slice(html.indexOf("tb-wallet-balance-head"), html.indexOf("tb-wallet-hero"));
    assert.match(head, /tb-wallet-title/);
    assert.match(head, /tb-wallet-refresh/);
    assert.ok(text(head).includes(en["wallet.balance"]));
    assert.ok(text(head).includes(en["wallet.refresh"]));
    const figure = html.match(/class="tb-wallet-figure">([^<]*)</);
    assert.equal(figure?.[1], "—");
    assert.match(html, /tb-wallet-unit[^>]*>sats/);
    assert.match(html, /class="tb-wallet-kind" data-kind="balance" aria-hidden="true"/);
    assert.equal(html.includes("tb-wallet-stats"), false);
  });
});
