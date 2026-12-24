/**
 * The (i) beside a field label: a type=button that opens its helper sentence
 * on hover, focus or tap, and puts it away on Escape, a second tap, or a
 * press elsewhere. It never submits the form it sits in.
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
import { drawer, text, type Drawer } from "../../test-support/drawReact.ts";
import { en } from "../i18n/en.ts";
import type { InfoTipProps } from "./InfoTip.tsx";

const TIP = "Time in seconds to allow you to notice and respond. This is not the invoice expiration duration.";

interface AppModule {
  mount: () => void;
  unmount: () => void;
  submissions: () => number;
}

let d: Drawer<InfoTipProps>;
let dir = "";
let app: AppModule | undefined;
let window: Window | undefined;

async function flush(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await Promise.resolve();
  });
}

function infoButton(): HTMLButtonElement {
  const el = document.querySelector("button.tb-info-tip-btn");
  assert.ok(el, "missing (i) button");
  return el as HTMLButtonElement;
}

function tooltip(): HTMLElement | null {
  return document.querySelector("[role='tooltip']");
}

before(async () => {
  d = await drawer<InfoTipProps>("./InfoTip.tsx");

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
  set("PointerEvent", window.PointerEvent);
  set("MouseEvent", window.MouseEvent);
  set("KeyboardEvent", window.KeyboardEvent);
  set("FocusEvent", window.FocusEvent);

  const out = await build({
    stdin: {
      contents: `export { mount, unmount, submissions } from "./infoTipApp.tsx";`,
      resolveDir: new URL("../../test-support/", import.meta.url).pathname,
      loader: "tsx",
    },
    bundle: true,
    format: "esm",
    platform: "browser",
    jsx: "automatic",
    write: false,
    logLevel: "silent",
  });
  dir = mkdtempSync(join(tmpdir(), "info-tip-"));
  const file = join(dir, "app.js");
  writeFileSync(file, out.outputFiles[0].text);
  app = (await import(pathToFileURL(file).href)) as AppModule;
});

after(() => {
  d.dispose();
  app?.unmount();
  if (dir) rmSync(dir, { recursive: true, force: true });
  window?.close();
});

beforeEach(async () => {
  await act(async () => {
    app?.unmount();
  });
  document.body.innerHTML = `<div id="root"></div>`;
});

describe("InfoTip markup", () => {
  it("draws a type=button (i) with the default accessible name", () => {
    const html = d.draw({ text: TIP });
    assert.match(html, /<button[^>]*type="button"/);
    assert.match(html, new RegExp(`aria-label="${en["infoTip.label"]}"`));
    assert.match(html, /aria-expanded="false"/);
    assert.equal(html.includes('role="tooltip"'), false);
    assert.equal(text(html).includes(TIP), false);
  });

  it("takes tip, children, and a custom label", () => {
    assert.match(d.draw({ tip: TIP, label: "More info about Wait (s)" }), /aria-label="More info about Wait \(s\)"/);
    assert.match(d.draw({ children: TIP }), /type="button"/);
  });

  it("renders nothing when there is no tip", () => {
    assert.equal(d.draw({}), "");
  });
});

describe("InfoTip interaction", () => {
  it("opens on click and links the tooltip with aria-describedby", async () => {
    await act(async () => {
      app!.mount();
    });
    await flush();
    const button = infoButton();
    assert.equal(button.getAttribute("type"), "button");
    assert.equal(button.getAttribute("aria-expanded"), "false");
    assert.equal(tooltip(), null);

    await act(async () => {
      button.click();
    });
    await flush();
    const tip = tooltip();
    assert.ok(tip);
    assert.equal(tip.getAttribute("role"), "tooltip");
    assert.equal(tip.textContent, TIP);
    assert.equal(button.getAttribute("aria-expanded"), "true");
    assert.equal(button.getAttribute("aria-describedby"), tip.id);
    assert.ok(tip.id);
    const drawn = tip.getAttribute("style") ?? "";
    assert.match(drawn, /position:\s*fixed/);
    assert.match(drawn, /max-content/);
    assert.match(drawn, /max-width:\s*min\(18rem,\s*calc\(100vw - 1\.5rem\)\)/);
  });

  it("opens on hover and on keyboard focus", async () => {
    await act(async () => {
      app!.mount();
    });
    await flush();
    const root = document.querySelector(".tb-info-tip") as HTMLElement;
    const button = infoButton();

    await act(async () => {
      root.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
      root.dispatchEvent(new MouseEvent("mouseenter", { bubbles: false }));
    });
    await flush();
    assert.ok(tooltip());
    assert.equal(tooltip()?.textContent, TIP);

    await act(async () => {
      root.dispatchEvent(new MouseEvent("mouseout", { bubbles: true }));
      root.dispatchEvent(new MouseEvent("mouseleave", { bubbles: false }));
    });
    await flush();
    assert.equal(tooltip(), null);

    await act(async () => {
      button.focus();
    });
    await flush();
    assert.ok(tooltip());
    assert.equal(button.getAttribute("aria-describedby"), tooltip()?.id);
  });

  it("closes on Escape and on a press outside", async () => {
    await act(async () => {
      app!.mount();
    });
    await flush();
    const button = infoButton();
    await act(async () => {
      button.click();
    });
    await flush();
    assert.ok(tooltip());

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    await flush();
    assert.equal(tooltip(), null);
    assert.equal(button.getAttribute("aria-expanded"), "false");

    await act(async () => {
      button.click();
    });
    await flush();
    assert.ok(tooltip());

    await act(async () => {
      document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    });
    await flush();
    assert.equal(tooltip(), null);
  });

  it("opens on a tap (pointerup) so a tablet can read it", async () => {
    await act(async () => {
      app!.mount();
    });
    await flush();
    const button = infoButton();
    await act(async () => {
      button.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      button.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    });
    await flush();
    assert.ok(tooltip());
    assert.equal(tooltip()?.textContent, TIP);
  });

  it("stays open on mouseleave after a tap pins it", async () => {
    await act(async () => {
      app!.mount();
    });
    await flush();
    const root = document.querySelector(".tb-info-tip") as HTMLElement;
    const button = infoButton();
    await act(async () => {
      button.click();
    });
    await flush();
    assert.ok(tooltip());
    await act(async () => {
      root.dispatchEvent(new MouseEvent("mouseout", { bubbles: true }));
      root.dispatchEvent(new MouseEvent("mouseleave", { bubbles: false }));
    });
    await flush();
    assert.ok(tooltip());
  });

  it("closes on a second click", async () => {
    await act(async () => {
      app!.mount();
    });
    await flush();
    const button = infoButton();
    await act(async () => {
      button.click();
    });
    await flush();
    assert.ok(tooltip());
    await act(async () => {
      button.click();
    });
    await flush();
    assert.equal(tooltip(), null);
  });

  it("does not submit the enclosing form, and leaves the labelled field unfocused", async () => {
    await act(async () => {
      app!.mount();
    });
    await flush();
    const button = infoButton();
    const field = document.querySelector("input") as HTMLInputElement;
    field.blur();
    await act(async () => {
      button.click();
    });
    await flush();
    assert.equal(app!.submissions(), 0);
    assert.notEqual(document.activeElement, field);
    assert.ok(tooltip());
  });
});
