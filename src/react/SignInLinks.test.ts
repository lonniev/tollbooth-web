/**
 * The tools under the sign-in card: a list of two links, drawn without the
 * browser's default bullets or underlines so a site that skips Tailwind's
 * reset still shows cards, not a bulleted list of underlined copy.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { drawer, text, type Drawer } from "../../test-support/drawReact.ts";
import { en } from "../i18n/en.ts";
import type { SignInLinksProps } from "./SignInLinks.tsx";

let d: Drawer<SignInLinksProps>;
const draw = (props: SignInLinksProps = {}) => d.draw(props);
before(async () => {
  d = await drawer<SignInLinksProps>("./SignInLinks.tsx");
});
after(() => d.dispose());

describe("the sign-in tools", () => {
  it("lists 0xchat and Pricing Studio under New to Nostr?", () => {
    const html = draw();
    assert.ok(text(html).includes(en["signin.links.lead"]));
    assert.ok(text(html).includes("0xchat"));
    assert.ok(text(html).includes("Pricing Studio"));
  });

  it("draws the list without bullets and the cards without underlines", () => {
    const html = draw({
      classNames: {
        list: "grid grid-cols-2 gap-2",
        link: "flex items-center gap-2",
      },
    });
    const list = html.match(/<ul[^>]*>/)?.[0] ?? "";
    assert.match(list, /list-none/);
    const links = [...html.matchAll(/<a [^>]*>/g)].map((m) => m[0]);
    assert.equal(links.length, 2);
    for (const link of links) assert.match(link, /no-underline/);
  });
});
