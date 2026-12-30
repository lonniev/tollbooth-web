/**
 * A gallery of visual cards: a wrapping grid, or a horizontal carousel with
 * Prev / Next, snap scrolling and arrow-key movement.
 *
 * Mechanics only. The site names each card, supplies the picture (or a
 * monogram when there is none), and owns the look through `classNames`.
 * Default layout lives in `theme.css` under `.tb-gallery*` so a page at
 * 390 px, 768 px or 1024 px does not grow a horizontal scrollbar: the
 * carousel scrolls inside its own track.
 */

import {
  useCallback,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cx } from "./cx.ts";
import { useT } from "./useT.ts";

export type GalleryLayout = "carousel" | "grid";

export interface GalleryItem {
  id: string;
  /** Picture URL. Omit, or let it fail, to show the monogram or placeholder. */
  src?: string;
  alt?: string;
  caption?: ReactNode;
  badge?: ReactNode;
  meta?: ReactNode;
  /** Short mark drawn when there is no picture. Derived from a string caption when omitted. */
  monogram?: string;
  /** CSS `object-position` for this card. Falls back to the gallery's. */
  objectPosition?: string;
}

export interface CardGalleryClassNames {
  root?: string;
  header?: string;
  title?: string;
  controls?: string;
  chip?: string;
  track?: string;
  card?: string;
  cardSelected?: string;
  media?: string;
  image?: string;
  placeholder?: string;
  monogram?: string;
  body?: string;
  badge?: string;
  caption?: string;
  meta?: string;
}

export interface CardGalleryProps {
  items: readonly GalleryItem[];
  /** Default `"carousel"`. `"grid"` wraps cards; no Prev / Next. */
  layout?: GalleryLayout;
  selectedId?: string;
  onSelect?: (item: GalleryItem) => void;
  /** CSS `aspect-ratio` of the picture. Default `"4 / 3"`. */
  aspectRatio?: string;
  /** CSS `object-position`. Default `"center"`; portraits often want `"center top"`. */
  objectPosition?: string;
  /** Prev / Next. Default true on a carousel, false on a grid. */
  showControls?: boolean;
  /** Accessible name of the gallery. */
  label?: string;
  prevLabel?: ReactNode;
  nextLabel?: ReactNode;
  /** Drawn in the picture frame when there is no usable image. */
  renderPlaceholder?: (item: GalleryItem) => ReactNode;
  classNames?: CardGalleryClassNames;
}

const ROOT_STYLE: CSSProperties = { maxWidth: "100%", minWidth: 0 };
const TRACK_CAROUSEL: CSSProperties = {
  display: "flex",
  gap: "0.875rem",
  overflowX: "auto",
  overflowY: "hidden",
  scrollSnapType: "x mandatory",
  minWidth: 0,
  maxWidth: "100%",
  WebkitOverflowScrolling: "touch",
};
const TRACK_GRID: CSSProperties = {
  display: "grid",
  gap: "0.875rem",
  gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 16rem), 1fr))",
  minWidth: 0,
  maxWidth: "100%",
};

export function monogramFrom(text: string): string {
  const parts = text.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "·";
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function captionText(item: GalleryItem): string {
  if (item.monogram) return item.monogram;
  if (typeof item.caption === "string") return item.caption;
  return item.alt ?? "";
}

export default function CardGallery({
  items,
  layout = "carousel",
  selectedId,
  onSelect,
  aspectRatio = "4 / 3",
  objectPosition = "center",
  showControls,
  label,
  prevLabel,
  nextLabel,
  renderPlaceholder,
  classNames: c = {},
}: CardGalleryProps) {
  const t = useT();
  const track = useRef<HTMLDivElement>(null);
  const carousel = layout === "carousel";
  const controls = showControls ?? carousel;
  const name = label ?? t("gallery.label");

  const scrollByCard = useCallback((direction: -1 | 1) => {
    const node = track.current;
    if (!node) return;
    const card = node.querySelector<HTMLElement>("[data-gallery-card]");
    const width = card?.getBoundingClientRect().width ?? 280;
    const gap = 14;
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    node.scrollBy({ left: direction * (width + gap), behavior: reduce ? "auto" : "smooth" });
  }, []);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!carousel) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      scrollByCard(1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      scrollByCard(-1);
    } else if (e.key === "Home") {
      e.preventDefault();
      track.current?.scrollTo({ left: 0, behavior: "smooth" });
    } else if (e.key === "End") {
      e.preventDefault();
      const node = track.current;
      if (node) node.scrollTo({ left: node.scrollWidth, behavior: "smooth" });
    }
  };

  return (
    <section
      className={cx("tb-gallery", carousel ? "tb-gallery-carousel" : "tb-gallery-grid", c.root)}
      aria-label={name}
      style={ROOT_STYLE}
    >
      {(controls || c.header) && (
        <div className={cx("tb-gallery-header", c.header)}>
          {controls && (
            <div className={cx("tb-gallery-controls", c.controls)}>
              <button type="button" className={cx("tb-gallery-chip", c.chip)} onClick={() => scrollByCard(-1)}>
                {prevLabel ?? t("gallery.prev")}
              </button>
              <button type="button" className={cx("tb-gallery-chip", c.chip)} onClick={() => scrollByCard(1)}>
                {nextLabel ?? t("gallery.next")}
              </button>
            </div>
          )}
        </div>
      )}
      <div
        ref={track}
        className={cx("tb-gallery-track", c.track)}
        style={carousel ? TRACK_CAROUSEL : TRACK_GRID}
        tabIndex={carousel ? 0 : undefined}
        onKeyDown={onKeyDown}
        role={carousel ? "group" : undefined}
        aria-label={carousel ? name : undefined}
      >
        {items.map((item) => (
          <GalleryCard
            key={item.id}
            item={item}
            selected={selectedId === item.id}
            onSelect={onSelect}
            aspectRatio={aspectRatio}
            objectPosition={item.objectPosition ?? objectPosition}
            renderPlaceholder={renderPlaceholder}
            carousel={carousel}
            c={c}
          />
        ))}
      </div>
    </section>
  );
}

function GalleryCard({
  item,
  selected,
  onSelect,
  aspectRatio,
  objectPosition,
  renderPlaceholder,
  carousel,
  c,
}: {
  item: GalleryItem;
  selected: boolean;
  onSelect?: (item: GalleryItem) => void;
  aspectRatio: string;
  objectPosition: string;
  renderPlaceholder?: (item: GalleryItem) => ReactNode;
  carousel: boolean;
  c: CardGalleryClassNames;
}) {
  const [failed, setFailed] = useState(false);
  const showImage = !!item.src && !failed;
  const mark = item.monogram || monogramFrom(captionText(item));
  const mediaStyle: CSSProperties = { aspectRatio, width: "100%" };
  const imageStyle: CSSProperties = {
    width: "100%",
    height: "100%",
    objectFit: "cover",
    objectPosition,
    display: "block",
  };
  const cardStyle: CSSProperties = carousel
    ? { flex: "0 0 min(18.5rem, 86%)", minWidth: 0, scrollSnapAlign: "start", maxWidth: "100%" }
    : { minWidth: 0, maxWidth: "100%" };

  const body = (
    <>
      <div className={cx("tb-gallery-media", c.media)} style={mediaStyle}>
        {showImage ? (
          <img
            className={cx("tb-gallery-image", c.image)}
            src={item.src}
            alt={item.alt ?? ""}
            loading="lazy"
            decoding="async"
            style={imageStyle}
            onError={() => setFailed(true)}
          />
        ) : (
          <div className={cx("tb-gallery-placeholder", c.placeholder)} aria-hidden>
            {renderPlaceholder ? renderPlaceholder(item) : <span className={cx("tb-gallery-monogram", c.monogram)}>{mark}</span>}
          </div>
        )}
      </div>
      <div className={cx("tb-gallery-body", c.body)}>
        {item.badge != null && <div className={cx("tb-gallery-badge", c.badge)}>{item.badge}</div>}
        {item.caption != null && <div className={cx("tb-gallery-caption", c.caption)}>{item.caption}</div>}
        {item.meta != null && <div className={cx("tb-gallery-meta", c.meta)}>{item.meta}</div>}
      </div>
    </>
  );

  const className = cx("tb-gallery-card", selected && "tb-gallery-card-on", c.card, selected && c.cardSelected);
  const shared = {
    className,
    style: cardStyle,
    "data-gallery-card": "",
    "data-gallery-id": item.id,
  };

  if (onSelect) {
    return (
      <button type="button" {...shared} aria-pressed={selected} aria-label={typeof item.caption === "string" ? item.caption : item.alt} onClick={() => onSelect(item)}>
        {body}
      </button>
    );
  }
  return (
    <article {...shared} aria-label={typeof item.caption === "string" ? item.caption : item.alt}>
      {body}
    </article>
  );
}

/** Horizontal snap carousel of the same cards. */
export function GalleryCarousel(props: Omit<CardGalleryProps, "layout">) {
  return <CardGallery {...props} layout="carousel" />;
}
