// The Videos table's columns the person chose, kept in this browser (`vf:analytics:columns`).
import { useMemo, useState } from "react";
import { useLocalState } from "../../../lib/hooks";
import { COLUMNS, DEFAULT_COLUMNS, isColumnId, type ColumnId } from "../columns";

const KEY = "analytics:columns";
/** Where the choice was kept before the vf: keys; read once into the new key, then removed. */
const OLD_KEY = "vf.analytics.columns";

function adoptOldChoice() {
  try {
    const old = localStorage.getItem(OLD_KEY);
    if (old === null) return;
    if (localStorage.getItem(`vf:${KEY}`) === null) localStorage.setItem(`vf:${KEY}`, old);
    localStorage.removeItem(OLD_KEY);
  } catch {
    // Storage blocked: the defaults apply.
  }
}

export function useColumns() {
  // Runs before useLocalState reads the key (hooks run in order), once per mount.
  useState(adoptOldChoice);
  const [stored, setStored] = useLocalState<unknown>(KEY, DEFAULT_COLUMNS);
  const chosen = useMemo(() => {
    const known = Array.isArray(stored) ? stored.filter(isColumnId) : [];
    return known.length ? known : DEFAULT_COLUMNS;
  }, [stored]);
  const visible = useMemo(() => COLUMNS.filter((c) => chosen.includes(c.id)), [chosen]);
  // Keeps the columns in their fixed order, whatever order they were switched on in.
  const toggle = (id: ColumnId) =>
    setStored(chosen.includes(id) ? chosen.filter((c) => c !== id) : COLUMNS.map((c) => c.id).filter((c) => c === id || chosen.includes(c)));
  const reset = () => setStored(DEFAULT_COLUMNS);
  return { chosen, visible, toggle, reset };
}
