// The page script for the masonry e2e: cards of known height, a dropdown,
// and a field, packed the same way AccountPage packs its sections.

import { createElement as h, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import MasonryColumns from "../src/react/MasonryColumns.tsx";

let root: Root | null = null;

function Card({
  id,
  title,
  height,
  extra,
}: {
  id: string;
  title: string;
  height: number;
  extra?: ReturnType<typeof h>;
}) {
  return h(
    "section",
    {
      id,
      "data-card": id,
      style: {
        boxSizing: "border-box",
        height,
        padding: "12px",
        border: "1px solid #888",
        background: "#fff",
        position: "relative",
      },
    },
    h("strong", null, title),
    extra,
  );
}

function App() {
  const [open, setOpen] = useState(false);
  const [tall, setTall] = useState(false);
  return h(
    "div",
    { style: { padding: 16, font: "16px/1.4 system-ui, sans-serif" } },
    h(
      MasonryColumns,
      null,
      h(Card, {
        id: "patron",
        title: "Patron",
        height: 80,
        extra: h(
          "div",
          { style: { position: "relative", marginTop: 8 } },
          h(
            "button",
            {
              type: "button",
              id: "edit",
              "aria-expanded": open,
              onClick: () => setOpen((v) => !v),
            },
            "Edit ▾",
          ),
          open &&
            h(
              "div",
              {
                id: "edit-menu",
                role: "menu",
                style: {
                  position: "absolute",
                  top: "100%",
                  left: 0,
                  width: 180,
                  padding: 8,
                  background: "#fff",
                  border: "1px solid #333",
                  zIndex: 5,
                },
              },
              h("input", { id: "patron-name", defaultValue: "Lonnie" }),
            ),
        ),
      }),
      h(Card, { id: "viewing", title: "Viewing", height: tall ? 420 : 330 }),
      h(Card, { id: "language", title: "Language", height: 80 }),
      h(Card, { id: "session", title: "Session", height: 120 }),
    ),
    h(
      "div",
      { id: "sign-out-row", style: { marginTop: 12 } },
      h("button", { type: "button", id: "sign-out" }, "Log out"),
    ),
    h(
      "button",
      { type: "button", id: "grow-viewing", onClick: () => setTall(true) },
      "Grow Viewing",
    ),
  );
}

const api = {
  mount() {
    const host = document.getElementById("root");
    if (!host) throw new Error("missing #root");
    root = createRoot(host);
    root.render(h(App));
  },
};

(globalThis as { masonryPage?: typeof api }).masonryPage = api;
