/**
 * Cards packed into the shortest column, so a short card does not leave a
 * blank the height of its tall neighbour.
 *
 * One column stays in normal document flow. Two or more columns keep every
 * card in one flat child list and place it with `top` / `left` / `width`, so
 * a card that changes column is never unmounted: an open disclosure, a
 * focused field, and a dropdown stay as they were. Overflow stays visible
 * so those dropdowns are not clipped. CSS columns are not used: they split
 * cards and clip popovers on iPad Safari.
 *
 * Until the container and the cards have been measured, the cards stack in
 * one column. That first paint matches on the server and in the browser.
 */

import {
  Children,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { oncePerFrame } from "./panelPlacement.ts";
import {
  MASONRY_GAP_REM,
  MASONRY_MIN_COL_REM,
  masonryColumnCount,
  masonryMetrics,
  packShortestColumns,
  sameMasonryPack,
  type MasonryPack,
} from "./masonryLayout.ts";

const useIsoLayoutEffect = typeof document === "undefined" ? useEffect : useLayoutEffect;

export interface MasonryColumnsProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** Track floor, in rem. Default 26, matching the old auto-fit grid. */
  minColRem?: number;
  /** Gap between cards, in rem. Default 0.75 (`gap-3`). */
  gapRem?: number;
}

function rootFontPx(): number {
  if (typeof document === "undefined") return 16;
  const n = parseFloat(getComputedStyle(document.documentElement).fontSize);
  return n > 0 ? n : 16;
}

export default function MasonryColumns({
  children,
  className,
  style,
  minColRem = MASONRY_MIN_COL_REM,
  gapRem = MASONRY_GAP_REM,
}: MasonryColumnsProps) {
  const items = Children.toArray(children);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);
  const packRef = useRef<MasonryPack | null>(null);
  const [pack, setPack] = useState<MasonryPack | null>(null);
  const [raised, setRaised] = useState<number | null>(null);

  const packed = pack !== null && pack.columns >= 2;

  useIsoLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const measure = () => {
      const { minColPx, gapPx } =
        minColRem === MASONRY_MIN_COL_REM && gapRem === MASONRY_GAP_REM
          ? masonryMetrics(rootFontPx())
          : { minColPx: minColRem * rootFontPx(), gapPx: gapRem * rootFontPx() };
      const width = host.clientWidth;
      const columns = masonryColumnCount(width, items.length, minColPx, gapPx);

      if (columns >= 2) {
        const colW = (width - gapPx * (columns - 1)) / columns;
        for (let i = 0; i < items.length; i++) {
          const el = itemRefs.current[i];
          if (el) el.style.width = `${colW}px`;
        }
      } else {
        for (let i = 0; i < items.length; i++) {
          const el = itemRefs.current[i];
          if (el) el.style.width = "";
        }
      }

      const heights = items.map((_, i) => itemRefs.current[i]?.offsetHeight ?? 0);
      const next = packShortestColumns(heights, columns, width, gapPx);
      if (!sameMasonryPack(packRef.current, next)) {
        packRef.current = next;
        setPack(next);
      }
    };

    const frame = oncePerFrame(measure);
    measure();

    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => frame.schedule());
    ro?.observe(host);
    for (let i = 0; i < items.length; i++) {
      const el = itemRefs.current[i];
      if (el) ro?.observe(el);
    }

    const onRoot = () => frame.schedule();
    window.addEventListener("resize", onRoot);

    return () => {
      frame.cancel();
      ro?.disconnect();
      window.removeEventListener("resize", onRoot);
    };
  }, [items.length, minColRem, gapRem]);

  itemRefs.current.length = items.length;

  const hostStyle: CSSProperties = packed
    ? {
        position: "relative",
        overflow: "visible",
        height: pack.height,
        ...style,
      }
    : {
        display: "flex",
        flexDirection: "column",
        gap: `${gapRem}rem`,
        overflow: "visible",
        ...style,
      };

  return (
    <div
      ref={hostRef}
      className={className}
      data-masonry={packed ? "pack" : "stack"}
      data-masonry-cols={packed ? pack.columns : 1}
      style={hostStyle}
    >
      {items.map((child, i) => {
        const place = packed ? pack.placements[i] : undefined;
        const itemStyle: CSSProperties = place
          ? {
              position: "absolute",
              top: place.top,
              left: place.left,
              width: place.width,
              overflow: "visible",
              zIndex: raised === i ? 4 : 1,
            }
          : {
              overflow: "visible",
              minWidth: 0,
              zIndex: raised === i ? 4 : undefined,
              position: raised === i ? "relative" : undefined,
            };
        return (
          <div
            key={childKey(child, i)}
            ref={(el) => {
              itemRefs.current[i] = el;
            }}
            data-masonry-item=""
            style={itemStyle}
            onFocusCapture={() => setRaised(i)}
            onBlurCapture={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                setRaised((cur) => (cur === i ? null : cur));
              }
            }}
          >
            {child}
          </div>
        );
      })}
    </div>
  );
}

function childKey(child: ReactNode, index: number): string | number {
  if (child !== null && typeof child === "object" && "key" in child && child.key != null) {
    return child.key;
  }
  return index;
}
