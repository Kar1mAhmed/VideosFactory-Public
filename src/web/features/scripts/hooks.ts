// The Scripts tab's data and cache updates. Decisions (approve, reject, back to review) show at
// once and roll back on failure, for that one script only, so quick keyboard decisions on several
// scripts never undo each other.
import { useEffect, useRef } from "react";
import type { CommentView, ScriptStatus, ScriptView, ScriptsTabView } from "../../../../shared/contracts/scripts";
import { setQueryData, useQuery } from "../../lib/query";
import { getScriptsTab, scriptsKey, setScriptStatus } from "./api";

export const useScriptsTab = (projectId: string) => useQuery(scriptsKey(projectId), () => getScriptsTab(projectId));

function patchTab(projectId: string, change: (d: ScriptsTabView) => ScriptsTabView) {
  setQueryData<ScriptsTabView | undefined>(scriptsKey(projectId), (d) => (d ? change(d) : d));
}

const patchScript = (d: ScriptsTabView, id: string, patch: Partial<ScriptView>): ScriptsTabView => ({
  ...d,
  scripts: d.scripts.map((x) => (x.id === id ? { ...x, ...patch } : x)),
});

/** Puts a saved script into the list. */
export const storeScript = (projectId: string, s: ScriptView) => patchTab(projectId, (d) => patchScript(d, s.id, s));

/** Takes a deleted script, and its comments, off the tab. */
export const dropScript = (projectId: string, id: string) =>
  patchTab(projectId, (d) => ({ ...d, scripts: d.scripts.filter((x) => x.id !== id), comments: d.comments.filter((c) => c.scriptId !== id) }));

/** Adds a new comment; a comment on a script waiting for review marks it "Changes asked". */
export function storeNewComment(projectId: string, c: CommentView) {
  patchTab(projectId, (d) => ({
    ...d,
    comments: [...d.comments, c],
    scripts: d.scripts.map((x) =>
      c.scriptId && x.id === c.scriptId ? { ...x, status: x.status === "review" ? "changes" : x.status, openComments: x.openComments + 1 } : x,
    ),
  }));
}

/** Replaces a comment (resolved, reopened), or drops it (deleted) when `c` is null. */
export function storeComment(projectId: string, id: string, c: CommentView | null) {
  patchTab(projectId, (d) => ({ ...d, comments: c ? d.comments.map((x) => (x.id === id ? c : x)) : d.comments.filter((x) => x.id !== id) }));
}

/** Approve, reject or bring back: shown at once, put back (and rethrown) if the server refuses. */
export async function decideScript(projectId: string, script: ScriptView, status: ScriptStatus): Promise<ScriptView> {
  const before = { status: script.status, decidedBy: script.decidedBy, decidedAt: script.decidedAt };
  patchTab(projectId, (d) => patchScript(d, script.id, { status }));
  try {
    const saved = await setScriptStatus(script.id, status);
    storeScript(projectId, saved);
    return saved;
  } catch (error) {
    // Only undo our own change: a later decision on the same script wins.
    patchTab(projectId, (d) => (d.scripts.find((x) => x.id === script.id)?.status === status ? patchScript(d, script.id, before) : d));
    throw error;
  }
}

/** What a script card lets the keyboard do. */
export interface CardHandle {
  el: HTMLElement;
  comment: () => void;
  edit: () => void;
}

const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));

export interface ReviewKeys {
  /** J (1) and K (-1). */
  move: (step: number) => void;
  /** A and R on the focused script. False when there is nothing to decide (the key is left alone). */
  decide: (status: "approved" | "rejected") => boolean;
  /** C and E: the focused card's handle. */
  focused: () => CardHandle | undefined;
}

/**
 * J and K move, A approves, R rejects, C opens the comment box, E edits. Ignored while typing,
 * with a modifier, or while a dialog is open.
 */
export function useReviewKeys(keys: ReviewKeys) {
  const latest = useRef(keys);
  latest.current = keys;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || typing(e.target) || document.querySelector(".modal-back")) return;
      const key = e.key.toLowerCase();
      const k = latest.current;
      if (key === "j" || key === "k") {
        e.preventDefault();
        k.move(key === "j" ? 1 : -1);
      } else if (key === "a" || key === "r") {
        if (k.decide(key === "a" ? "approved" : "rejected")) e.preventDefault();
      } else if (key === "c" || key === "e") {
        const card = k.focused();
        if (!card) return;
        e.preventDefault();
        if (key === "c") card.comment();
        else card.edit();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
}
