/**
 * Sessions & grants on first paint: the panel stays off the page until the
 * operator answers, so an older server never flashes an error. The loaded
 * board is covered by grants.test.ts; this file holds the chrome a person
 * can act on once the list is there.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, describe, it } from "node:test";
import { drawer, type Drawer } from "../../test-support/drawReact.ts";
import { en } from "../i18n/en.ts";
import type { GrantsPanelProps } from "./GrantsPanel.tsx";

const NPUB = "npub1sg6plzptd64u62a878hep2kev88swjh3tw00gjsfl8f237lmu63q0uf63m";
const src = readFileSync(new URL("./GrantsPanel.tsx", import.meta.url), "utf8");

let d: Drawer<GrantsPanelProps>;
before(async () => {
  d = await drawer<GrantsPanelProps>("./GrantsPanel.tsx");
});
after(() => d.dispose());

describe("Sessions & grants", () => {
  it("draws nothing until the operator's grant list is known", () => {
    assert.equal(d.draw({ npub: NPUB }), "");
  });

  it("offers multi-select revoke, this-session sign-out, and revoke-all", () => {
    for (const key of [
      "grants.title",
      "grants.thisSession",
      "grants.revokeSelected",
      "grants.signOutThis",
      "grants.revokeAllSessions",
      "grants.revokeAllPeers",
      "grants.selectSession",
      "grants.selectPeer",
      "grants.stepUp",
      "grants.cancel",
      "signin.courier.open",
    ] as const) {
      assert.ok(src.includes(`"${key}"`) || src.includes(`t("${key}"`), key);
      if (key !== "signin.courier.open") assert.ok(en[key], key);
    }
    assert.match(src, /type="checkbox"/);
    assert.match(src, /pollHolderStepUp/);
    assert.match(src, /shouldForceLogout/);
    assert.match(src, /stopPoll/);
  });
});
