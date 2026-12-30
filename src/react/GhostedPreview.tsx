/**
 * A gated preview: a live banner (a Buy credits prompt, a retry) above a
 * muted, non-interactive sketch of the page underneath.
 *
 * The sketch never carries live names, values or sample records — only
 * optional preview pictures and skeleton bars. The preview is `aria-hidden`
 * and ignores the pointer, so assistive tech and taps stay on the banner.
 *
 * Two modes: a gallery of muted cards, or a table skeleton whose column and
 * row counts the site sets. Layout defaults live in `theme.css` (`.tb-ghost*`).
 */

import type { CSSProperties, ReactNode } from "react";
import { TableShell } from "./PagedTable.tsx";
import { cx } from "./cx.ts";

export type GhostedPreviewMode = "gallery" | "table";

export interface GhostPreviewImage {
  src: string;
  objectPosition?: string;
}

export interface GhostedPreviewClassNames {
  root?: string;
  banner?: string;
  preview?: string;
  gallery?: string;
  card?: string;
  media?: string;
  image?: string;
  body?: string;
  bar?: string;
  barShort?: string;
  chip?: string;
  toolbar?: string;
  search?: string;
  tableRoot?: string;
  table?: string;
}

export interface GhostedPreviewProps {
  /** Live content above the sketch: a notice, a Buy credits action. */
  banner?: ReactNode;
  mode: GhostedPreviewMode;
  /** Preview pictures for gallery mode. Strings, or `{ src, objectPosition }`. */
  images?: readonly (string | GhostPreviewImage)[];
  /** Default `object-position` for gallery pictures. Default `"center"`. */
  objectPosition?: string;
  /** Gallery cards when `images` is empty. Default 6. */
  cards?: number;
  /** Table columns. Default 5. */
  columns?: number;
  /** Table body rows. Default 6. */
  rows?: number;
  /** CSS `aspect-ratio` of gallery pictures. Default `"4 / 3"`. */
  aspectRatio?: string;
  classNames?: GhostedPreviewClassNames;
}

const ROOT: CSSProperties = { maxWidth: "100%", minWidth: 0 };
const PREVIEW: CSSProperties = {
  pointerEvents: "none",
  userSelect: "none",
  maxWidth: "100%",
  minWidth: 0,
};

function asImage(entry: string | GhostPreviewImage): GhostPreviewImage {
  return typeof entry === "string" ? { src: entry } : entry;
}

export default function GhostedPreview({
  banner,
  mode,
  images,
  objectPosition = "center",
  cards = 6,
  columns = 5,
  rows = 6,
  aspectRatio = "4 / 3",
  classNames: c = {},
}: GhostedPreviewProps) {
  return (
    <div className={cx("tb-ghost", c.root)} style={ROOT}>
      {banner != null && <div className={cx("tb-ghost-banner", c.banner)}>{banner}</div>}
      <div className={cx("tb-ghost-preview", mode === "gallery" && images?.length ? "tb-ghost-photos" : undefined, c.preview)} aria-hidden="true" style={PREVIEW}>
        {mode === "gallery" ? (
          <GhostGallery
            images={images}
            objectPosition={objectPosition}
            cards={cards}
            aspectRatio={aspectRatio}
            c={c}
          />
        ) : (
          <GhostTable columns={columns} rows={rows} c={c} />
        )}
      </div>
    </div>
  );
}

function GhostGallery({
  images,
  objectPosition,
  cards,
  aspectRatio,
  c,
}: {
  images?: readonly (string | GhostPreviewImage)[];
  objectPosition: string;
  cards: number;
  aspectRatio: string;
  c: GhostedPreviewClassNames;
}) {
  const pics = (images ?? []).map(asImage);
  const count = pics.length || Math.max(0, cards);
  return (
    <div
      className={cx("tb-ghost-gallery", c.gallery)}
      style={{
        display: "flex",
        gap: "0.875rem",
        overflowX: "auto",
        minWidth: 0,
        maxWidth: "100%",
      }}
    >
      {Array.from({ length: count }, (_, i) => {
        const pic = pics[i];
        return (
          <article
            key={pic?.src ?? i}
            className={cx("tb-ghost-card", c.card)}
            style={{ flex: "0 0 min(18.5rem, 86%)", minWidth: 0, maxWidth: "100%" }}
          >
            <div className={cx("tb-ghost-media", c.media)} style={{ aspectRatio, width: "100%" }}>
              {pic ? (
                <img
                  className={cx("tb-ghost-image", c.image)}
                  src={pic.src}
                  alt=""
                  aria-hidden="true"
                  loading="lazy"
                  decoding="async"
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    objectPosition: pic.objectPosition ?? objectPosition,
                    display: "block",
                  }}
                />
              ) : (
                <span className={cx("tb-ghost-bar", c.bar)} />
              )}
            </div>
            <div className={cx("tb-ghost-body", c.body)}>
              <span className={cx("tb-ghost-bar", "tb-ghost-bar-short", c.bar, c.barShort)} />
              <span className={cx("tb-ghost-bar", c.bar)} />
              <div className="tb-ghost-stats">
                <span className={cx("tb-ghost-bar", "tb-ghost-bar-short", c.bar, c.barShort)} />
                <span className={cx("tb-ghost-bar", "tb-ghost-bar-short", c.bar, c.barShort)} />
                <span className={cx("tb-ghost-chip", c.chip)} />
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}

function GhostTable({ columns, rows, c }: { columns: number; rows: number; c: GhostedPreviewClassNames }) {
  const cols = Math.max(1, columns);
  const body = Math.max(0, rows);
  return (
    <>
      <div className={cx("tb-ghost-toolbar", c.toolbar)}>
        <span className={cx("tb-ghost-search", c.search)} />
        <span className={cx("tb-ghost-chip", c.chip)} />
        <span className={cx("tb-ghost-chip", c.chip)} />
        <span className={cx("tb-ghost-chip", c.chip)} />
      </div>
      <TableShell classNames={{ root: cx("tb-ghost-table-root", c.tableRoot), table: cx("tb-ghost-table", c.table) }}>
        <thead>
          <tr>
            {Array.from({ length: cols }, (_, i) => (
              <th key={i}>
                <span className={cx("tb-ghost-bar", i > 0 && "tb-ghost-bar-short", c.bar, i > 0 ? c.barShort : undefined)} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: body }, (_, r) => (
            <tr key={r}>
              {Array.from({ length: cols }, (_, i) => (
                <td key={i}>
                  {i === cols - 1 ? (
                    <span className={cx("tb-ghost-chip", c.chip)} />
                  ) : (
                    <span className={cx("tb-ghost-bar", i > 0 && "tb-ghost-bar-short", c.bar, i > 0 ? c.barShort : undefined)} />
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </TableShell>
    </>
  );
}
