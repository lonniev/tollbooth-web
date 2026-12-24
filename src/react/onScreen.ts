/** Keeping a panel that opens beside something inside the screen. */

/** How close to the screen's edge an open panel may come, in px. */
const EDGE = 8;

/** How close an InfoTip bubble may come to the screen's edge, in px. */
export const TIP_EDGE = 12;

/** Gap between the (i) and its bubble, in px. */
export const TIP_GAP = 5;

/**
 * How far to slide a panel spanning `left`..`right` so it sits inside a screen
 * `width` wide. Wider than the screen, its left edge wins: the start of the
 * text stays readable.
 */
export function inside(left: number, right: number, width: number): number {
  if (left < EDGE) return EDGE - left;
  if (right > width - EDGE) return Math.max(EDGE - left, width - EDGE - right);
  return 0;
}

/**
 * Where to put a tip of `size` under `trigger`, in viewport pixels.
 * The bubble stays `TIP_EDGE` inside both sides. It opens below unless that
 * would run off the bottom and there is room above.
 */
export function placeTip(
  trigger: { left: number; top: number; bottom: number },
  size: { width: number; height: number },
  screen: { width: number; height: number },
  margin = TIP_EDGE,
  gap = TIP_GAP,
): { left: number; top: number } {
  const maxLeft = screen.width - margin - size.width;
  const left = Math.min(Math.max(trigger.left, margin), Math.max(margin, maxLeft));
  const below = trigger.bottom + gap;
  if (below + size.height <= screen.height - margin) return { left, top: below };
  const above = trigger.top - gap - size.height;
  if (above >= margin) return { left, top: above };
  return { left, top: below };
}
