// A small query cache, so a page shows what it showed last time at once and refreshes behind it
// (stale-while-revalidate). No dependency: a Map of snapshots and useSyncExternalStore.
//
// - A key is a string; by convention the API path it reads ("/projects", "/projects/abc/videos").
//   `invalidate("/projects")` matches that key and every key under it ("/projects/abc", "/projects?x").
// - Two components asking for the same key share one request and one result.
// - Only the latest request for a key writes it (see `seq`): a slow old answer never wins over a
//   newer request, a save (setQueryData) or an optimistic change.
// - Data stays between page visits; a mounted query refetches when the window regains focus
//   (at most every FOCUS_THROTTLE_MS) and after `invalidate`.
// - Everything is dropped on sign-out (the `vf:signed-out` event from lib/http.ts, and AuthProvider
//   when the signed-in person changes).
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { SIGNED_OUT_EVENT, errorMessage } from "./http";

export type QueryKey = string;

interface Snapshot {
  data: unknown;
  hasData: boolean;
  error: string | null;
  fetching: boolean;
  /** When the data was last fetched or set (ms). 0 = stale, refetch on next use. */
  updatedAt: number;
}

const EMPTY: Snapshot = { data: undefined, hasData: false, error: null, fetching: false, updatedAt: 0 };
const FOCUS_THROTTLE_MS = 30_000;
const MAX_ENTRIES = 300;
/**
 * Data younger than this is shown without a refetch on mount, so a link hovered (prefetched) and
 * then clicked loads once, not twice. Focus and invalidate still refresh.
 */
export const DEFAULT_STALE_MS = 5_000;

const store = new Map<QueryKey, Snapshot>();
const listeners = new Map<QueryKey, Set<() => void>>();
const inflight = new Map<QueryKey, Promise<unknown>>();
/** Mounted queries and their latest fetcher: what focus and invalidate refetch. */
const active = new Map<QueryKey, { count: number; fetcher: () => Promise<unknown> }>();
/**
 * Who may write a key. Every request takes a new number, and so does every local write
 * (setQueryData, an optimistic change, invalidate). A request writes its answer only while its number
 * is still the key's latest. One counter for all keys that is never reset, so a number is never handed
 * out twice (after clearQueryCache an old request finds no number and writes nothing).
 */
const seq = new Map<QueryKey, number>();
let tick = 0;
const bump = (key: QueryKey) => {
  const n = ++tick;
  seq.set(key, n);
  return n;
};

const read = (key: QueryKey) => store.get(key) ?? EMPTY;

function write(key: QueryKey, patch: Partial<Snapshot>) {
  const next = { ...read(key), ...patch };
  // Delete and set again: a Map keeps insertion order, so the first keys are the least recently
  // used and eviction drops those (LRU, not first-in-first-out).
  store.delete(key);
  store.set(key, next);
  if (store.size > MAX_ENTRIES) {
    for (const k of store.keys()) {
      if (!active.has(k) && k !== key) {
        store.delete(k);
        break;
      }
    }
  }
  listeners.get(key)?.forEach((l) => l());
}

/** Moves a key to the recent end without changing it (a page reading it again). */
function touch(key: QueryKey) {
  const snap = store.get(key);
  if (!snap) return;
  store.delete(key);
  store.set(key, snap);
}

function subscribe(key: QueryKey, listener: () => void) {
  let set = listeners.get(key);
  if (!set) listeners.set(key, (set = new Set()));
  set.add(listener);
  return () => {
    set.delete(listener);
    if (!set.size) listeners.delete(key);
  };
}

/** Matches a key and the keys under it: "/a" matches "/a", "/a/b", "/a?x", "/a:y". */
export const keyMatches = (key: QueryKey, prefix: QueryKey) => key === prefix || (key.startsWith(prefix) && "/?:#".includes(key.charAt(prefix.length)));

/** Fetches a key once, however many callers ask at the same time. Only the latest request writes. */
export function fetchQuery<T>(key: QueryKey, fetcher: () => Promise<T>): Promise<T> {
  const running = inflight.get(key);
  if (running) return running as Promise<T>;
  const mine = bump(key);
  write(key, { fetching: true });
  const promise = fetcher().then(
    (data) => {
      if (seq.get(key) === mine) write(key, { data, hasData: true, error: null, fetching: false, updatedAt: Date.now() });
      return data;
    },
    (error: unknown) => {
      if (seq.get(key) === mine) write(key, { error: errorMessage(error), fetching: false });
      throw error;
    },
  );
  const tracked = promise.finally(() => {
    if (inflight.get(key) === tracked) inflight.delete(key);
  });
  inflight.set(key, tracked);
  return tracked;
}

/** Loads a key in the background (for a link hovered before it is clicked). Errors are ignored. */
export function prefetchQuery<T>(key: QueryKey, fetcher: () => Promise<T>, staleTime = 10_000) {
  const snap = read(key);
  if (snap.hasData && Date.now() - snap.updatedAt < staleTime) return;
  fetchQuery(key, fetcher).catch(() => {});
}

/** The cached data of a key, if any. */
export const getQueryData = <T>(key: QueryKey): T | undefined => read(key).data as T | undefined;

/** Takes the key from whatever request is running: that request's answer is older than this write. */
function claim(key: QueryKey) {
  bump(key);
  inflight.delete(key);
}

/**
 * Replaces the cached data of a key: after a save that returns the new record, or optimistically.
 * A GET of this key that started earlier is dropped when it lands: it holds older data.
 */
export function setQueryData<T>(key: QueryKey, updater: T | ((old: T | undefined) => T)) {
  const old = read(key).data as T | undefined;
  const data = typeof updater === "function" ? (updater as (old: T | undefined) => T)(old) : updater;
  claim(key);
  write(key, { data, hasData: true, error: null, fetching: false, updatedAt: Date.now() });
}

/**
 * Applies `apply` at once, runs `action`, and takes the change back if it fails (the error is
 * rethrown, so useAction can toast it). For toggles, status changes, archive.
 *
 * `undo` takes back only this change from the data as it is by then (put one field back, re-insert
 * one removed item), so a change made in the meantime stays. Without `undo` the old data comes back
 * only if nothing else wrote the key since. Either way the key is then refetched when it is on
 * screen, so it ends as the server has it.
 */
export async function optimisticUpdate<T, R>(
  key: QueryKey,
  apply: (old: T | undefined) => T,
  action: () => Promise<R>,
  undo?: (current: T | undefined) => T,
): Promise<R> {
  const before = read(key);
  setQueryData(key, apply);
  const optimistic = read(key).data;
  try {
    return await action();
  } catch (error) {
    if (undo) setQueryData(key, undo);
    else if (read(key).data === optimistic) {
      claim(key);
      write(key, { data: before.data, hasData: before.hasData, fetching: false, updatedAt: before.updatedAt });
    }
    void invalidate(key);
    throw error;
  }
}

/** Marks every key matching the prefix stale and refetches the ones on screen. */
export async function invalidate(prefix: QueryKey): Promise<void> {
  const refetch: Promise<unknown>[] = [];
  for (const key of [...store.keys()]) {
    if (!keyMatches(key, prefix)) continue;
    // A request already running started before the change being announced: drop its answer.
    claim(key);
    write(key, { updatedAt: 0, fetching: false });
    const a = active.get(key);
    if (a) refetch.push(fetchQuery(key, a.fetcher).catch(() => {}));
  }
  await Promise.all(refetch);
}

/** Drops everything: sign-out, a different person signing in, tests. */
export function clearQueryCache() {
  inflight.clear();
  seq.clear();
  const keys = [...store.keys()];
  store.clear();
  keys.forEach((k) => listeners.get(k)?.forEach((l) => l()));
}

// A 401 (lib/http.ts fires the event) empties the cache at once, even before any query mounted.
if (typeof window !== "undefined") window.addEventListener(SIGNED_OUT_EVENT, clearQueryCache);

let globalsInstalled = false;
let lastFocusRefetch = 0;
function installGlobals() {
  if (globalsInstalled || typeof window === "undefined") return;
  globalsInstalled = true;
  const onFocus = () => {
    if (document.visibilityState === "hidden") return;
    const now = Date.now();
    if (now - lastFocusRefetch < FOCUS_THROTTLE_MS) return;
    lastFocusRefetch = now;
    for (const [key, a] of active) {
      if (now - read(key).updatedAt >= FOCUS_THROTTLE_MS) fetchQuery(key, a.fetcher).catch(() => {});
    }
  };
  window.addEventListener("focus", onFocus);
  document.addEventListener("visibilitychange", onFocus);
}

export interface QueryOptions<T> {
  /** False (or a null key) skips loading: for a query that waits on another value. Default true. */
  enabled?: boolean;
  /** Data younger than this (ms) is shown without a refetch on mount. Default DEFAULT_STALE_MS (5 s). */
  staleTime?: number;
  /** While a new key loads for the first time, keep showing the previous key's data (filters, paging). */
  keepPreviousData?: boolean;
  /** Shown until the first fetch ends, without being cached. */
  placeholder?: T;
}

export interface QueryResult<T> {
  /** The data, or undefined until the first load ends. */
  data: T | undefined;
  /** The last error message, or null. Data can be present with an error (a background refresh failed). */
  error: string | null;
  /** True while there is nothing to show yet: render a skeleton. */
  loading: boolean;
  /** True while data is shown and a fresh copy is loading. */
  refreshing: boolean;
  /** Fetches again now. */
  reload: () => Promise<void>;
  /** Replaces the cached data (and so every component showing this key). */
  setData: (updater: T | ((old: T | undefined) => T)) => void;
}

/**
 * Reads a key through the cache. Shows cached data at once and revalidates behind it.
 *
 *   const projects = useQuery("/projects", () => listProjects());
 *   return <QueryState query={projects}>{(list) => <ProjectsTable rows={list} />}</QueryState>;
 */
export function useQuery<T>(key: QueryKey | null, fetcher: () => Promise<T>, options: QueryOptions<T> = {}): QueryResult<T> {
  const { enabled = true, staleTime = DEFAULT_STALE_MS, keepPreviousData = false, placeholder } = options;
  const on = enabled && key !== null;
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const stable = useCallback(() => fetcherRef.current(), []);

  const snap = useSyncExternalStore(
    useCallback((l: () => void) => (on && key !== null ? subscribe(key, l) : () => {}), [on, key]),
    () => (on && key !== null ? read(key) : EMPTY),
    () => EMPTY,
  );

  useEffect(() => {
    if (!on || key === null) return;
    installGlobals();
    const a = active.get(key);
    if (a) a.count++;
    else active.set(key, { count: 1, fetcher: stable });
    touch(key);
    const s = read(key);
    if (!s.hasData || Date.now() - s.updatedAt >= staleTime || s.updatedAt === 0) fetchQuery(key, stable).catch(() => {});
    return () => {
      const cur = active.get(key);
      if (!cur) return;
      if (--cur.count <= 0) active.delete(key);
    };
  }, [on, key, staleTime, stable]);

  const previous = useRef<unknown>(undefined);
  if (snap.hasData) previous.current = snap.data;
  const fallback = keepPreviousData && previous.current !== undefined ? previous.current : placeholder;
  const data = (snap.hasData ? snap.data : fallback) as T | undefined;
  const hasSomething = snap.hasData || fallback !== undefined;

  const reload = useCallback(async () => {
    if (key === null) return;
    await fetchQuery(key, stable).catch(() => {});
  }, [key, stable]);
  const setData = useCallback(
    (updater: T | ((old: T | undefined) => T)) => {
      if (key !== null) setQueryData<T>(key, updater);
    },
    [key],
  );

  return {
    data,
    error: snap.error,
    loading: on && !hasSomething && !snap.error,
    refreshing: on && hasSomething && snap.fetching,
    reload,
    setData,
  };
}
