import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import {
  cachedQuery,
  clearQueryCache,
  invalidateQueries,
  invalidateTool,
  peekQuery,
  queryKey,
} from "./queryCache.ts";

afterEach(() => {
  clearQueryCache();
});

test("query keys ignore argument order and undefined fields", () => {
  assert.equal(queryKey("list_properties", { office_id: "of1", limit: 20 }), queryKey("list_properties", { limit: 20, office_id: "of1" }));
  assert.notEqual(queryKey("list_properties", { offset: 0 }), queryKey("list_properties", { offset: 20 }));
  assert.equal(queryKey("list_properties", { tags: undefined, office_id: "of1" }), queryKey("list_properties", { office_id: "of1" }));
});

test("a second read within the stale window does not load again", async () => {
  let loads = 0;
  const load = async () => {
    loads += 1;
    return { total: 2, offset: 0 };
  };
  const first = await cachedQuery("list_properties", { office_id: "of1", limit: 20, offset: 0 }, load, { staleMs: 60_000 });
  const second = await cachedQuery("list_properties", { limit: 20, offset: 0, office_id: "of1" }, load, { staleMs: 60_000 });
  assert.deepEqual(first, second);
  assert.equal(loads, 1);
  assert.deepEqual(peekQuery("list_properties", { office_id: "of1", limit: 20, offset: 0 }), first);
});

test("concurrent callers share one in-flight load", async () => {
  let loads = 0;
  let release: (value: { ok: true }) => void = () => undefined;
  const load = () => {
    loads += 1;
    return new Promise<{ ok: true }>((resolve) => {
      release = resolve;
    });
  };
  const a = cachedQuery("property_weather", { property_id: "prp-1" }, load);
  const b = cachedQuery("property_weather", { property_id: "prp-1" }, load);
  assert.equal(loads, 1);
  release({ ok: true });
  assert.deepEqual(await a, { ok: true });
  assert.deepEqual(await b, { ok: true });
});

test("a stale answer loads again, and pages stay distinct", async () => {
  let loads = 0;
  const load = async () => {
    loads += 1;
    return { page: loads };
  };
  await cachedQuery("list_assets", { offset: 0 }, load, { staleMs: 1 });
  await new Promise((resolve) => setTimeout(resolve, 5));
  const again = await cachedQuery("list_assets", { offset: 0 }, load, { staleMs: 1 });
  const next = await cachedQuery("list_assets", { offset: 20 }, load, { staleMs: 60_000 });
  assert.equal(again.page, 2);
  assert.equal(next.page, 3);
  assert.equal(loads, 3);
});

test("invalidateTool drops every page of that tool", async () => {
  await cachedQuery("list_sops", { offset: 0 }, async () => ({ offset: 0 }), { staleMs: 60_000 });
  await cachedQuery("list_sops", { offset: 20 }, async () => ({ offset: 20 }), { staleMs: 60_000 });
  await cachedQuery("list_budgets", { offset: 0 }, async () => ({ offset: 0 }), { staleMs: 60_000 });
  invalidateTool("list_sops");
  assert.equal(peekQuery("list_sops", { offset: 0 }), undefined);
  assert.equal(peekQuery("list_sops", { offset: 20 }), undefined);
  assert.deepEqual(peekQuery("list_budgets", { offset: 0 }), { offset: 0 });
});

test("a failed load is not cached", async () => {
  await assert.rejects(() => cachedQuery("property_site", { property_id: "prp-1" }, async () => {
    throw new Error("down");
  }));
  assert.equal(peekQuery("property_site", { property_id: "prp-1" }), undefined);
  const value = await cachedQuery("property_site", { property_id: "prp-1" }, async () => ({ ok: true }));
  assert.deepEqual(value, { ok: true });
});

test("invalidateQueries can match a prefix", async () => {
  await cachedQuery("list_properties", { office_id: "of1" }, async () => ({ total: 1 }), { staleMs: 60_000 });
  invalidateQueries("list_properties:");
  assert.equal(peekQuery("list_properties", { office_id: "of1" }), undefined);
});
