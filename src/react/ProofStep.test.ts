/**
 * The awaiting step as a person sees it: the code to match, the 🔐 button to
 * the Courier page only when a courier_url arrived, Verify, and the two small
 * controls — and none of the old paragraphs.
 *
 * Drawn for real: esbuild bundles `ProofStep.tsx` with React and the package's
 * i18n, and `react-dom/server` renders it.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { drawer, text, type Drawer } from "../../test-support/drawReact.ts";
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

let d: Drawer<ProofStepProps>;
const draw = (props: ProofStepProps) => d.draw(props);
before(async () => {
  d = await drawer<ProofStepProps>("./ProofStep.tsx");
});
after(() => d.dispose());

describe("the awaiting step", () => {
  it("offers 🔐 Use Browser as a button to the Courier page when a courier_url arrived", () => {
    const html = draw({ ...base, courierUrl: COURIER, courierLinkClass: "site-courier" });
    const link = html.match(/<a [^>]*>.*?<\/a>/)?.[0] ?? "";
    assert.ok(link, "no link drawn");
    assert.match(link, new RegExp(`href="${COURIER.replace(/[.?*+^$()|[\]\\/]/g, "\\$&").replace(/&/g, "&amp;")}"`));
    assert.match(link, /target="_blank"/);
    assert.match(link, /rel="noopener noreferrer"/);
    assert.match(link, /site-courier/);
    assert.match(link, /bg-\[var\(--tb-accent\)\]/, "the passkey button is the filled, primary one");
    assert.match(link, /inline-flex/);
    assert.match(link, /items-center/);
    assert.match(link, /justify-center/);
    assert.match(link, /no-underline/);
    assert.match(link, /whitespace-nowrap/);
    assert.equal(text(link), `\u{1F510} ${en["signin.courier.open"]}`);
    assert.equal(en["signin.courier.open"], "Use Browser");
    assert.equal(en["signin.verify"], "Done. Verify");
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
      assert.ok(words.includes(en[key]), `${key} missing`);
    }
    assert.ok(text(draw({ ...base, busy: true })).includes(en["signin.checking"]));
  });

  it("centres both proof actions and keeps them on one line", () => {
    const html = draw({ ...base, courierUrl: COURIER });
    const verify = html.match(/<button[^>]*data-tour="tb\.gate\.verify"[^>]*>/)?.[0] ?? "";
    assert.match(verify, /inline-flex/);
    assert.match(verify, /items-center/);
    assert.match(verify, /justify-center/);
    assert.match(verify, /whitespace-nowrap/);
    assert.match(html, /@container/);
    assert.match(html, /@min-\[32rem\]:grid-cols-2/);
    assert.doesNotMatch(html, /sm:grid-cols-2/);
  });

  it("says none of the old explanations", () => {
    const words = text(draw({ ...base, courierUrl: COURIER }));
    for (const gone of ["You can also answer", "Approve it only if", "Open in browser", "Answer in browser", "I've replied", "Message sent", "Reply with any text"]) {
      assert.ok(!words.includes(gone), `still says "${gone}"`);
    }
  });
});
