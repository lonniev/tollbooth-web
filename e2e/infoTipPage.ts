// The page script for the InfoTip e2e test: the real component, on an iPad-sized
// screen, beside the same kind of field label that collapsed on Safari.

import { createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import InfoTip from "../src/react/InfoTip.tsx";

const TIP = "An npub, a NIP-05 address, a frontend URL, or an MCP URL.";

let root: Root | null = null;

function App() {
  return h(
    "div",
    { style: { padding: "24px", font: "16px/1.4 system-ui, sans-serif" } },
    h(
      "p",
      { id: "main" },
      "Tollbooth DPYC MCP",
      h(InfoTip, { text: TIP, label: "More info about Tollbooth DPYC MCP" }),
    ),
    h(
      "div",
      {
        id: "clip",
        style: { overflow: "hidden", width: "220px", height: "48px", marginTop: "80px", border: "1px dashed #999" },
      },
      "Clipped",
      h(InfoTip, { text: TIP, label: "More info about Clipped" }),
    ),
    h(
      "div",
      { id: "right", style: { position: "absolute", right: "8px", top: "24px" } },
      "Edge",
      h(InfoTip, { text: TIP, label: "More info about Edge" }),
    ),
    h(
      "div",
      { id: "left", style: { position: "absolute", left: "4px", top: "160px" } },
      h(InfoTip, { text: TIP, label: "More info about Left" }),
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
  tip: () => TIP,
};

(globalThis as { infoTipPage?: typeof api }).infoTipPage = api;
