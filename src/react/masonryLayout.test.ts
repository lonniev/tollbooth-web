import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  masonryColumnCount,
  masonryMetrics,
  packShortestColumns,
  sameMasonryPack,
} from "./masonryLayout.ts";

const { minColPx, gapPx } = masonryMetrics(16);

const cols = (width: number, items: number) => masonryColumnCount(width, items, minColPx, gapPx);

describe("masonry column count matches the old auto-fit grid", () => {
  it("is one column at phone widths", () => {
    assert.equal(cols(375, 5), 1);
    assert.equal(cols(430, 5), 1);
  });

  it("stays one column on iPad portrait until two 26rem tracks fit", () => {
    // Two 416px tracks plus a 12px gap need 844px. 768px is still one column,
    // the same as `repeat(auto-fit, minmax(min(100%, 26rem), 1fr))`.
    assert.equal(cols(768, 5), 1);
    assert.equal(cols(844, 5), 2);
  });

  it("is two columns at iPad landscape widths", () => {
    assert.equal(cols(1024, 5), 2);
    assert.equal(cols(1180, 5), 2);
  });

  it("is three columns on a wide desktop", () => {
    assert.equal(cols(1300, 5), 3);
    assert.equal(cols(1440, 5), 3);
    assert.equal(cols(1600, 5), 3);
  });

  it("caps by the number of cards, the way auto-fit collapses empty tracks", () => {
    assert.equal(cols(1440, 1), 1);
    assert.equal(cols(1440, 2), 2);
    assert.equal(cols(1024, 2), 2);
    assert.equal(cols(1024, 1), 1);
  });

  it("reads 26rem and 0.75rem from the root font size", () => {
    const large = masonryMetrics(24);
    assert.equal(large.minColPx, 26 * 24);
    assert.equal(large.gapPx, 0.75 * 24);
    assert.equal(masonryColumnCount(1024, 5, large.minColPx, large.gapPx), 1);
  });
});

describe("greedy shortest-column placement", () => {
  it("puts the third card under the short card, closing the tall neighbour's gap", () => {
    const pack = packShortestColumns([80, 330, 80], 2, 844, 12);
    assert.equal(pack.placements[0].column, 0);
    assert.equal(pack.placements[1].column, 1);
    assert.equal(pack.placements[2].column, 0, "Language rises under the short Patron card");
    assert.equal(pack.placements[2].top, 80 + 12);
    assert.equal(pack.height, 330);
    const gridRowGap = 330 + 12 - (80 + 12);
    assert.ok(gridRowGap > 200, "the old grid left a ~250px void under the short card");
    assert.equal(pack.placements[2].top - (pack.placements[0].top + pack.placements[0].height), 12);
  });

  it("breaks ties left to right, so the first row still reads in order", () => {
    const pack = packShortestColumns([100, 100, 100, 100], 2, 844, 12);
    assert.deepEqual(
      pack.placements.map((p) => p.column),
      [0, 1, 0, 1],
    );
    assert.equal(pack.placements[2].top, 112);
    assert.equal(pack.placements[3].top, 112);
  });

  it("fills three columns, then the next shortest", () => {
    const pack = packShortestColumns([50, 120, 80, 40], 3, 1300, 12);
    assert.deepEqual(
      pack.placements.map((p) => p.column),
      [0, 1, 2, 0],
    );
    assert.equal(pack.placements[3].top, 50 + 12);
    assert.equal(pack.height, 120);
  });

  it("stacks in one column with the gap between cards", () => {
    const pack = packShortestColumns([80, 330, 80], 1, 375, 12);
    assert.equal(pack.columns, 1);
    assert.deepEqual(
      pack.placements.map((p) => ({ column: p.column, top: p.top, left: p.left, width: p.width })),
      [
        { column: 0, top: 0, left: 0, width: 375 },
        { column: 0, top: 92, left: 0, width: 375 },
        { column: 0, top: 434, left: 0, width: 375 },
      ],
    );
    assert.equal(pack.height, 514);
  });

  it("handles empty and single-card packs", () => {
    const empty = packShortestColumns([], 2, 844, 12);
    assert.equal(empty.height, 0);
    assert.deepEqual(empty.placements, []);

    const one = packShortestColumns([90], 1, 400, 12);
    assert.equal(one.placements.length, 1);
    assert.equal(one.placements[0].top, 0);
    assert.equal(one.height, 90);
  });

  it("treats two packs with the same boxes as unchanged", () => {
    const a = packShortestColumns([80, 330, 80], 2, 844, 12);
    const b = packShortestColumns([80, 330, 80], 2, 844, 12);
    const c = packShortestColumns([80, 330, 200], 2, 844, 12);
    assert.equal(sameMasonryPack(a, b), true);
    assert.equal(sameMasonryPack(a, c), false);
    assert.equal(sameMasonryPack(a, null), false);
  });
});
