/**
 * Accounting-kind marks on the Balance card, the Lightning invoice, the
 * paid confirmation and the Statement. The words stay the i18n labels;
 * the marks are decorative.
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
import { ACCOUNTING_KIND } from "./accountingKind.ts";
import { ledger, resetLedger } from "../../test-support/walletKindsMock.ts";
import { en } from "../i18n/en.ts";

interface AppModule {
  boot: () => void;
  mount: () => void;
  unmount: () => void;
}

let dir = "";
let app: AppModule | undefined;
let window: Window | undefined;

async function flush(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await Promise.resolve();
  });
}

function mark(kind: keyof typeof ACCOUNTING_KIND, root: ParentNode = document): HTMLElement {
  const el = root.querySelector(`[data-kind="${kind}"]`);
  assert.ok(el, `missing mark ${kind}`);
  return el as HTMLElement;
}

function assertDecorative(el: HTMLElement, kind: keyof typeof ACCOUNTING_KIND): void {
  assert.equal(el.getAttribute("aria-hidden"), "true");
  assert.equal(el.textContent, ACCOUNTING_KIND[kind]);
  assert.equal(el.classList.contains("tb-wallet-kind"), true);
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
      contents: `export { boot, mount, unmount } from "./walletKindsApp.tsx";`,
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
            if (args.importer.includes("walletKindsMock")) return undefined;
            return { path: new URL("../../test-support/walletKindsMock.ts", import.meta.url).pathname };
          });
        },
      },
    ],
  });
  dir = mkdtempSync(join(tmpdir(), "wallet-kinds-"));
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

describe("wallet accounting-kind marks", () => {
  it("marks the Balance card without changing the figure or the labels", async () => {
    await act(async () => {
      app!.mount();
    });
    await flush();

    const figure = document.querySelector(".tb-wallet-figure");
    assert.equal(figure?.textContent, "753");
    assertDecorative(mark("balance"), "balance");

    const stats = document.querySelector(".tb-wallet-stats");
    assert.ok(stats);
    assertDecorative(mark("deposited", stats), "deposited");
    assertDecorative(mark("consumed", stats), "consumed");
    assertDecorative(mark("expired", stats), "expired");
    assertDecorative(mark("tranches", stats), "tranches");
    assert.ok(stats.textContent?.includes(en["wallet.deposited"]));
    assert.ok(stats.textContent?.includes(en["wallet.consumed"]));
    assert.ok(stats.textContent?.includes(en["wallet.expired"]));

    const expiry = document.querySelector(".tb-wallet-expiry");
    assert.ok(expiry);
    assertDecorative(mark("nextExpiry", expiry), "nextExpiry");
    assert.ok(expiry.textContent?.includes(en["wallet.nextExpiry"]));

    const notes = document.querySelector(".tb-wallet-notes");
    assert.ok(notes);
    assertDecorative(mark("invoice", notes), "invoice");
    assert.ok(notes.textContent?.includes("invoice awaiting payment"));
    assert.ok(notes.textContent?.includes("40 sats expire within 24 hours"));
  });

  it("marks an open invoice and a settled top-up", async () => {
    await act(async () => {
      app!.mount();
    });
    await flush();

    const tile = [...document.querySelectorAll(".tb-wallet-tile")].find((el) => el.textContent?.includes("500"));
    assert.ok(tile);
    await act(async () => {
      (tile as HTMLElement).click();
    });
    const create = document.querySelector(".tb-wallet-create") as HTMLButtonElement;
    await act(async () => {
      create.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    await flush();

    const invoice = document.querySelector(".tb-wallet-invoice");
    assert.ok(invoice);
    assertDecorative(mark("invoice", invoice), "invoice");
    assert.ok(invoice.textContent?.includes("Invoice for 500 sats"));

    ledger.paid = true;
    const check = [...document.querySelectorAll("button")].find((b) => b.textContent === "Check now");
    assert.ok(check);
    await act(async () => {
      check.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    await flush();

    const paid = document.querySelector(".tb-wallet-ok");
    assert.ok(paid);
    assertDecorative(mark("paid", paid), "paid");
    assert.match(paid.textContent ?? "", /Paid\. 500 sats added/);
  });

  it("marks statement purchases and usage with the same vocabulary", async () => {
    await act(async () => {
      app!.mount();
    });
    await flush();

    const load = [...document.querySelectorAll("button")].find((b) => b.textContent === en["wallet.loadStatement"]);
    assert.ok(load);
    await act(async () => {
      load.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    await flush();

    const statement = document.querySelector(".tb-wallet-statement");
    assert.ok(statement);
    const headings = [...statement.querySelectorAll(".tb-wallet-subtitle")];
    assert.equal(headings.length, 2);
    assertDecorative(mark("deposited", headings[0]!), "deposited");
    assertDecorative(mark("consumed", headings[1]!), "consumed");

    const lines = [...statement.querySelectorAll(".tb-wallet-line")];
    assert.equal(lines.length, 3);
    assertDecorative(mark("deposited", lines[0]!), "deposited");
    assert.ok(lines[0]!.textContent?.includes("5,000 sats"));
    assertDecorative(mark("expired", lines[1]!), "expired");
    assert.ok(lines[1]!.textContent?.includes("1,000 sats"));
    assertDecorative(mark("consumed", lines[2]!), "consumed");
    assert.ok(lines[2]!.textContent?.includes("900 sats"));
  });
});
