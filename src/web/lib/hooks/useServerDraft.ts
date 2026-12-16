// A form that edits data the server owns (a project's settings, a skill, the instructions, a style).
// The cache refetches behind the form (focus, another tab, Claude saving through MCP), so the form
// keeps its own draft and decides what to do when newer server data arrives:
// - the draft starts from the server data (`base`), together with the version it came with;
// - while the draft is clean, newer server data replaces it at once;
// - while it is dirty, the draft is kept and `newer` says that a newer version exists, so the form can
//   say so and offer to load it (`discard`); Save still sends `baseVersion`, so a versioned endpoint
//   refuses to overwrite the newer one, and an unversioned one gets only the changed fields
//   (`changedFields`), so other fields changed meanwhile are not overwritten;
// - nothing here remounts: the form keeps focus and scroll through a refetch.
import { useMemo, useState } from "react";

export type DraftVersion = string | number;

export interface ServerDraftOptions<T> {
  /** Whether two values are the same. Default: equal JSON. */
  equals?: (a: T, b: T) => boolean;
}

export interface ServerDraft<T, V extends DraftVersion> {
  /** What the form shows and edits. */
  draft: T;
  /** Changes the draft. */
  setDraft: (next: T | ((current: T) => T)) => void;
  /** The server data the draft started from. */
  base: T;
  /** The version `base` came with: send it with a save to a versioned endpoint. */
  baseVersion: V;
  /** The draft differs from `base`. */
  dirty: boolean;
  /** Newer server data arrived while the draft was dirty; the draft was kept. */
  newer: boolean;
  /** The latest version the server data came with. */
  latestVersion: V;
  /** Drops the edits and takes the latest server data. */
  discard: () => void;
  /** After a save: the server's answer becomes the base and the draft. */
  saved: (server: T, version: V) => void;
}

const jsonEquals = <T>(a: T, b: T) => a === b || JSON.stringify(a) === JSON.stringify(b);

interface State<T, V> {
  base: T;
  baseVersion: V;
  draft: T;
  /** The last server version this hook was given. */
  seen: V;
  /** Newer server data was kept out of a dirty draft. */
  newer: boolean;
}

export function useServerDraft<T, V extends DraftVersion>(server: T, version: V, options: ServerDraftOptions<T> = {}): ServerDraft<T, V> {
  const equals = options.equals ?? jsonEquals;
  const fresh = (): State<T, V> => ({ base: server, baseVersion: version, draft: server, seen: version, newer: false });
  const [state, setState] = useState<State<T, V>>(fresh);
  const dirty = useMemo(() => !equals(state.draft, state.base), [equals, state.draft, state.base]);

  // Derived state, set during render (React renders again at once, before painting).
  if (version !== state.seen) {
    if (equals(server, state.base)) setState((s) => ({ ...s, baseVersion: version, seen: version, newer: false }));
    else if (!dirty) setState(fresh());
    else setState((s) => ({ ...s, seen: version, newer: true }));
  } else if (state.newer && !dirty) {
    // The edits were undone by hand while a newer version waited: take it now.
    setState(fresh());
  }

  return {
    draft: state.draft,
    setDraft: (next) => setState((s) => ({ ...s, draft: typeof next === "function" ? (next as (current: T) => T)(s.draft) : next })),
    base: state.base,
    baseVersion: state.baseVersion,
    dirty,
    newer: state.newer,
    latestVersion: state.seen,
    discard: () => setState(fresh()),
    // `seen` stays: the server data passed in catches up on a later render (the caller puts the saved
    // record in the cache), and a render that still has the old data must not undo the save.
    saved: (saved, savedVersion) => setState((s) => ({ ...s, base: saved, baseVersion: savedVersion, draft: saved, newer: false })),
  };
}

/** The fields of `draft` that differ from `base` (top level, compared as JSON): what a save sends. */
export function changedFields<T extends object>(base: T, draft: T): Partial<T> {
  const out: Partial<T> = {};
  for (const k of Object.keys(draft) as (keyof T)[]) if (JSON.stringify(draft[k]) !== JSON.stringify(base[k])) out[k] = draft[k];
  return out;
}
