/**
 * GhostedPreview: a live banner, then a muted aria-hidden sketch with no
 * names, values or sample records.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { drawer, text, type Drawer } from "../../test-support/drawReact.ts";
import type { GhostedPreviewProps } from "./GhostedPreview.tsx";

let d: Drawer<GhostedPreviewProps>;
before(async () => {
  d = await drawer<GhostedPreviewProps>("./GhostedPreview.tsx");
});
after(() => d.dispose());

const LIVE = /Ada |North ridge|\$[0-9]|12 ha|Sample /i;

describe("GhostedPreview gallery", () => {
  it("keeps the banner live and hides the muted cards from assistive tech", () => {
    const html = d.draw({
      mode: "gallery",
      banner: "Buy credits",
      images: [
        { src: "https://example.test/a.jpg", objectPosition: "center" },
        { src: "https://example.test/b.jpg", objectPosition: "center top" },
      ],
    });
    assert.match(html, /Buy credits/);
    assert.match(html, /aria-hidden="true"/);
    const preview = html.slice(html.indexOf("tb-ghost-preview"));
    assert.match(preview, /aria-hidden="true"/);
    assert.match(html, /pointer-events:none/);
    assert.match(html, /src="https:\/\/example.test\/a.jpg"/);
    assert.match(html, /object-position:center top/);
    assert.match(html, /loading="lazy"/);
    assert.match(html, /alt=""/);
    assert.equal((html.match(/tb-ghost-card/g) ?? []).length, 2);
    assert.ok((html.match(/tb-ghost-bar/g) ?? []).length > 0);
    assert.doesNotMatch(text(html), LIVE);
    assert.doesNotMatch(html.slice(0, html.indexOf("tb-ghost-preview")), /aria-hidden="true"/);
  });

  it("draws skeleton cards when no pictures are given, still with no live copy", () => {
    const html = d.draw({ mode: "gallery", cards: 3 });
    assert.equal((html.match(/tb-ghost-card/g) ?? []).length, 3);
    assert.doesNotMatch(html, /<img/);
    assert.doesNotMatch(text(html), LIVE);
  });
});

describe("GhostedPreview table", () => {
  it("draws a muted table skeleton with the asked-for columns and rows", () => {
    const html = d.draw({ mode: "table", columns: 4, rows: 3, banner: "Buy credits" });
    assert.match(html, /Buy credits/);
    assert.match(html, /<table/);
    assert.equal((html.match(/<th>/g) ?? []).length, 4);
    assert.equal((html.match(/<tr>/g) ?? []).length, 4, "one header row and three body rows");
    assert.doesNotMatch(html, /<img/);
    assert.doesNotMatch(text(html), LIVE);
    const preview = html.slice(html.indexOf("tb-ghost-preview"));
    assert.match(preview, /aria-hidden="true"/);
  });
});
