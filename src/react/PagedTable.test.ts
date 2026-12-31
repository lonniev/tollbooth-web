/**
 * Pin the shared table chrome: zero-based pages, sort headers, and the frame.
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

interface Drawn {
  controls: (props: Record<string, unknown>) => string;
  header: (props: Record<string, unknown>) => string;
  shell: (props: Record<string, unknown>) => string;
}

let draw: Drawn;
let dispose: () => void;

before(async () => {
  const out = await build({
    stdin: {
      contents: `import { createElement } from "react";
        import { renderToStaticMarkup } from "react-dom/server";
        import { PageControls, SortHeader, TableShell } from "./PagedTable.tsx";
        export const draw = {
          controls: (props) => renderToStaticMarkup(createElement(PageControls, props)),
          header: (props) => renderToStaticMarkup(createElement(SortHeader, props)),
          shell: (props) => renderToStaticMarkup(createElement(TableShell, props, createElement("tbody"))),
        };`,
      resolveDir: fileURLToPath(new URL(".", import.meta.url)),
      loader: "tsx",
    },
    bundle: true, format: "cjs", platform: "node", jsx: "automatic", write: false, logLevel: "silent",
  });
  const dir = mkdtempSync(join(tmpdir(), "draw-paged-"));
  const file = join(dir, "draw.cjs");
  writeFileSync(file, out.outputFiles[0].text);
  draw = ((await import(pathToFileURL(file).href)).default as { draw: Drawn }).draw;
  dispose = () => rmSync(dir, { recursive: true, force: true });
});
after(() => dispose());

describe("PageControls", () => {
  it("labels pages from one, while the index it reports stays zero-based", () => {
    const html = draw.controls({ page: 0, pageSize: 10, total: 25, onPage: () => undefined });
    assert.match(html, /aria-label="Pages"/);
    assert.match(text(html), /Page 1 of 3/);
    assert.match(html, /disabled/);
    const last = draw.controls({ page: 2, pageSize: 10, total: 25, onPage: () => undefined });
    assert.match(text(last), /Page 3 of 3/);
  });

  it("hides itself on a single page when asked", () => {
    assert.equal(draw.controls({ page: 0, pageSize: 10, total: 4, onPage: () => undefined, hideSinglePage: true }), "");
    assert.match(draw.controls({ page: 0, pageSize: 10, total: 4, onPage: () => undefined }), /Page 1 of 1/);
  });

  it("clamps a page past the end onto the last page", () => {
    const html = draw.controls({ page: 9, pageSize: 10, total: 25, onPage: () => undefined });
    assert.match(text(html), /Page 3 of 3/);
  });
});

describe("SortHeader", () => {
  it("marks only the sorted column, and leaves a plain header without a button", () => {
    const sorted = draw.header({
      label: "Date", col: "date", activeCol: "date", dir: "desc", onSort: () => undefined,
    });
    assert.match(sorted, /aria-sort="descending"/);
    assert.match(sorted, /<button/);
    const other = draw.header({
      label: "Name", col: "name", activeCol: "date", dir: "desc", onSort: () => undefined,
    });
    assert.doesNotMatch(other, /aria-sort/);
    const plain = draw.header({ label: "Open", activeCol: "date", dir: "asc", onSort: () => undefined });
    assert.doesNotMatch(plain, /<button/);
  });

  it("can draw a div columnheader for a grid of divs", () => {
    const html = draw.header({
      label: "Date", col: "date", activeCol: "date", dir: "asc", onSort: () => undefined, as: "div",
    });
    assert.match(html, /role="columnheader"/);
    assert.match(html, /aria-sort="ascending"/);
  });
});

describe("TableShell", () => {
  it("is a box around a table, with the site's classes", () => {
    const html = draw.shell({ classNames: { root: "wrap", table: "data" } });
    assert.match(html, /<div class="wrap"><table class="data">/);
  });
});

describe("table words", () => {
  it("keeps the paging labels the chrome asks for", () => {
    assert.equal(en["table.pages"], "Pages");
    assert.equal(en["table.prev"], "← Prev");
  });
});
