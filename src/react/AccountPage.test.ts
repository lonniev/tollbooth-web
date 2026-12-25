/**
 * First paint of the shared Account page: groups, the masonry pack, and
 * Log out sitting full width under the You cards.
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { text } from "../../test-support/drawReact.ts";
import type { AccountPageProps } from "./AccountPage.tsx";

const NPUB = "npub1sg6plzptd64u62a878hep2kev88swjh3tw00gjsfl8f237lmu63q0uf63m";
const src = readFileSync(new URL("./AccountPage.tsx", import.meta.url), "utf8");

let draw: (props: AccountPageProps) => string;
let dispose: () => void;

before(async () => {
  const out = await build({
    stdin: {
      contents: `import { createElement } from "react";
        import { renderToStaticMarkup } from "react-dom/server";
        import { configureTollbooth } from "../config.ts";
        import AccountPage from "./AccountPage.tsx";
        configureTollbooth({ slug: "chart", appName: "ChartRemotely", mcpUrl: "/mcp" });
        export const draw = (props) => renderToStaticMarkup(createElement(AccountPage, props));`,
      resolveDir: fileURLToPath(new URL(".", import.meta.url)),
      loader: "tsx",
    },
    bundle: true, format: "cjs", platform: "node", jsx: "automatic", write: false, logLevel: "silent",
  });
  const dir = mkdtempSync(join(tmpdir(), "draw-account-"));
  const file = join(dir, "draw.cjs");
  writeFileSync(file, out.outputFiles[0].text);
  draw = ((await import(pathToFileURL(file).href)).default as { draw: (props: AccountPageProps) => string }).draw;
  dispose = () => rmSync(dir, { recursive: true, force: true });
});
after(() => dispose());

describe("AccountPage layout", () => {
  it("packs each group's cards and keeps Log out under the You pack", () => {
    const html = draw({ npub: NPUB, onSignOut: () => undefined });
    const you = html.slice(html.indexOf('data-account-group="you"'), html.indexOf('data-account-group="money"'));
    assert.match(you, /data-masonry="stack"/);
    assert.match(you, /data-masonry-item/);
    const masonryAt = you.indexOf("data-masonry=");
    const signOutAt = you.indexOf("Log out");
    assert.ok(masonryAt >= 0 && signOutAt > masonryAt, "Log out follows the packed cards");
    assert.doesNotMatch(html, /column-count/);
    assert.doesNotMatch(you, /grid-template-columns/);
    assert.match(text(html), /Profile/);
    assert.match(text(html), /You/);
  });

  it("still draws Log out when every You card is hidden", () => {
    const html = draw({
      npub: NPUB,
      profile: false,
      sessionKey: false,
      grants: false,
      timezone: false,
      theme: false,
      usage: false,
      peers: false,
      build: false,
      onSignOut: () => undefined,
    });
    assert.match(html, /data-account-group="you"/);
    assert.match(text(html), /Log out/);
    assert.doesNotMatch(html.slice(html.indexOf('data-account-group="you"')), /data-masonry=/);
  });

  it("uses shortest-column packing rather than a row-locked grid", () => {
    assert.match(src, /MasonryColumns/);
    assert.doesNotMatch(src, /gridTemplateColumns/);
    assert.doesNotMatch(src, /column-count/);
  });
});
