// CardGallery and GhostedPreview in a real browser: no horizontal page overflow
// at phone, tablet and desktop widths, in light and dark themes.
// Run with `npm run test:e2e`; needs `npx playwright install chromium`.

import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { readFileSync } from "node:fs";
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

const THEME = readFileSync(new URL("../theme.css", import.meta.url), "utf8");

let server: http.Server;
let base = "";
let browser: Browser;
let script = "";

async function opened(width: number, theme: "light" | "dark"): Promise<Page> {
  const context = await browser.newContext({ viewport: { width, height: 1100 } });
  const page = await context.newPage();
  await page.goto(`${base}/?theme=${theme}`);
  await page.waitForFunction(() => "galleryPage" in globalThis);
  await page.evaluate(() => (globalThis as unknown as { galleryPage: { mount(): void } }).galleryPage.mount());
  await page.waitForSelector("[data-gallery-card]");
  return page;
}

before(async () => {
  script = await bundle("test-support/galleryPage.ts");
  server = http.createServer((req, res) => {
    if (req.url?.startsWith("/app.js")) {
      res.writeHead(200, { "content-type": "text/javascript" });
      res.end(script);
      return;
    }
    const theme = new URL(req.url ?? "/", "http://local").searchParams.get("theme") === "dark" ? "dark" : "light";
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(`<!doctype html><html data-theme="${theme}"><head><meta charset="utf-8"><style>
      html, body { margin: 0; max-width: 100%; }
      ${THEME}
    </style></head><body><div id="root"></div>
    <script type="module" src="/app.js"></script></body></html>`);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as AddressInfo;
  base = `http://127.0.0.1:${addr.port}`;
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
});

describe("gallery overflow", () => {
  for (const width of [390, 768, 1024]) {
    for (const theme of ["light", "dark"] as const) {
      it(`keeps the page from scrolling sideways at ${width}px in ${theme}`, async () => {
        const page = await opened(width, theme);
        const overflow = await page.evaluate(() => {
          const doc = document.documentElement;
          return { scroll: doc.scrollWidth, client: doc.clientWidth };
        });
        assert.ok(
          overflow.scroll <= overflow.client + 1,
          `scrollWidth ${overflow.scroll} > clientWidth ${overflow.client} at ${width}px ${theme}`,
        );
        const ghost = page.locator(".tb-ghost-preview").first();
        assert.equal(await ghost.getAttribute("aria-hidden"), "true");
        await page.context().close();
      });
    }
  }
});
