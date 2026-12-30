/**
 * CardGallery: carousel and grid markup, lazy pictures, monogram fallback,
 * selection, and a track that can take arrow keys.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { drawer, text, type Drawer } from "../../test-support/drawReact.ts";
import type { CardGalleryProps, GalleryItem } from "./CardGallery.tsx";

function monogramFrom(text: string): string {
  const parts = text.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "·";
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

const ITEMS: GalleryItem[] = [
  { id: "a", src: "https://example.test/ridge.jpg", caption: "North ridge", alt: "North ridge", badge: "Open", meta: "12 ha" },
  { id: "b", caption: "Willow bed", monogram: "WB" },
];

let d: Drawer<CardGalleryProps>;
before(async () => {
  d = await drawer<CardGalleryProps>("./CardGallery.tsx");
});
after(() => d.dispose());

describe("monogramFrom", () => {
  it("takes the first letters of the first two words", () => {
    assert.equal(monogramFrom("North ridge"), "NR");
    assert.equal(monogramFrom("Willow"), "W");
    assert.equal(monogramFrom("  "), "·");
  });
});

describe("CardGallery markup", () => {
  it("draws a labelled carousel with Prev / Next and lazy pictures", () => {
    const html = d.draw({ items: ITEMS, onSelect: () => undefined, selectedId: "a" });
    assert.match(html, /aria-label="Gallery"/);
    assert.match(html, /tb-gallery-carousel/);
    assert.match(text(html), /Prev/);
    assert.match(text(html), /Next/);
    assert.match(html, /loading="lazy"/);
    assert.match(html, /object-position:center/);
    assert.match(html, /overflow-x:auto/);
    assert.match(html, /max-width:100%/);
    assert.match(html, /aria-pressed="true"/);
    assert.match(html, /tabindex="0"/);
    assert.match(text(html), /North ridge/);
    assert.match(text(html), /WB/);
  });

  it("honours aspect ratio and object position, including per card", () => {
    const html = d.draw({
      items: [{ id: "p", src: "https://example.test/face.jpg", caption: "Face", objectPosition: "center top" }],
      aspectRatio: "4 / 5",
      objectPosition: "center",
    });
    assert.match(html, /aspect-ratio:4 \/ 5/);
    assert.match(html, /object-position:center top/);
  });

  it("draws a wrapping grid without Prev / Next unless asked", () => {
    const html = d.draw({ items: ITEMS, layout: "grid" });
    assert.match(html, /tb-gallery-grid/);
    assert.doesNotMatch(text(html), /Prev/);
    assert.match(html, /<article/);
    const withControls = d.draw({ items: ITEMS, layout: "grid", showControls: true });
    assert.match(text(withControls), /Prev/);
  });

  it("uses a site's accessible name and control labels", () => {
    const html = d.draw({ items: ITEMS, label: "Plots", prevLabel: "Back", nextLabel: "On" });
    assert.match(html, /aria-label="Plots"/);
    assert.match(text(html), /Back/);
    assert.match(text(html), /On/);
  });
});
