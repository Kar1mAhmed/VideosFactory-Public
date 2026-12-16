// One value kept in the URL's search params (a tab, a single filter): useUrlFields for one key.
// When a handler changes several values, or they belong together (a list's filters), use
// useUrlFields directly so they are read and written as one.
import { useCallback } from "react";
import { useUrlFields } from "./useUrlFields";

export function useUrlState(key: string, defaultValue = ""): [string, (value: string) => void] {
  const [values, set] = useUrlFields<string>({ [key]: defaultValue });
  const setValue = useCallback((next: string) => set({ [key]: next }), [key, set]);
  return [values[key], setValue];
}
