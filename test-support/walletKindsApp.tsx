import { createRoot, type Root } from "react-dom/client";
import Wallet from "../src/react/Wallet.tsx";
import { setStoredNpub } from "../src/identity.ts";
import { configureTollbooth } from "../src/config.ts";

let root: Root | null = null;

export function boot(): void {
  configureTollbooth({ slug: "chart", appName: "ChartRemotely", mcpUrl: "/mcp" });
  setStoredNpub("npub1aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
}

export function mount(): void {
  const host = document.getElementById("root");
  if (!host) throw new Error("missing #root");
  root = createRoot(host);
  root.render(<Wallet />);
}

export function unmount(): void {
  root?.unmount();
  root = null;
}
