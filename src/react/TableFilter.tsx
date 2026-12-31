/**
 * A filter bar for a table: any of a search box, extra search boxes, a date
 * range (plain From/To, or named presets that reveal a custom range) and a
 * panel of questions, with one Clear chip shown only while something is on.
 *
 * Merged from the fleet's two shapes — the search + date range (cypher,
 * excalibur, roastify, after TaxSort) and the mark that opens a panel of
 * toggles and numbers (goodearth). A site passes the groups it wants.
 *
 * Controlled and presentational: the parent owns the applied values and runs
 * the query (server-side, or `filterRows` in the browser), so paging reflects
 * the filtered set. The search is applied on Enter or its chip, never on each
 * keystroke. Mechanics only: every visual choice is the site's, through
 * `classNames`; the actions are chips. The panel is kept on screen: while open,
 * it is slid sideways (`reclampPanel`) so no part of it hangs past either edge
 * of a phone, however its mark grows or the window changes.
 */

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { filterActive } from "../table.ts";
import { oncePerFrame, reclampPanel } from "./panelPlacement.ts";
import { cx } from "./cx.ts";
import { useT } from "./useT.ts";

export interface DateFieldOption {
  value: string;
  label: string;
}

/** One question the panel asks: a toggle, or a number with a unit beside it. */
export type FilterQuestion<F> =
  | { kind: "toggle"; key: keyof F; label: string }
  | { kind: "number"; key: keyof F; label: string; unit: string };

export interface TableFilterClassNames {
  root?: string;
  /** The search box and its chip. */
  search?: string;
  input?: string;
  /** Every action: search, the panel's mark, Clear. */
  chip?: string;
  /** Added to the panel's mark while a question is answered. */
  chipActive?: string;
  /** The date-field select, the two dates and the dash between. */
  dates?: string;
  select?: string;
  date?: string;
  separator?: string;
  /** The Clear chip, when a site wants a class of its own beside `chip`. */
  clear?: string;
  /** The box holding the mark and its panel (positioned: the panel hangs from it). */
  questions?: string;
  /** What is on, beside the mark. */
  summary?: string;
  panel?: string;
  /** One question's row. */
  question?: string;
  checkbox?: string;
  number?: string;
  unit?: string;
}

export interface TableFilterSearch {
  /** The applied text. */
  value: string;
  onSearch: (text: string) => void;
  placeholder?: string;
  /** Tooltip on the box, e.g. that it takes a regular expression. */
  title?: string;
  /** Accessible name of the box. Default the shared "Search" word. */
  label?: string;
}

export interface DatePresetOption {
  value: string;
  label: string;
}

export interface TableFilterDates {
  from: string;
  to: string;
  onFrom: (v: string) => void;
  onTo: (v: string) => void;
  /** Which date the range reads, when a row has more than one. */
  field?: string;
  fields?: DateFieldOption[];
  onField?: (v: string) => void;
  /**
   * Named windows (any time, last 30 days, …). When given with `onPreset`,
   * a select is drawn; From/To appear only for `customPreset`.
   */
  preset?: string;
  presets?: DatePresetOption[];
  onPreset?: (v: string) => void;
  /** The preset that reveals From/To. Default `"custom"`. */
  customPreset?: string;
  /** The idle preset, used only so Clear knows a window is on. Default `"any"`. */
  idlePreset?: string;
}

export interface TableFilterQuestions<F> {
  value: F;
  onChange: (f: F) => void;
  questions: readonly FilterQuestion<F>[];
  /** What is on, in as few words as fit beside the mark; "" when nothing is. */
  summary: string;
  /** The mark's icon. Default a sliders glyph. */
  icon?: ReactNode;
}

export interface TableFilterProps<F extends object> {
  search?: TableFilterSearch;
  /** Extra search boxes, same apply-on-Enter behaviour as `search`. */
  searches?: readonly TableFilterSearch[];
  dates?: TableFilterDates;
  questions?: TableFilterQuestions<F>;
  /** Turn everything off. */
  onClear: () => void;
  /**
   * Where the Clear chip goes: beside the other controls (default), or inside
   * the questions panel. "panel" needs a `questions` group; without one it is
   * beside.
   */
  clearPlacement?: "beside" | "panel";
  /**
   * `"end"` pushes Clear to the trailing edge of a flex root (`margin-inline-start:
   * auto`). Default `"start"`, beside the other controls.
   */
  clearAlign?: "start" | "end";
  searchIcon?: ReactNode;
  clearLabel?: ReactNode;
  classNames?: TableFilterClassNames;
}

/** The panel keeps this many px from each edge of the viewport. */
const EDGE = 8;

export default function TableFilter<F extends object>({
  search,
  searches,
  dates,
  questions,
  onClear,
  clearPlacement = "beside",
  clearAlign = "start",
  searchIcon = <Search size="1em" aria-hidden />,
  clearLabel: clearLabelProp,
  classNames: c = {},
}: TableFilterProps<F>) {
  const t = useT();
  const clearLabel =
    clearLabelProp === undefined ? (
      <>
        <X size="1em" aria-hidden /> {t("table.clear")}
      </>
    ) : (
      clearLabelProp
    );
  const extra = searches?.map((s) => s.value) ?? [];
  const active = filterActive(
    {
      search: search?.value,
      searches: extra,
      dateFrom: dates?.from,
      dateTo: dates?.to,
      preset: dates?.preset,
      presetIdle: dates?.idlePreset,
    },
    questions?.summary ?? "",
  );

  const clear = active ? (
    <button
      type="button"
      onClick={onClear}
      className={cx(c.chip, c.clear)}
      style={clearAlign === "end" ? { marginInlineStart: "auto" } : undefined}
    >
      {clearLabel}
    </button>
  ) : null;
  const inPanel = clearPlacement === "panel" && !!questions;

  return (
    <div className={c.root}>
      {search && <SearchBox search={search} icon={searchIcon} c={c} />}
      {searches?.map((box, i) => (
        <SearchBox key={box.label ?? box.placeholder ?? i} search={box} icon={searchIcon} c={c} />
      ))}
      {dates && <DateRange dates={dates} c={c} />}
      {questions && <QuestionPanel q={questions} clear={inPanel ? clear : null} c={c} />}
      {!inPanel && clear}
    </div>
  );
}

function SearchBox({ search, icon, c }: { search: TableFilterSearch; icon: ReactNode; c: TableFilterClassNames }) {
  // Edited freely, applied on Enter or the chip; follows the applied value
  // when it changes elsewhere (Clear).
  const t = useT();
  const [input, setInput] = useState(search.value);
  useEffect(() => setInput(search.value), [search.value]);
  const name = search.label ?? t("table.search");
  return (
    <div className={c.search}>
      <input
        type="search"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") search.onSearch(input);
        }}
        placeholder={search.placeholder ?? t("table.searchPlaceholder")}
        title={search.title}
        aria-label={name}
        className={c.input}
      />
      <button type="button" onClick={() => search.onSearch(input)} title={name} aria-label={name} className={c.chip}>
        {icon}
      </button>
    </div>
  );
}

function DateRange({ dates, c }: { dates: TableFilterDates; c: TableFilterClassNames }) {
  const t = useT();
  const custom = dates.customPreset ?? "custom";
  const showRange = !dates.presets?.length || !dates.onPreset || dates.preset === custom;
  return (
    <div className={c.dates}>
      {dates.fields && dates.fields.length > 0 && dates.onField && (
        <select
          value={dates.field}
          onChange={(e) => dates.onField!(e.target.value)}
          title={t("table.dateFieldTitle")}
          aria-label={t("table.dateField")}
          className={c.select}
        >
          {dates.fields.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
      {dates.presets && dates.presets.length > 0 && dates.onPreset && (
        <select
          value={dates.preset ?? dates.idlePreset ?? "any"}
          onChange={(e) => dates.onPreset!(e.target.value)}
          title={t("table.datePresetTitle")}
          aria-label={t("table.datePreset")}
          className={c.select}
        >
          {dates.presets.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
      {showRange && (
        <>
          <input
            type="date"
            value={dates.from}
            max={dates.to || undefined}
            onChange={(e) => dates.onFrom(e.target.value)}
            title={t("table.fromTitle")}
            aria-label={t("table.fromDate")}
            className={c.date}
          />
          <span className={c.separator} aria-hidden>
            –
          </span>
          <input
            type="date"
            value={dates.to}
            min={dates.from || undefined}
            onChange={(e) => dates.onTo(e.target.value)}
            title={t("table.toTitle")}
            aria-label={t("table.toDate")}
            className={c.date}
          />
        </>
      )}
    </div>
  );
}

function QuestionPanel<F extends object>({
  q,
  clear,
  c,
}: {
  q: TableFilterQuestions<F>;
  /** The Clear chip, when it lives in the panel. */
  clear: ReactNode;
  c: TableFilterClassNames;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLButtonElement>(null);

  // Kept on screen, and kept there while open: the mark widens as questions
  // are answered, the Clear chip joins the panel, the window turns or scrolls —
  // each moves the panel, so each re-places it (at most once a frame). Slid by
  // the `translate` property (a site's own `transform` is left alone); only a
  // panel wider than the viewport gets a max-width.
  useLayoutEffect(() => {
    const el = panel.current;
    if (!open || !el) return;
    let dx = 0;
    const place = () => {
      const room = document.documentElement.clientWidth;
      el.style.maxWidth = "";
      if (el.getBoundingClientRect().width > room - 2 * EDGE) el.style.maxWidth = `${room - 2 * EDGE}px`;
      const r = el.getBoundingClientRect();
      const next = reclampPanel(dx, r.left, r.width, room, EDGE);
      if (next !== dx) {
        dx = next;
        el.style.translate = dx ? `${dx}px 0` : "";
      }
    };
    place();
    const frame = oncePerFrame(place);
    const sized = new ResizeObserver(frame.schedule);
    sized.observe(el);
    for (const around of [mark.current, box.current]) if (around) sized.observe(around);
    window.addEventListener("resize", frame.schedule);
    window.addEventListener("orientationchange", frame.schedule);
    window.addEventListener("scroll", frame.schedule, { capture: true, passive: true });
    return () => {
      frame.cancel();
      sized.disconnect();
      window.removeEventListener("resize", frame.schedule);
      window.removeEventListener("orientationchange", frame.schedule);
      window.removeEventListener("scroll", frame.schedule, { capture: true });
    };
  }, [open]);

  // Dismissed by a tap outside or Escape.
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const on = q.summary !== "";
  const markLabel = on ? t("table.filtered", { summary: q.summary }) : t("table.filter");
  const set = (key: keyof F, v: unknown) => q.onChange({ ...q.value, [key]: v } as F);

  return (
    <div className={c.questions} ref={box}>
      <button
        ref={mark}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title={markLabel}
        aria-label={markLabel}
        className={cx(c.chip, on && c.chipActive)}
      >
        {q.icon ?? <SlidersHorizontal size="1em" aria-hidden />}
        {on && <span className={c.summary}>{q.summary}</span>}
      </button>
      {open && (
        <div className={c.panel} ref={panel} role="group" aria-label={t("table.filter")}>
          {q.questions.map((question) => {
            const id = `tf-${String(question.key)}`;
            return question.kind === "toggle" ? (
              <label key={id} className={c.question}>
                <input
                  type="checkbox"
                  checked={!!q.value[question.key]}
                  onChange={(e) => set(question.key, e.target.checked)}
                  className={c.checkbox}
                />{" "}
                {question.label}
              </label>
            ) : (
              <div key={id} className={c.question}>
                <label htmlFor={id}>{question.label}</label>{" "}
                <input
                  id={id}
                  inputMode="numeric"
                  value={String(q.value[question.key] ?? "")}
                  onChange={(e) => set(question.key, e.target.value)}
                  className={c.number}
                />{" "}
                <span className={c.unit}>{question.unit}</span>
              </div>
            );
          })}
          {clear}
        </div>
      )}
    </div>
  );
}
