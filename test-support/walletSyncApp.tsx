/**
 * Wallet beside a nav-style chip, for the sync tests. The chip uses
 * `useBalance`; Wallet reads, Refresh and a settled top-up publish through
 * the shared store.
 */

import { createRoot, type Root } from "react-dom/client";
import Wallet from "../src/react/Wallet.tsx";
import { useBalance } from "../src/react/useBalance.ts";
import { logOut, setStoredNpub } from "../src/identity.ts";
import { configureTollbooth } from "../src/config.ts";

function Chip({ id }: { id: string }) {
  const { sats } = useBalance();
  return <span data-chip={id}>{sats === null ? "—" : String(sats)}</span>;
}

function App({ wallet }: { wallet: boolean }) {
  return (
    <>
      <Chip id="nav" />
      <Chip id="other" />
      {wallet ? <Wallet /> : null}
    </>
  );
}

let root: Root | null = null;

export function boot(): void {
  configureTollbooth({ slug: "chart", appName: "ChartRemotely", mcpUrl: "/mcp" });
  setStoredNpub("npub1aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
}

export function mount(wallet: boolean): void {
  const host = document.getElementById("root");
  if (!host) throw new Error("missing #root");
  root = createRoot(host);
  root.render(<App wallet={wallet} />);
}

export function unmount(): void {
  root?.unmount();
  root = null;
}

export function signOut(): void {
  logOut();
}

export function signIn(npub: string): void {
  setStoredNpub(npub);
}
