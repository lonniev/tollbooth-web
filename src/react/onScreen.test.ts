import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inside, placeTip } from "./onScreen.ts";

describe("a panel stays on screen", () => {
  it("is left where it opens when it fits", () => {
    assert.equal(inside(100, 420, 1024), 0);
  });
  it("slides right when it would run off the left", () => {
    assert.equal(inside(-150, 170, 1024), 158);
  });
  it("slides left when it would run off the right", () => {
    assert.equal(inside(900, 1220, 1024), -204);
  });
  it("wider than the screen, its left edge stays on screen", () => {
    assert.equal(inside(10, 1100, 1024), -2);
    assert.equal(inside(-10, 1100, 1024), 18);
  });
});

describe("an InfoTip bubble stays on screen", () => {
  const tip = { width: 288, height: 53 };
  const screen = { width: 820, height: 1180 };

  it("opens under the (i) when that fits", () => {
    assert.deepEqual(placeTip({ left: 190, top: 36, bottom: 54 }, tip, screen), { left: 190, top: 59 });
  });

  it("slides left when a wide bubble would run off the right", () => {
    const placed = placeTip({ left: 780, top: 36, bottom: 54 }, tip, screen);
    assert.equal(placed.left, 820 - 12 - 288);
    assert.equal(placed.left + tip.width, 820 - 12);
    assert.equal(placed.top, 59);
  });

  it("slides right when the (i) sits on the left edge", () => {
    assert.equal(placeTip({ left: 4, top: 36, bottom: 54 }, tip, screen).left, 12);
  });

  it("opens above when there is no room below", () => {
    const placed = placeTip({ left: 190, top: 1140, bottom: 1158 }, tip, screen);
    assert.equal(placed.top, 1140 - 5 - 53);
  });

  it("never uses a width that would shrink the bubble to the (i)", () => {
    const placed = placeTip({ left: 190, top: 36, bottom: 54 }, tip, screen);
    assert.ok(placed.left + tip.width <= screen.width - 12);
    assert.ok(tip.width > 120);
  });
});
