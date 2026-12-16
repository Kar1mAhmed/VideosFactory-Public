// The style editor's draft: the loaded version, the edits on top of it, saving a new version and
// restoring an old one. A background refresh never replaces unsaved edits; a new version from the
// server (a save, a restore, Claude's update) replaces the draft only when nothing is unsaved.
import { useEffect, useState } from "react";
import type { StyleDetailView, StyleListItem } from "../../../../shared/contracts/styles";
import type { StylePackage } from "../../../../shared/domain/style";
import { ApiError } from "../../lib/http";
import { useAction, useServerDraft } from "../../lib/hooks";
import { getQueryData, setQueryData, useQuery } from "../../lib/query";
import { getStyle, restoreStyle, saveStyle, styleKey, STYLES_KEY } from "./api";

export interface StyleDraft {
  pkg: StylePackage;
  name: string;
  summary: string;
}

/** Puts a saved version into the cached library list, so the card shows it on return. */
function mergeIntoLibrary(saved: StyleDetailView) {
  if (!getQueryData<StyleListItem[]>(STYLES_KEY)) return;
  const cover = saved.package.assets.find((a) => a.kind === "example")?.key ?? null;
  setQueryData<StyleListItem[]>(STYLES_KEY, (list = []) =>
    list.map((s) =>
      s.id === saved.style.id
        ? {
            ...s,
            name: saved.style.name,
            summary: saved.style.summary,
            version: saved.version,
            tokens: saved.package.tokens,
            cover,
            updatedAt: saved.style.updatedAt,
          }
        : s,
    ),
  );
}

const draftOf = (data: StyleDetailView): StyleDraft => ({ pkg: data.package, name: data.style.name, summary: data.style.summary });

export function useStyleDraft(styleId: string, onSaved?: (saved: StyleDetailView) => void) {
  const key = styleKey(styleId);
  const query = useQuery(key, () => getStyle(styleId));
  const data = query.data;
  // The draft starts empty and takes the style when it loads; the version it started from goes with
  // a save, so the server refuses it if another version landed since.
  const form = useServerDraft<StyleDraft | null, number>(data ? draftOf(data) : null, data?.style.currentVersion ?? -1);
  const { draft, dirty } = form;
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const edit = (patch: Partial<StyleDraft>) => form.setDraft((d) => (d ? { ...d, ...patch } : d));

  const adopt = (saved: StyleDetailView) => {
    form.saved(draftOf(saved), saved.style.currentVersion);
    setNote("");
    setQueryData(key, saved);
    mergeIntoLibrary(saved);
    onSaved?.(saved);
  };

  const save = useAction(
    async () => {
      if (!draft) throw new Error("The style is still loading.");
      return saveStyle(styleId, { name: draft.name, summary: draft.summary, package: draft.pkg, note, baseVersion: form.baseVersion });
    },
    {
      success: (saved) => `Saved as version ${saved.version}`,
      onSuccess: adopt,
      // Refused because another version landed: load it, so the editor offers it (form.newer).
      onError: (error) => {
        if (error instanceof ApiError && error.status === 409) void query.reload();
      },
    },
  );

  const restore = useAction((version: number) => restoreStyle(styleId, version), {
    success: (saved) => `Restored as version ${saved.version}`,
    onSuccess: adopt,
  });

  return {
    query,
    data,
    base: form.baseVersion,
    draft,
    dirty,
    /** A newer version arrived while there were unsaved edits. */
    newer: form.newer,
    latestVersion: form.latestVersion,
    /** Drops the edits and loads the newer version. */
    discard: () => {
      form.discard();
      setNote("");
    },
    note,
    setNote,
    edit,
    save,
    restore,
  };
}
