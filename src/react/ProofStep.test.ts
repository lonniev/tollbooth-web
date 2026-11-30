/**
 * The awaiting step as a person sees it: the code to match, the 🔐 button to
 * the Courier page only when a courier_url arrived, Verify, and the two small
 * controls — and none of the old paragraphs.
 *
 * Drawn for real: esbuild bundles `ProofStep.tsx` with React and the package's
 * i18n, and `react-dom/server` renders it.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { en } from "../i18n/en.ts";
import type { ProofStepProps } from "./ProofStep.tsx";

const COURIER = "https://courier.tollbooth-dpyc.com/#v=1&example";
const base: ProofStepProps = {
  nonce: "keen-arrow-66",
  courierUrl: "",
  operatorHash: "28d9f652a67c",
  busy: false,
  onVerify: () => {},
  onResend: () => {},
  onReset: () => {},
};

let dir = "";
let draw: (props: ProofStepProps) => string;

before(async () => {
  const here = fileURLToPath(new URL(".", import.meta.url));
  const out = await build({
    stdin: {
      contents: `import { createElement } from "react";
        import { renderToStaticMarkup } from "react-dom/server";
        import ProofStep from "./ProofStep.tsx";
        export const draw = (props) => renderToStaticMarkup(createElement(ProofStep, props));`,
      resolveDir: here,
      loader: "tsx",
    },
    bundle: true, format: "cjs", platform: "node", jsx: "automatic", write: false, logLevel: "silent",
  });
  dir = mkdtempSync(join(tmpdir(), "proof-step-"));
  const file = join(dir, "draw.cjs");
  writeFileSync(file, out.outputFiles[0].text);
  ({ draw } = (await import(pathToFileURL(file).href)).default);
});

after(() => rmSync(dir, { recursive: true, force: true }));

const text = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'");

describe("the awaiting step", () => {
  it("offers 🔐 Answer in browser as a button to the Courier page when a courier_url arrived", () => {
    const html = draw({ ...base, courierUrl: COURIER, courierLinkClass: "site-courier" });
    const link = html.match(/<a [^>]*>.*?<\/a>/)?.[0] ?? "";
    assert.ok(link, "no link drawn");
    assert.match(link, new RegExp(`href="${COURIER.replace(/[.?*+^$()|[\]\\/]/g, "\\$&").replace(/&/g, "&amp;")}"`));
    assert.match(link, /target="_blank"/);
    assert.match(link, /rel="noopener noreferrer"/);
    assert.match(link, /site-courier/);
    assert.match(link, /bg-\[var\(--tb-accent\)\]/, "the passkey button is the filled, primary one");
    assert.equal(text(link), `\u{1F510} ${en["signin.courier.open"]}`);
    assert.equal(en["signin.courier.open"], "Answer in browser");
  });

  it("hides the passkey button without a courier_url, and Verify becomes the primary", () => {
    const html = draw(base);
    assert.doesNotMatch(html, /<a /);
    assert.ok(!text(html).includes(en["signin.courier.open"]));
    const verify = html.match(/<button[^>]*data-tour="tb\.gate\.verify"[^>]*>/)?.[0] ?? "";
    assert.match(verify, /bg-\[var\(--tb-accent\)\]/);
  });

  it("shows the code big, with a terse hint, and the fingerprint as a chip", () => {
    const html = draw(base);
    assert.match(html, /font-mono text-2xl[^"]*"[^>]*>keen-arrow-66</);
    assert.ok(text(html).includes(en["signin.code.label"]));
    assert.ok(text(html).includes("\u{1F512} 28d9f652a67c"));
    assert.match(html, new RegExp(`title="${en["signin.sent.fingerprint"]}"`));
  });

  it("draws no fingerprint chip when the operator's hash is unknown", () => {
    assert.ok(!text(draw({ ...base, operatorHash: undefined })).includes("\u{1F512}"));
  });

  it("keeps Verify, Resend and a different npub", () => {
    const words = text(draw({ ...base, courierUrl: COURIER }));
    for (const key of ["signin.verify", "signin.resend", "signin.differentNpub"] as const) {
      assert.ok(words.includes(en[key].replace(/&/g, "&amp;")), `${key} missing`);
    }
    assert.ok(text(draw({ ...base, busy: true })).includes(en["signin.checking"]));
  });

  it("says none of the old explanations", () => {
    const words = text(draw({ ...base, courierUrl: COURIER }));
    for (const gone of ["You can also answer", "Approve it only if", "Open in browser", "Message sent", "Reply with any text"]) {
      assert.ok(!words.includes(gone), `still says "${gone}"`);
    }
  });
});
