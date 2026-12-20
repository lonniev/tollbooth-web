/**
 * The gate's own frame: a card wide enough for a tablet, and the default
 * look of the tools under it — no list bullets, no underlined card copy.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { text } from "../../test-support/drawReact.ts";
import { en } from "../i18n/en.ts";
import type { NpubGateProps } from "./NpubGate.tsx";

let draw: (props: NpubGateProps) => string;
let dispose: () => void;

before(async () => {
  const out = await build({
    stdin: {
      contents: `import { createElement } from "react";
        import { renderToStaticMarkup } from "react-dom/server";
        import { configureTollbooth } from "../config.ts";
        import NpubGate from "./NpubGate.tsx";
        configureTollbooth({ slug: "chart", appName: "ChartRemotely", mcpUrl: "/mcp" });
        export const draw = (props) => renderToStaticMarkup(createElement(NpubGate, props));`,
      resolveDir: fileURLToPath(new URL(".", import.meta.url)),
      loader: "tsx",
    },
    bundle: true, format: "cjs", platform: "node", jsx: "automatic", write: false, logLevel: "silent",
  });
  const dir = mkdtempSync(join(tmpdir(), "draw-gate-"));
  const file = join(dir, "draw.cjs");
  writeFileSync(file, out.outputFiles[0].text);
  draw = ((await import(pathToFileURL(file).href)).default as { draw: (props: NpubGateProps) => string }).draw;
  dispose = () => rmSync(dir, { recursive: true, force: true });
});
after(() => dispose());

const base: NpubGateProps = { onLogin: () => {} };

describe("the sign-in gate", () => {
  it("is a centred card, full width on a phone and wider from a tablet up", () => {
    const html = draw(base);
    const root = html.match(/^<div class="[^"]*"/)?.[0] ?? "";
    assert.match(root, /mx-auto/);
    assert.match(root, /w-full/);
    assert.match(root, /max-w-2xl/);
  });

  it("draws the New to Nostr cards without bullets or underlines", () => {
    const html = draw(base);
    assert.ok(text(html).includes(en["signin.links.lead"]));
    const list = html.match(/<ul[^>]*class="[^"]*list-none[^"]*"/)?.[0] ?? "";
    assert.ok(list, "the tools list still carries list-none");
    const cards = [...html.matchAll(/<a [^>]*href="https:\/\/(?:0xchat\.com|apps\.apple\.com)[^"]*"[^>]*>/g)].map((m) => m[0]);
    assert.equal(cards.length, 2);
    for (const card of cards) assert.match(card, /no-underline/);
  });
});
