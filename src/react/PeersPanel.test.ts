/**
 * The sponsorship ask as a person first sees it: one npub field that takes a
 * NIP-05 address too, and the two asks, held until an npub is picked.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { drawer, text, type Drawer } from "../../test-support/drawReact.ts";
import { en } from "../i18n/en.ts";
import type { PeersPanelProps } from "./PeersPanel.tsx";

const NPUB = "npub1sg6plzptd64u62a878hep2kev88swjh3tw00gjsfl8f237lmu63q0uf63m";

let d: Drawer<PeersPanelProps>;
before(async () => {
  d = await drawer<PeersPanelProps>("./PeersPanel.tsx");
});
after(() => d.dispose());

describe("asking for a sponsor", () => {
  it("takes an npub or a NIP-05 address in the shared npub field", () => {
    const html = d.draw({ npub: NPUB });
    assert.ok(text(html).includes(en["peers.askByNpub"]));
    assert.match(html, /<span class="tb-npub-field"><span class="tb-npub-entry"><input class="tb-wallet-input"/);
    assert.match(html, new RegExp(`aria-label="${en["peers.theirNpub"]}"`));
    assert.match(html, new RegExp(`placeholder="${en["npub.placeholder"]}"`));
  });

  it("holds both asks until an npub is picked", () => {
    const html = d.draw({ npub: NPUB });
    for (const k of ["peers.askThem", "peers.offerThem"] as const) {
      assert.match(html, new RegExp(`<button[^>]*disabled=""[^>]*>${en[k]}</button>`));
    }
  });
});
