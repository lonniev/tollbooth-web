/**
 * The first step as a person sees it: one field, the way in named by a chip
 * (🔒 secure for an npub or address, 🔑 convenient for an nsec), the main
 * button with its icon, a small "new key" control — and none of the old
 * sentences.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { drawer, text, type Drawer } from "../../test-support/drawReact.ts";
import { en } from "../i18n/en.ts";
import type { BeginStepProps } from "./BeginStep.tsx";

const NPUB = "npub1sg6plzptd64u62a878hep2kev88swjh3tw00gjsfl8f237lmu63q0uf63m";
const base: BeginStepProps = {
  value: "",
  onChange: () => {},
  onSubmit: () => {},
  onGenerate: () => {},
  isNsec: false,
  asksProof: false,
  busy: false,
  generated: false,
};

let d: Drawer<BeginStepProps>;
const draw = (props: Partial<BeginStepProps>) => d.draw({ ...base, ...props });
const send = (html: string) => html.match(/<button[^>]*data-tour="tb\.gate\.send"[^>]*>(.*?)<\/button>/)!;
before(async () => {
  d = await drawer<BeginStepProps>("./BeginStep.tsx");
});
after(() => d.dispose());

describe("the first step", () => {
  it("labels the field for a screen reader and lets the placeholder show what goes in", () => {
    const html = draw({});
    assert.match(html, new RegExp(`<label class="sr-only" for="tb-npub-field">${en["signin.field.label"]}</label>`));
    assert.match(html, /<input id="tb-npub-field"[^>]*type="text"/);
    assert.match(html, new RegExp(`placeholder="${en["signin.field.placeholder"]}"`));
  });

  it("with nothing typed: the button is disabled, no mode chip, and New key is there", () => {
    const html = draw({});
    assert.match(send(html)[0], /disabled=""/);
    assert.ok(!text(html).includes(en["signin.mode.secure"]));
    assert.ok(!text(html).includes(en["signin.nsecStays"]));
    assert.ok(text(html).includes(en["signin.generate"]));
  });

  it("an npub: 💬 Send message, its profile chip, and the 🔒 secure chip", () => {
    const html = draw({ value: NPUB, asksProof: true, npub: NPUB });
    const [button, inner] = send(html);
    assert.doesNotMatch(button, /disabled=""/);
    assert.equal(text(inner), `\u{1F4AC} ${en["signin.sendMessage"]}`);
    assert.match(html, /class="tb-npub-chip"/);
    assert.ok(text(html).includes(`\u{1F512}${en["signin.mode.secure"]}`));
    assert.ok(!text(html).includes(en["signin.nsecStays"]));
  });

  it("an address: Send message and the secure chip, but no profile chip", () => {
    const html = draw({ value: "taurus@tollbooth-dpyc.org", asksProof: true });
    assert.equal(text(send(html)[1]), `\u{1F4AC} ${en["signin.sendMessage"]}`);
    assert.doesNotMatch(html, /tb-npub-chip/);
    assert.ok(text(html).includes(en["signin.mode.secure"]));
  });

  it("an nsec: hidden as a password, 🔑 Sign in, and the 🔑 convenient chip", () => {
    const html = draw({ value: "nsec1abc", isNsec: true });
    assert.match(html, /<input id="tb-npub-field"[^>]*type="password"/);
    assert.equal(text(send(html)[1]), `\u{1F511} ${en["signin.signIn"]}`);
    assert.ok(text(html).includes(`\u{1F511}${en["signin.nsecStays"]}`));
    assert.ok(!text(html).includes("\u26A0"));
    assert.ok(!text(html).includes(en["signin.mode.secure"]));
  });

  it("a generated key keeps its save-this-nsec warning; busy shows Sending", () => {
    assert.ok(text(draw({ value: "nsec1abc", isNsec: true, generated: true })).includes("Save this nsec"));
    assert.equal(text(send(draw({ value: NPUB, asksProof: true, busy: true }))[1]), en["signin.sending"]);
  });

  it("says none of the old sentences", () => {
    const words = text(draw({ value: NPUB, asksProof: true, npub: NPUB }));
    for (const gone of ["We send a message to your npub", "Need a new identity?", "(secure), or nsec (convenient)"]) {
      assert.ok(!words.includes(gone), `still says "${gone}"`);
    }
  });
});
