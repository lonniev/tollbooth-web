/**
 * Wallet and a nav chip share one balance: load, Refresh and a settled
 * top-up update every subscriber, two chips do not double-fetch, sign-out
 * clears the figure, and redeeming a coupon leaves it alone.
 */

import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { after, before, beforeEach, describe, it } from "node:test";
import { Window } from "happy-dom";
import { build } from "esbuild";
import { act } from "react";
import { ledger, resetLedger } from "../../test-support/mockStandardTools.ts";

interface AppModule {
  boot: () => void;
  mount: (wallet: boolean) => void;
  unmount: () => void;
  signOut: () => void;
  signIn: (npub: string) => void;
}

let dir = "";
let app: AppModule | undefined;
let window: Window | undefined;

function chip(id: string): string {
  return document.querySelector(`[data-chip="${id}"]`)?.textContent ?? "";
}

function walletFigure(): string {
  return document.querySelector(".tb-wallet-figure")?.textContent ?? "";
}

async function flush(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await Promise.resolve();
  });
}

async function click(selector: string): Promise<void> {
  const el = document.querySelector(selector);
  assert.ok(el, selector);
  await act(async () => {
    (el as HTMLElement).click();
    await Promise.resolve();
    await Promise.resolve();
  });
}

before(async () => {
  window = new Window({ url: "https://example.test/" });
  const g = globalThis as typeof globalThis & Record<string, unknown>;
  const set = (name: string, value: unknown) => {
    Object.defineProperty(g, name, { value, configurable: true, writable: true });
  };
  set("window", window);
  set("document", window.document);
  set("navigator", window.navigator);
  set("HTMLElement", window.HTMLElement);
  set("HTMLButtonElement", window.HTMLButtonElement);
  set("HTMLInputElement", window.HTMLInputElement);
  set("Node", window.Node);
  set("MutationObserver", window.MutationObserver);
  set("getComputedStyle", window.getComputedStyle.bind(window));
  set("requestAnimationFrame", (cb: FrameRequestCallback) => window.setTimeout(() => cb(Date.now()), 0));
  set("localStorage", window.localStorage);
  set("IS_REACT_ACT_ENVIRONMENT", true);

  const out = await build({
    stdin: {
      contents: `export { boot, mount, unmount, signOut, signIn } from "./walletSyncApp.tsx";`,
      resolveDir: new URL("../../test-support/", import.meta.url).pathname,
      loader: "tsx",
    },
    bundle: true,
    format: "esm",
    platform: "browser",
    jsx: "automatic",
    write: false,
    logLevel: "silent",
    plugins: [
      {
        name: "mock-standard-tools",
        setup(b) {
          b.onResolve({ filter: /standardTools\.ts$/ }, (args) => {
            if (args.importer.includes("mockStandardTools")) return undefined;
            return { path: new URL("../../test-support/mockStandardTools.ts", import.meta.url).pathname };
          });
        },
      },
    ],
  });
  dir = mkdtempSync(join(tmpdir(), "wallet-sync-"));
  const file = join(dir, "app.js");
  writeFileSync(file, out.outputFiles[0].text);
  app = (await import(pathToFileURL(file).href)) as AppModule;
  document.body.innerHTML = `<div id="root"></div>`;
  app.boot();
});

after(() => {
  app?.unmount();
  if (dir) rmSync(dir, { recursive: true, force: true });
  window?.close();
});

beforeEach(async () => {
  await act(async () => {
    app?.unmount();
  });
  resetLedger();
  document.body.innerHTML = `<div id="root"></div>`;
  app?.boot();
});

describe("Wallet and the nav chip", () => {
  it("shows the figure Wallet read, on the card and on every chip", async () => {
    await act(async () => {
      app.mount(true);
    });
    await flush();
    assert.equal(walletFigure(), "340");
    assert.equal(chip("nav"), "340");
    assert.equal(chip("other"), "340");
    assert.equal(ledger.reads, 1);
  });

  it("updates every chip when Wallet Refresh reads a new figure", async () => {
    await act(async () => {
      app.mount(true);
    });
    await flush();
    ledger.nextBalance = 500;
    await click(".tb-wallet-refresh");
    await flush();
    assert.equal(walletFigure(), "500");
    assert.equal(chip("nav"), "500");
    assert.equal(chip("other"), "500");
    assert.equal(ledger.reads, 2);
  });

  it("updates every chip when a top-up payment settles", async () => {
    await act(async () => {
      app.mount(true);
    });
    await flush();
    const tile = [...document.querySelectorAll(".tb-wallet-tile")].find((el) => el.textContent?.includes("500"));
    assert.ok(tile);
    await act(async () => {
      (tile as HTMLElement).click();
    });
    await click(".tb-wallet-create");
    await flush();
    const check = [...document.querySelectorAll("button")].find((b) => b.textContent === "Check now");
    assert.ok(check, "Check now");
    await act(async () => {
      check.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    await flush();
    assert.match(document.body.textContent ?? "", /Paid\. 500 sats added/);
    assert.equal(walletFigure(), "840");
    assert.equal(chip("nav"), "840");
    assert.equal(chip("other"), "840");
  });

  it("lets two chips share the read Wallet already made", async () => {
    await act(async () => {
      app.mount(true);
    });
    await flush();
    assert.equal(ledger.reads, 1);
    assert.equal(chip("nav"), "340");
    assert.equal(chip("other"), "340");
  });

  it("clears every chip on sign-out", async () => {
    await act(async () => {
      app.mount(true);
    });
    await flush();
    assert.equal(chip("nav"), "340");
    await act(async () => {
      app.signOut();
    });
    await flush();
    assert.equal(chip("nav"), "—");
    assert.equal(chip("other"), "—");
    assert.equal(walletFigure(), "—");
  });

  it("does not keep the previous patron's figure after the npub changes", async () => {
    await act(async () => {
      app.mount(true);
    });
    await flush();
    ledger.nextBalance = 12;
    await act(async () => {
      app.signIn("npub1bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb");
    });
    await flush();
    assert.equal(chip("nav"), "—");
    assert.equal(walletFigure(), "—");
  });

  it("leaves the balance alone when a coupon is redeemed", async () => {
    await act(async () => {
      app.mount(true);
    });
    await flush();
    const reads = ledger.reads;
    const input = document.querySelector(".tb-wallet-coupons input") as HTMLInputElement;
    assert.ok(input);
    const setValue = Object.getOwnPropertyDescriptor(window!.HTMLInputElement.prototype, "value")?.set;
    assert.ok(setValue);
    await act(async () => {
      setValue.call(input, "SPRING");
      input.dispatchEvent(new window!.Event("input", { bubbles: true }));
    });
    const redeem = [...document.querySelectorAll(".tb-wallet-coupons button")].find((b) => b.textContent === "Redeem");
    assert.ok(redeem);
    assert.equal((redeem as HTMLButtonElement).disabled, false);
    await act(async () => {
      redeem.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await flush();
    assert.equal(ledger.redeems, 1);
    assert.equal(ledger.reads, reads);
    assert.equal(walletFigure(), "340");
    assert.equal(chip("nav"), "340");
  });
});
