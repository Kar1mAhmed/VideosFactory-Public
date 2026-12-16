// State kept in localStorage under `vf:<key>`: a person's own view choices (columns, an open group).
// Values are JSON. A broken or missing value falls back to the default.
import { useCallback, useState } from "react";

const storageKey = (key: string) => `vf:${key}`;

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(storageKey(key));
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function useLocalState<T>(key: string, defaultValue: T): [T, (value: T | ((old: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => readLocal(key, defaultValue));
  const set = useCallback(
    (next: T | ((old: T) => T)) => {
      setValue((old) => {
        const v = typeof next === "function" ? (next as (old: T) => T)(old) : next;
        try {
          localStorage.setItem(storageKey(key), JSON.stringify(v));
        } catch {
          // Storage full or blocked: the choice lasts for this visit only.
        }
        return v;
      });
    },
    [key],
  );
  return [value, set];
}
