/**
 * A small (i) beside a form field's label, and the helper sentence it holds.
 *
 * Hover, keyboard focus, or a tap opens the sentence. A second tap, Escape, a
 * press elsewhere, or leaving the (i) puts it away. A tap pins it open so a
 * tablet can read it after the finger lifts. The iPad can drop the click, so
 * the pin toggles when the finger lifts; a click that follows the lift is
 * ignored, and a keyboard's Enter or Space (a click with no lift) still
 * toggles it.
 *
 * The control is `type="button"`, so it never submits a parent form. Presses
 * stay on the (i), so a tap inside a `<label>` leaves the field unfocused.
 *
 * The panel sits under the (i), wraps, is never wider than the screen, and is
 * slid back inside the screen when it would run off an edge. When there is
 * no room below, it opens above.
 *
 * A default look uses the `--tb-*` tokens. A site restyles with `classNames`,
 * `className` and `style`.
 */

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { Info } from "lucide-react";
import { inside } from "./onScreen.ts";
import { cx } from "./cx.ts";
import { useT } from "./useT.ts";

export interface InfoTipClassNames {
  /** The box around the (i) and its panel. */
  root?: string;
  /** The (i) button. */
  button?: string;
  /** The panel that holds the tip. */
  panel?: string;
}

export interface InfoTipProps {
  /** The helper sentence shown in the popup. */
  text?: ReactNode;
  /** Alias for `text`. */
  tip?: ReactNode;
  /** Tip content when `text` and `tip` are omitted. */
  children?: ReactNode;
  /** Accessible name of the (i) button. Default "More info". */
  label?: string;
  className?: string;
  style?: CSSProperties;
  classNames?: InfoTipClassNames;
}

const ROOT: CSSProperties = {
  position: "relative",
  display: "inline-flex",
  verticalAlign: "middle",
  marginInlineStart: "0.25rem",
};

const BUTTON: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  width: "1.15rem",
  height: "1.15rem",
  padding: 0,
  borderRadius: "999px",
  borderWidth: 1,
  borderStyle: "solid",
  borderColor: "var(--tb-line, #d7dce3)",
  background: "transparent",
  color: "var(--tb-muted, #5b6573)",
  cursor: "pointer",
  lineHeight: 1,
  flex: "none",
};

const BUTTON_LIT: CSSProperties = {
  ...BUTTON,
  borderColor: "var(--tb-accent, #2f6fde)",
  color: "var(--tb-accent, #2f6fde)",
};

const PANEL: CSSProperties = {
  position: "absolute",
  zIndex: 30,
  left: 0,
  maxWidth: "min(18rem, calc(100vw - 2rem))",
  padding: "0.45rem 0.6rem",
  borderRadius: "0.5rem",
  border: "1px solid var(--tb-line, #d7dce3)",
  background: "var(--tb-surface, #ffffff)",
  color: "var(--tb-ink, #14181f)",
  boxShadow: "0 8px 24px rgb(0 0 0 / 0.12)",
  whiteSpace: "normal",
  overflowWrap: "break-word",
  textAlign: "left",
  textTransform: "none",
  fontWeight: "normal",
  letterSpacing: "normal",
  fontSize: "0.8125rem",
  lineHeight: 1.4,
};

const EDGE = 8;

export default function InfoTip({
  text,
  tip,
  children,
  label: labelProp,
  className,
  style,
  classNames = {},
}: InfoTipProps) {
  const t = useT();
  const said = text ?? tip ?? children;
  const label = labelProp ?? t("infoTip.label");
  const tipId = useId();
  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [slide, setSlide] = useState(0);
  const [above, setAbove] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const panel = useRef<HTMLSpanElement>(null);
  /** A lift already toggled it, so the click that may follow must not undo it. */
  const lifted = useRef(false);
  /** After a second tap, ignore hover until the pointer leaves. */
  const suppressHover = useRef(false);

  const open = said != null && (pinned || hovered || focused);

  useLayoutEffect(() => {
    if (!open || !panel.current) {
      setSlide(0);
      setAbove(false);
      return;
    }
    const r = panel.current.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    const height = document.documentElement.clientHeight;
    const nextSlide = inside(r.left, r.right, width);
    setSlide((s) => (s === nextSlide ? s : nextSlide));
    const root = box.current?.getBoundingClientRect();
    const nextAbove = !!(root && r.bottom > height - EDGE && root.top > r.height + EDGE);
    setAbove((v) => (v === nextAbove ? v : nextAbove));
  }, [open, said]);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) {
        setPinned(false);
        setHovered(false);
        setFocused(false);
      }
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setPinned(false);
      setHovered(false);
      setFocused(false);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  if (said == null) return null;

  function pinToggle() {
    if (pinned) {
      setPinned(false);
      setHovered(false);
      setFocused(false);
      suppressHover.current = true;
      return;
    }
    setPinned(true);
  }

  function onPointerDown(e: ReactPointerEvent<HTMLButtonElement>) {
    e.stopPropagation();
  }

  function onPointerUp(e: ReactPointerEvent<HTMLButtonElement>) {
    e.stopPropagation();
    lifted.current = true;
    pinToggle();
  }

  function onClick(e: MouseEvent<HTMLButtonElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (lifted.current) {
      lifted.current = false;
      return;
    }
    pinToggle();
  }

  function onMouseEnter() {
    if (suppressHover.current) return;
    setHovered(true);
  }

  function onMouseLeave() {
    suppressHover.current = false;
    setHovered(false);
  }

  function onPointerEnter(e: ReactPointerEvent<HTMLSpanElement>) {
    if (e.pointerType !== "mouse") return;
    onMouseEnter();
  }

  function onPointerLeave(e: ReactPointerEvent<HTMLSpanElement>) {
    if (e.pointerType !== "mouse") return;
    onMouseLeave();
  }

  function onFocus() {
    setFocused(true);
  }

  function onBlur(e: FocusEvent<HTMLButtonElement>) {
    if (box.current?.contains(e.relatedTarget as Node)) return;
    setFocused(false);
  }

  const lit = open;

  return (
    <span
      ref={box}
      className={cx("tb-info-tip", classNames.root, className)}
      style={{ ...ROOT, ...style }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
    >
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-describedby={open ? tipId : undefined}
        className={cx("tb-info-tip-btn", classNames.button)}
        style={lit ? BUTTON_LIT : BUTTON}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onClick={onClick}
        onFocus={onFocus}
        onBlur={onBlur}
      >
        <Info size={12} aria-hidden />
      </button>
      {open && (
        <span
          ref={panel}
          id={tipId}
          role="tooltip"
          className={cx("tb-info-tip-panel", classNames.panel)}
          style={{
            ...PANEL,
            ...(above ? { bottom: "100%", marginBottom: "0.3rem" } : { top: "100%", marginTop: "0.3rem" }),
            transform: slide ? `translateX(${slide}px)` : undefined,
          }}
        >
          {said}
        </span>
      )}
    </span>
  );
}
