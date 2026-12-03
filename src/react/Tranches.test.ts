/**
 * The tranche list as a person sees it: two spans per line when no site
 * decoration is passed (the list every FE already ships), and a name and
 * mark only when decorateTranche returns them.
 */

import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { drawer, text, type Drawer } from "../../test-support/drawReact.ts";
import { en } from "../i18n/en.ts";
import { formatDate, resolveTimeZone } from "../timezone.ts";
import type { CreditTranche } from "../standardTools.ts";
import { formatSats } from "../wallet.ts";
import type { DecorateTranche } from "./Wallet.tsx";

type Props = { tranches: CreditTranche[]; decorateTranche?: DecorateTranche };

const TRANCHES: CreditTranche[] = [
  { id: "t1", amount_sats: 1000, remaining_sats: 400, expires_at: "2026-12-31T00:00:00Z", created_at: "2026-11-01T00:00:00Z" },
  { id: "t2", amount_sats: 100, remaining_sats: 100, expires_at: null, created_at: null },
];

let d: Drawer<Props>;
const draw = (props: Props) => d.draw(props);
before(async () => {
  d = await drawer<Props>("./Tranches.tsx");
});
after(() => d.dispose());

function undecorated() {
  return draw({ tranches: TRANCHES });
}

describe("the tranche list", () => {
  it("without a hook is the same two-span lines the wallet already ships", () => {
    const html = undecorated();
    assert.match(html, /data-tour="tb\.wallet\.tranches"/);
    assert.ok(text(html).includes(en["wallet.tranches"]));
    assert.doesNotMatch(html, /tb-wallet-tranche-mark/);
    assert.doesNotMatch(html, /tb-wallet-tranche-name/);
    const items = html.match(/<li class="tb-wallet-line">[\s\S]*?<\/li>/g) ?? [];
    assert.equal(items.length, 2);
    for (const li of items) {
      const spans = li.match(/<span>/g) ?? [];
      assert.equal(spans.length, 2, `expected two spans, got ${spans.length} in ${li}`);
    }
    const zone = resolveTimeZone("auto");
    const line1 = `${formatSats(400)} / ${formatSats(1000)} sats`;
    const expires = en["wallet.trancheExpires"].replace("{{date}}", formatDate("2026-12-31T00:00:00Z", zone));
    const line2 = `${formatSats(100)} / ${formatSats(100)} sats`;
    const words = text(html);
    assert.ok(words.includes(line1), `missing ${line1} in ${words}`);
    assert.ok(words.includes(expires), `missing ${expires} in ${words}`);
    assert.ok(words.includes(line2), `missing ${line2} in ${words}`);
    assert.ok(words.includes(en["wallet.trancheNoExpiry"]));
  });

  it("names and marks a tranche only when decorateTranche returns them", () => {
    const html = draw({
      tranches: TRANCHES,
      decorateTranche: (tr) => tr.amount_sats >= 1000
        ? { name: "Full city", mark: "☕" }
        : { name: "Green bean", mark: "🌱" },
    });
    assert.match(html, /<span class="tb-wallet-tranche-mark">☕<\/span>/);
    assert.match(html, /<span class="tb-wallet-tranche-mark">🌱<\/span>/);
    assert.match(html, /<span class="tb-wallet-tranche-name">Full city<\/span>/);
    assert.match(html, /<span class="tb-wallet-tranche-name">Green bean<\/span>/);
    const words = text(html);
    assert.ok(words.includes(`${formatSats(400)} / ${formatSats(1000)} sats`));
    assert.ok(words.includes(en["wallet.trancheNoExpiry"]));
  });

  it("leaves a tranche undecorated when the hook returns nothing for it", () => {
    const html = draw({
      tranches: TRANCHES,
      decorateTranche: (tr) => tr.id === "t1" ? { name: "Full city", mark: "☕" } : undefined,
    });
    const items = html.match(/<li class="tb-wallet-line">[\s\S]*?<\/li>/g) ?? [];
    assert.match(items[0]!, /tb-wallet-tranche-mark/);
    assert.doesNotMatch(items[1]!, /tb-wallet-tranche-mark/);
    assert.doesNotMatch(items[1]!, /tb-wallet-tranche-name/);
    const spans = items[1]!.match(/<span>/g) ?? [];
    assert.equal(spans.length, 2);
  });
});
