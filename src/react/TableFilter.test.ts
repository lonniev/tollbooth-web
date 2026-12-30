/**
 * TableFilter: the original search + From/To bar still draws, and the optional
 * presets, extra searches and trailing Clear stay off until a site asks.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { drawer, text, type Drawer } from "../../test-support/drawReact.ts";
import { en } from "../i18n/en.ts";
import type { TableFilterProps } from "./TableFilter.tsx";

type Props = TableFilterProps<Record<string, never>>;

let d: Drawer<Props>;
before(async () => {
  d = await drawer<Props>("./TableFilter.tsx");
});
after(() => d.dispose());

const dates = {
  from: "",
  to: "",
  onFrom: () => undefined,
  onTo: () => undefined,
};

describe("TableFilter, original shape", () => {
  it("draws a search box and From/To, and hides Clear while nothing is on", () => {
    const html = d.draw({
      search: { value: "", onSearch: () => undefined },
      dates,
      onClear: () => undefined,
    });
    assert.match(html, /type="search"/);
    assert.match(html, /aria-label="Search"/);
    assert.match(html, /aria-label="From date"/);
    assert.match(html, /aria-label="To date"/);
    assert.doesNotMatch(html, new RegExp(en["table.clear"]));
    assert.doesNotMatch(html, /aria-label="Date range"/);
  });

  it("shows Clear once a search is applied", () => {
    const html = d.draw({
      search: { value: "oak", onSearch: () => undefined },
      dates,
      onClear: () => undefined,
    });
    assert.match(text(html), /Clear/);
  });
});

describe("TableFilter, optional windows and extra searches", () => {
  const presets = [
    { value: "any", label: "Any time" },
    { value: "30", label: "Last 30 days" },
    { value: "custom", label: "Custom" },
  ];

  it("draws the preset select and hides From/To until Custom", () => {
    const named = d.draw({
      dates: { ...dates, preset: "30", presets, onPreset: () => undefined },
      onClear: () => undefined,
    });
    assert.match(named, /aria-label="Date range"/);
    assert.match(named, /Last 30 days/);
    assert.doesNotMatch(named, /aria-label="From date"/);
    assert.match(text(named), /Clear/);

    const custom = d.draw({
      dates: { ...dates, preset: "custom", presets, onPreset: () => undefined, from: "2026-01-01" },
      onClear: () => undefined,
    });
    assert.match(custom, /aria-label="From date"/);
    assert.match(custom, /aria-label="To date"/);
  });

  it("draws a second search with its own name", () => {
    const html = d.draw({
      search: { value: "", onSearch: () => undefined, label: "Name" },
      searches: [{ value: "", onSearch: () => undefined, label: "Content", placeholder: "Notes or tags" }],
      onClear: () => undefined,
    });
    assert.match(html, /aria-label="Name"/);
    assert.match(html, /aria-label="Content"/);
    assert.match(html, /placeholder="Notes or tags"/);
  });

  it("shows Clear when only the extra search is on", () => {
    const html = d.draw({
      searches: [{ value: "cedar", onSearch: () => undefined, label: "Content" }],
      onClear: () => undefined,
    });
    assert.match(text(html), /Clear/);
  });

  it("can push Clear to the trailing edge", () => {
    const html = d.draw({
      search: { value: "oak", onSearch: () => undefined },
      onClear: () => undefined,
      clearAlign: "end",
    });
    assert.match(html, /margin-inline-start:\s*auto/);
  });
});
