// Shortest-column masonry in a real browser: no overlapping cards, no
// row-height void under a short card, and an open dropdown stays visible.
// Run with `npm run test:e2e`; needs `npx playwright install chromium`.

import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { build } from "esbuild";
import { chromium, type Browser, type Page } from "playwright";

const bundle = async (entry: string) =>
  (
    await build({
      entryPoints: [entry],
      bundle: true,
      format: "esm",
      write: false,
      platform: "browser",
      target: "es2022",
      jsx: "automatic",
    })
  ).outputFiles[0].text;

let server: http.Server;
let base = "";
let browser: Browser;

async function opened(width: number): Promise<Page> {
  const context = await browser.newContext({ viewport: { width, height: 1100 } });
  const page = await context.newPage();
  await page.goto(base);
  await page.waitForFunction(() => "masonryPage" in globalThis);
  await page.evaluate(() => (globalThis as unknown as { masonryPage: { mount(): void } }).masonryPage.mount());
  await page.waitForSelector("[data-card=patron]");
  await page.waitForFunction(() => {
    const host = document.querySelector("[data-masonry]");
    return host?.getAttribute("data-masonry-cols") !== null;
  });
  return page;
}

type Box = { id: string; x: number; y: number; w: number; h: number; bottom: number; right: number };

async function boxes(page: Page): Promise<Box[]> {
  return page.$$eval("[data-card]", (els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return { id: el.id, x: r.x, y: r.y, w: r.width, h: r.height, bottom: r.bottom, right: r.right };
    }),
  );
}

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.right - 0.5 && a.right > b.x + 0.5 && a.y < b.bottom - 0.5 && a.bottom > b.y + 0.5;
}

function assertNoOverlap(cards: Box[]) {
  for (let i = 0; i < cards.length; i++) {
    for (let j = i + 1; j < cards.length; j++) {
      assert.equal(overlaps(cards[i], cards[j]), false, `${cards[i].id} overlaps ${cards[j].id}`);
    }
  }
}

describe("Account masonry layout", () => {
  before(async () => {
    const js = await bundle("test-support/masonryPage.ts");
    server = http.createServer((req, res) => {
      if (req.url === "/app.js") {
        res.writeHead(200, { "content-type": "text/javascript" });
        res.end(js);
        return;
      }
      res.writeHead(200, { "content-type": "text/html" });
      res.end(`<!doctype html><html><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>`);
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
    browser = await chromium.launch();
  });

  after(async () => {
    await browser?.close();
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  });

  it("stacks in one column on a phone, with Log out full width below", async () => {
    const page = await opened(390);
    await page.waitForSelector("[data-masonry=stack]");
    const cards = await boxes(page);
    assert.equal(cards.length, 4);
    assertNoOverlap(cards);
    for (let i = 1; i < cards.length; i++) {
      assert.ok(cards[i].y >= cards[i - 1].bottom - 0.5, `${cards[i].id} sits below ${cards[i - 1].id}`);
    }
    const host = await page.locator("[data-masonry]").boundingBox();
    const sign = await page.locator("#sign-out-row").boundingBox();
    assert.ok(host && sign);
    assert.ok(sign.y >= host.y + host.height - 1, "Log out sits below the pack");
    assert.ok(Math.abs(sign.width - host.width) < 2, "Log out stays full width");
    await page.context().close();
  });

  it("packs two columns on a tablet so Language rises under Patron", async () => {
    const page = await opened(900);
    await page.waitForSelector("[data-masonry=pack]");
    assert.equal(await page.locator("[data-masonry]").getAttribute("data-masonry-cols"), "2");
    const cards = await boxes(page);
    const byId = Object.fromEntries(cards.map((c) => [c.id, c]));
    assertNoOverlap(cards);
    assert.ok(byId.viewing.x > byId.patron.right - 1, "Viewing sits beside Patron");
    assert.ok(Math.abs(byId.language.x - byId.patron.x) < 2, "Language stays in Patron's column");
    const gap = byId.language.y - byId.patron.bottom;
    assert.ok(gap >= 8 && gap <= 20, `Language sits just under Patron, gap ${gap}`);
    assert.ok(byId.language.y < byId.viewing.bottom - 40, "Language does not wait for Viewing's row height");

    await page.locator("#edit").click();
    await page.waitForSelector("#edit-menu");
    const menu = await page.locator("#edit-menu").boundingBox();
    const patron = await page.locator("#patron").boundingBox();
    assert.ok(menu && patron);
    assert.ok(menu.height > 0 && menu.width > 0, "the Edit menu has a box");
    const clipped = await page.locator("#edit-menu").evaluate((el) => {
      const r = el.getBoundingClientRect();
      const mid = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !(mid === el || el.contains(mid));
    });
    assert.equal(clipped, false, "the Edit dropdown is not clipped");

    await page.locator("#patron-name").click();
    await page.locator("#patron-name").fill("Lonnie Patron");
    await page.evaluate(() => {
      const viewing = document.getElementById("viewing");
      if (viewing) viewing.style.height = "420px";
    });
    await page.waitForFunction(() => (document.getElementById("viewing")?.getBoundingClientRect().height ?? 0) > 400);
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const focused = await page.evaluate(() => document.activeElement?.id);
    assert.equal(focused, "patron-name", "repacking keeps focus in the open field");
    assert.equal(await page.locator("#patron-name").inputValue(), "Lonnie Patron");
    assert.equal(await page.locator("#edit-menu").count(), 1, "the open menu stays mounted");
    await page.context().close();
  });

  it("matches auto-fit column counts on iPad portrait, landscape, and desktop", async () => {
    for (const [width, cols] of [[768, "1"], [1024, "2"], [1180, "2"], [1440, "3"]] as const) {
      const page = await opened(width);
      const host = page.locator("[data-masonry]");
      await page.waitForFunction(
        (want) => document.querySelector("[data-masonry]")?.getAttribute("data-masonry-cols") === want,
        cols,
      );
      assert.equal(await host.getAttribute("data-masonry-cols"), cols, `${width}px`);
      const cards = await boxes(page);
      assertNoOverlap(cards);
      if (cols === "2") {
        const byId = Object.fromEntries(cards.map((c) => [c.id, c]));
        const gap = byId.language.y - byId.patron.bottom;
        assert.ok(gap >= 8 && gap <= 20, `${width}px Language gap ${gap}`);
      }
      await page.context().close();
    }
  });

  it("uses three columns on a wide desktop without overlapping", async () => {
    const page = await opened(1400);
    await page.waitForSelector("[data-masonry=pack]");
    assert.equal(await page.locator("[data-masonry]").getAttribute("data-masonry-cols"), "3");
    const cards = await boxes(page);
    assertNoOverlap(cards);
    const tops = new Set(cards.map((c) => Math.round(c.y)));
    assert.ok(tops.size <= 2, "four cards in three columns take at most two rows");
    const xs = new Set(cards.map((c) => Math.round(c.x)));
    assert.equal(xs.size, 3, "the first three cards take three columns");
    await page.context().close();
  });
});
