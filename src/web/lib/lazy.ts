// Route-level code splitting. A module of pages is imported once: the first time any of its pages is
// shown, or earlier when `preload()` is called (a link hovered, focused or touched, or the browser
// idle after the first paint, app/preload.ts). Only a page that is waiting for its chunk counts as
// loading: `useChunksLoading()` is then true, which the shell turns into a thin progress bar. A
// preload in the background shows nothing.
import { lazy, useSyncExternalStore, type ComponentType, type LazyExoticComponent } from "react";

let loading = 0;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

function track<T>(promise: Promise<T>): Promise<T> {
  loading++;
  notify();
  return promise.finally(() => {
    loading--;
    notify();
  });
}

/** True while a page waits for its chunk. */
export function useChunksLoading(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => loading > 0,
    () => false,
  );
}

export interface LazyModule<M> {
  /** Starts loading the module in the background; resolves when it is ready. Safe to call often. */
  preload: () => Promise<M>;
  /** One of the module's exported components, loaded on first render (wrap it in Suspense). */
  page: <K extends keyof M>(name: K) => LazyExoticComponent<ComponentType<PropsOf<M[K]>>>;
}

export type PropsOf<C> = C extends ComponentType<infer P> ? P : never;

/** True for the error a browser throws when a chunk is gone (usually a deploy since the page loaded). */
export const isChunkError = (error: unknown) =>
  error instanceof Error &&
  /dynamically imported module|Importing a module script failed|error loading dynamically imported|Loading chunk/i.test(error.message);

/** A second automatic reload within this window means reloading did not help: show the message instead. */
export const AUTO_RELOAD_WINDOW_MS = 60_000;
const AUTO_RELOAD_KEY = "vf:chunk-auto-reload";

/**
 * A page's chunk is gone (a deploy since the tab was opened): reload once to get the new build.
 * Returns false, and does nothing, when it already reloaded in the last minute or the tab cannot
 * remember that (storage blocked), so a chunk that stays missing can never loop.
 */
export function reloadOnceForNewVersion(
  storage: Pick<Storage, "getItem" | "setItem"> = window.sessionStorage,
  reload: () => void = () => window.location.reload(),
  now: number = Date.now(),
): boolean {
  try {
    const last = Number(storage.getItem(AUTO_RELOAD_KEY));
    if (last && now - last < AUTO_RELOAD_WINDOW_MS) return false;
    storage.setItem(AUTO_RELOAD_KEY, String(now));
  } catch {
    return false;
  }
  reload();
  return true;
}

/** Every module made so far: what the app preloads while the browser is idle (app/preload.ts). */
export const allLazyModules: { preload: () => Promise<unknown> }[] = [];

export function lazyModule<M>(loader: () => Promise<M>): LazyModule<M> {
  let promise: Promise<M> | null = null;
  let done = false;
  let counted = false;
  const preload = () => {
    if (promise) return promise;
    const p = loader();
    promise = p;
    done = false;
    counted = false;
    p.then(
      () => {
        done = true;
      },
      () => {
        // A failed load (offline, a deploy) is not cached: the next attempt tries again.
        if (promise === p) promise = null;
      },
    );
    return p;
  };
  /** A page is waiting: count the load for the progress bar (once per load). */
  const load = () => {
    const p = preload();
    if (!done && !counted) {
      counted = true;
      track(p).catch(() => {});
    }
    return p;
  };
  allLazyModules.push({ preload });
  return {
    preload,
    page: (name) =>
      lazy(async () => {
        const mod = await load();
        return { default: mod[name] as ComponentType<PropsOf<M[typeof name]>> };
      }),
  };
}
