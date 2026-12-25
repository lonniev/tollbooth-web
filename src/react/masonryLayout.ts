/**
 * Shortest-column packing for a row of cards.
 *
 * CSS Grid locks every row to its tallest card, so a short card leaves a
 * blank under itself until the next row. Packing each card into the column
 * that is currently shortest lets the next card rise into that gap.
 *
 * Column count follows `repeat(auto-fit, minmax(min(100%, 26rem), 1fr))`
 * with a `0.75rem` gap: as many tracks as fit, then capped by the number of
 * cards so one or two cards still stretch across the row the way auto-fit
 * collapses empty tracks.
 */

export const MASONRY_MIN_COL_REM = 26;
export const MASONRY_GAP_REM = 0.75;

export interface MasonryMetrics {
  minColPx: number;
  gapPx: number;
}

export interface MasonryPlacement {
  index: number;
  column: number;
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface MasonryPack {
  columns: number;
  height: number;
  columnHeights: number[];
  placements: MasonryPlacement[];
}

/** Pixel sizes of the 26rem track and the 0.75rem gap at this root font size. */
export function masonryMetrics(rootFontPx = 16): MasonryMetrics {
  const root = rootFontPx > 0 ? rootFontPx : 16;
  return {
    minColPx: MASONRY_MIN_COL_REM * root,
    gapPx: MASONRY_GAP_REM * root,
  };
}

/**
 * How many columns the old auto-fit grid would draw at this container width,
 * capped by `itemCount` so empty tracks collapse.
 */
export function masonryColumnCount(
  containerWidth: number,
  itemCount: number,
  minColPx: number,
  gapPx: number,
): number {
  if (itemCount <= 1 || !(containerWidth > 0) || !(minColPx > 0)) return 1;
  const minTrack = Math.min(containerWidth, minColPx);
  const fit = Math.max(1, Math.floor((containerWidth + gapPx) / (minTrack + gapPx)));
  return Math.min(fit, itemCount);
}

/**
 * Place each card, in order, into the currently shortest column. Equal
 * heights take the leftmost column, so the first row still reads left to
 * right and a later short card rises under the short card above it.
 */
export function packShortestColumns(
  heights: readonly number[],
  columns: number,
  containerWidth: number,
  gapPx: number,
): MasonryPack {
  const cols = Math.max(1, Math.floor(columns) || 1);
  const gap = gapPx > 0 ? gapPx : 0;
  const width =
    cols === 1 ? Math.max(0, containerWidth) : Math.max(0, (containerWidth - gap * (cols - 1)) / cols);
  const columnHeights = Array.from({ length: cols }, () => 0);
  const placements: MasonryPlacement[] = [];

  heights.forEach((raw, index) => {
    const height = raw > 0 ? raw : 0;
    let column = 0;
    for (let c = 1; c < cols; c++) {
      if (columnHeights[c] < columnHeights[column]) column = c;
    }
    const top = columnHeights[column] === 0 ? 0 : columnHeights[column] + gap;
    placements.push({
      index,
      column,
      top,
      left: column * (width + gap),
      width,
      height,
    });
    columnHeights[column] = top + height;
  });

  return {
    columns: cols,
    height: heights.length === 0 ? 0 : Math.max(0, ...columnHeights),
    columnHeights,
    placements,
  };
}

/** True when two packs would draw the same columns, size, and card boxes. */
export function sameMasonryPack(a: MasonryPack | null, b: MasonryPack | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  if (a.columns !== b.columns || a.height !== b.height || a.placements.length !== b.placements.length) {
    return false;
  }
  for (let i = 0; i < a.columnHeights.length; i++) {
    if (a.columnHeights[i] !== b.columnHeights[i]) return false;
  }
  for (let i = 0; i < a.placements.length; i++) {
    const p = a.placements[i];
    const q = b.placements[i];
    if (
      p.column !== q.column ||
      p.top !== q.top ||
      p.left !== q.left ||
      p.width !== q.width ||
      p.height !== q.height
    ) {
      return false;
    }
  }
  return true;
}
