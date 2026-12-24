// InfoTip in a real browser: the bubble stays a readable width, and stays on
// screen. Run with `npm run test:e2e`; needs `npx playwright install chromium`.
// WebKit is used too when that browser is installed, because the shrink-to-fit
// collapse was first seen on iPad Safari.

import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { build } from "esbuild";
import { chromium, webkit, type Browser, type BrowserType, type Page } from "playwright";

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

const TIP = "An npub, a NIP-05 address, a frontend URL, or an MCP URL.";
const EDGE = 12;

type TipPage = { mount(): void; tip(): string };
const ask = <K extends keyof TipPage>(page: Page, name: K) =>
  page.evaluate(
    ([n]) => (globalThis as unknown as { infoTipPage: Record<string, () => unknown> }).infoTipPage[n as string](),
    [name] as const,
  ) as Promise<ReturnType<TipPage[K]>>;

let server: http.Server;
let base = "";

async function launch(browserType: BrowserType): Promise<Browser | null> {
  try {
    return await browserType.launch();
  } catch {
    return null;
  }
}

async function opened(browser: Browser): Promise<Page> {
  const context = await browser.newContext({
    viewport: { width: 820, height: 1180 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await page.goto(base);
  await page.waitForFunction(() => "infoTipPage" in globalThis);
  await ask(page, "mount");
  await page.waitForSelector("button.tb-info-tip-btn");
  return page;
}

async function openTip(page: Page, label: string) {
  await page.locator(`button[aria-label="${label}"]`).tap();
  await page.waitForSelector("[role=tooltip]");
  const tip = page.locator("[role=tooltip]");
  const box = await tip.boundingBox();
  assert.ok(box, "tooltip has a box");
  return { tip, box };
}

function suite(name: string, browserType: BrowserType) {
  describe(`InfoTip layout in ${name}`, () => {
    let browser: Browser | null = null;

    before(async () => {
      browser = await launch(browserType);
    });

    after(async () => {
      await browser?.close();
    });

    it("opens a readable bubble, not a one-character column", async (t) => {
      if (!browser) {
        t.skip(`${name} is not installed`);
        return;
      }
      const page = await opened(browser);
      const { box } = await openTip(page, "More info about Tollbooth DPYC MCP");
      assert.equal(await page.locator("[role=tooltip]").textContent(), TIP);
      assert.ok(box.width > 120, `width ${box.width} should be a readable bubble`);
      assert.ok(box.height < 160, `height ${box.height} should wrap as a sentence, not a column`);
      assert.ok(box.x >= EDGE - 0.5, `left ${box.x} stays on screen`);
      assert.ok(box.x + box.width <= 820 - EDGE + 0.5, `right ${box.x + box.width} stays on screen`);
      await page.context().close();
    });

    it("keeps a wide bubble inside the right and left edges", async (t) => {
      if (!browser) {
        t.skip(`${name} is not installed`);
        return;
      }
      const page = await opened(browser);
      const right = await openTip(page, "More info about Edge");
      assert.ok(right.box.width > 120, `right-edge width ${right.box.width}`);
      assert.ok(right.box.height < 160, `right-edge height ${right.box.height}`);
      assert.ok(right.box.x + right.box.width <= 820 - EDGE + 0.5, `right edge ${right.box.x + right.box.width}`);
      await page.keyboard.press("Escape");
      await page.waitForSelector("[role=tooltip]", { state: "detached" });

      const left = await openTip(page, "More info about Left");
      assert.ok(left.box.width > 120, `left-edge width ${left.box.width}`);
      assert.ok(left.box.x >= EDGE - 0.5, `left edge ${left.box.x}`);
      await page.context().close();
    });

    it("still paints the bubble when a card clips overflow", async (t) => {
      if (!browser) {
        t.skip(`${name} is not installed`);
        return;
      }
      const page = await opened(browser);
      const { box } = await openTip(page, "More info about Clipped");
      assert.ok(box.width > 120, `clipped-card width ${box.width}`);
      assert.ok(box.height < 160, `clipped-card height ${box.height}`);
      const hit = await page.evaluate(({ x, y }) => {
        const el = document.elementFromPoint(x, y);
        return el?.closest("[role=tooltip]") != null;
      }, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
      assert.equal(hit, true, "the bubble is painted, not clipped by overflow:hidden");
      await page.context().close();
    });
  });
}

describe("InfoTip layout", () => {
  before(async () => {
    const pageJs = await bundle("e2e/infoTipPage.ts");
    server = http.createServer((req, res) => {
      if (req.url === "/page.js") {
        res.setHeader("content-type", "text/javascript");
        res.end(pageJs);
        return;
      }
      res.setHeader("content-type", "text/html");
      res.end(
        '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><div id="root"></div><script type="module" src="/page.js"></script>',
      );
    });
    await new Promise<void>((ok) => server.listen(0, ok));
    base = `http://localhost:${(server.address() as AddressInfo).port}`;
  });

  after(() => {
    server?.close();
  });

  suite("Chromium", chromium);
  suite("WebKit", webkit);
});
