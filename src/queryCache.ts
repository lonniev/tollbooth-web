/**
 * Client-side MCP query cache.
 *
 * Keys are tool name plus a stable encoding of the arguments, so two callers
 * asking the same question share one answer. Concurrent callers share the
 * in-flight promise. A cached answer stays fresh for `staleMs`; after that the
 * next read loads again. Mutations call `invalidateQueries` so the next read
 * is honest. Pagination belongs in the key (`limit` and `offset`): a page is
 * never treated as the whole list.
 */

export interface QueryCacheOptions {
  staleMs?: number;
  /** Skip a fresh cache hit and load again. In-flight work is still shared. */
  force?: boolean;
}

interface CacheEntry {
  value: unknown;
  storedAt: number;
  staleMs: number;
}

const DEFAULT_STALE_MS = 5 * 60 * 1000;

const values = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<unknown>>();
const listeners = new Set<() => void>();

function stable(value: unknown): string {
  if (value === undefined) return "undefined";
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, item]) => item !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${stable(item)}`).join(",")}}`;
}

/** Cache key for one tool call. Argument order does not matter. */
export function queryKey(tool: string, args: unknown = {}): string {
  return `${tool}:${stable(args ?? {})}`;
}

function notify(): void {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      /* a listener error must not stop the rest */
    }
  }
}

/** Subscribe to cache writes and invalidations. */
export function onQueryCache(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Read a still-fresh cached value, or undefined. */
export function peekQuery<T>(tool: string, args: unknown = {}, now = Date.now()): T | undefined {
  const key = queryKey(tool, args);
  if (!values.has(key)) return undefined;
  const hit = values.get(key)!;
  if (now - hit.storedAt > hit.staleMs) return undefined;
  return hit.value as T;
}

/**
 * Load through the cache. Concurrent callers with the same key share one
 * promise. A rejected load is not stored.
 */
export function cachedQuery<T>(
  tool: string,
  args: unknown,
  load: () => Promise<T>,
  options: QueryCacheOptions = {},
): Promise<T> {
  const key = queryKey(tool, args);
  const staleMs = options.staleMs ?? DEFAULT_STALE_MS;
  if (!options.force) {
    const hit = peekQuery<T>(tool, args);
    if (hit !== undefined) return Promise.resolve(hit);
    const pending = inflight.get(key);
    if (pending) return pending as Promise<T>;
  } else {
    const pending = inflight.get(key);
    if (pending) return pending as Promise<T>;
  }
  const pending = load()
    .then((value) => {
      values.set(key, { value, storedAt: Date.now(), staleMs });
      inflight.delete(key);
      notify();
      return value;
    })
    .catch((err: unknown) => {
      inflight.delete(key);
      throw err;
    });
  inflight.set(key, pending);
  return pending;
}

/**
 * Drop cached answers. A string matches keys that start with it (`list_properties:`).
 * A function decides per key. Omit the matcher to clear the cache.
 */
export function invalidateQueries(match?: string | ((key: string) => boolean)): void {
  const drop = (key: string) => {
    if (match == null) return true;
    if (typeof match === "string") return key === match || key.startsWith(match);
    return match(key);
  };
  for (const key of [...values.keys()]) {
    if (drop(key)) values.delete(key);
  }
  for (const key of [...inflight.keys()]) {
    if (drop(key)) inflight.delete(key);
  }
  notify();
}

/** Drop every cached answer for one tool, including every page. */
export function invalidateTool(tool: string): void {
  invalidateQueries(`${tool}:`);
}

/** Empty the cache. Tests use this between cases. */
export function clearQueryCache(): void {
  values.clear();
  inflight.clear();
  notify();
}

/** Suggested freshness windows for operator front ends. */
export const QUERY_STALE_MS = {
  list: 5 * 60 * 1000,
  weather: 3 * 60 * 1000,
  home: 3 * 60 * 1000,
  parcel: 30 * 60 * 1000,
  site: 30 * 60 * 1000,
} as const;
