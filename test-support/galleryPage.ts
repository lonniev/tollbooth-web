// The page script for the gallery e2e: a carousel, a grid, and both ghost modes.

import { createElement as h, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import CardGallery, { type GalleryItem } from "../src/react/CardGallery.tsx";
import GhostedPreview from "../src/react/GhostedPreview.tsx";

const ITEMS: GalleryItem[] = Array.from({ length: 6 }, (_, i) => ({
  id: `c${i}`,
  caption: `Card ${i + 1}`,
  monogram: `C${i + 1}`,
  meta: "Preview",
}));

let root: Root | null = null;

function App() {
  const [open, setOpen] = useState("c0");
  return h(
    "main",
    { style: { padding: "12px", maxWidth: "100%" } },
    h(CardGallery, {
      items: ITEMS,
      selectedId: open,
      onSelect: (item) => setOpen(item.id),
      label: "Plots",
    }),
    h(CardGallery, { items: ITEMS, layout: "grid", label: "Plot grid" }),
    h(GhostedPreview, {
      banner: h("p", null, "Buy credits"),
      mode: "gallery",
      cards: 4,
    }),
    h(GhostedPreview, { mode: "table", columns: 5, rows: 4 }),
  );
}

const api = {
  mount(): void {
    const host = document.getElementById("root");
    if (!host) throw new Error("missing #root");
    root = createRoot(host);
    root.render(h(App));
  },
  unmount(): void {
    root?.unmount();
    root = null;
  },
};

(globalThis as { galleryPage?: typeof api }).galleryPage = api;
