// The tour offer in a real browser: how it is answered, and that nothing behind it is.
// Run with `npm run test:e2e`; needs `npx playwright install chromium`.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { build } from "esbuild";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";

const bundle = async (entry: string) => (await build({
  entryPoints: [entry], bundle: true, format: "esm", write: false, platform: "browser", target: "es2022",
})).outputFiles[0].text;
const css = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

type OfferPage = {
  open(): void;
  held(): string[];
  log(): string[];
  popover(): boolean;
  no(): { text: string; keyShown: boolean; shortcut: string | null };
  closeButton(): boolean;
};
const ask = <K extends keyof OfferPage>(page: Page, name: K, ...args: Parameters<OfferPage[K]>) =>
  page.evaluate(([n, a]) => ((globalThis as unknown as { offerPage: Record<string, (...x: unknown[]) => unknown> }).offerPage[n as string](...(a as unknown[]))), [name, args] as const) as Promise<ReturnType<OfferPage[K]>>;

let server: http.Server;
let base = "";
let browser: Browser;
const contexts: BrowserContext[] = [];

async function opened(touch = false): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 1024, height: 700 }, hasTouch: touch, isMobile: touch });
  contexts.push(context);
  const page = await context.newPage();
  await page.goto(base);
  await page.waitForFunction(() => "offerPage" in globalThis);
  await ask(page, "open");
  await page.waitForSelector(".tb-tour-offer");
  return page;
}

describe("the tour offer in Chromium", () => {
  before(async () => {
    const [pageJs, tourCss, driverCss] = await Promise.all([
      bundle("e2e/tourOfferPage.ts"),
      css("../tour.css"),
      css("../node_modules/driver.js/dist/driver.css"),
    ]);
    const assets: Record<string, [string, string]> = {
      "/page.js": ["text/javascript", pageJs],
      "/tour.css": ["text/css", tourCss],
      "/driver.css": ["text/css", driverCss],
    };
    server = http.createServer((req, res) => {
      const [type, body] = assets[req.url ?? ""] ?? ["text/html",
        '<!doctype html><link rel="stylesheet" href="/driver.css"><link rel="stylesheet" href="/tour.css"><script type="module" src="/page.js"></script>'];
      res.setHeader("content-type", type);
      res.end(body);
    });
    await new Promise<void>((ok) => server.listen(0, ok));
    base = `http://localhost:${(server.address() as AddressInfo).port}`;
    browser = await chromium.launch();
  });

  after(async () => {
    await Promise.all(contexts.map((c) => c.close()));
    await browser?.close();
    server?.close();
  });

  it("answers No to Esc, once, and gives the page back", async () => {
    const page = await opened();
    assert.deepEqual(await ask(page, "held"), ["app", "toast"]);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !(globalThis as unknown as { offerPage: OfferPage }).offerPage.popover());
    assert.deepEqual(await ask(page, "log"), ["no"]);
    assert.deepEqual(await ask(page, "held"), []);
  });

  it("answers No to the ✕", async () => {
    const page = await opened();
    assert.equal(await ask(page, "closeButton"), true);
    await page.locator(".tb-tour-offer .driver-popover-close-btn").click();
    await page.waitForFunction(() => !(globalThis as unknown as { offerPage: OfferPage }).offerPage.popover());
    assert.deepEqual(await ask(page, "log"), ["no"]);
  });

  it("answers No to a tap outside, and the board under that tap is not pressed", async () => {
    const page = await opened();
    await page.mouse.click(40, 40);
    await page.waitForFunction(() => !(globalThis as unknown as { offerPage: OfferPage }).offerPage.popover());
    assert.deepEqual(await ask(page, "log"), ["no"]);
  });

  it("does not let a key reach the board while the question is open", async () => {
    const page = await opened();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Space");
    assert.deepEqual(await ask(page, "log"), []);
    assert.equal(await ask(page, "popover"), true);
  });

  it("starts the tour on Yes, with the page given back first", async () => {
    const page = await opened();
    await page.locator(".tb-tour-yes").click();
    await page.waitForFunction(() => (globalThis as unknown as { offerPage: OfferPage }).offerPage.log().includes("yes"));
    assert.deepEqual(await ask(page, "log"), ["yes"]);
    assert.deepEqual(await ask(page, "held"), []);
  });

  it("prints Esc on the No button on a desk and on a touch screen", async () => {
    const desk = await opened();
    assert.deepEqual(await ask(desk, "no"), { text: "No Esc", keyShown: true, shortcut: "Escape" });
    const phone = await opened(true);
    assert.deepEqual(await ask(phone, "no"), { text: "No Esc", keyShown: true, shortcut: "Escape" });
  });
});
