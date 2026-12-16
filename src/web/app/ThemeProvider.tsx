// Light, Dark or Match system. The choice is kept in localStorage (`vf:theme`) and applied as
// `data-theme` on <html> with the resolved value; index.html does the same before first paint, so
// there is no flash. Signed in, app/AccountTheme.tsx makes the account the source of truth: it adopts
// the saved value and replaces setPreference with one that also saves it on the account.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { THEME_PREFERENCES, THEME_STORAGE_KEY, ThemeContext, type ResolvedTheme, type ThemePreference } from "../lib/theme";

const DARK_QUERY = "(prefers-color-scheme: dark)";

const isPreference = (v: unknown): v is ThemePreference => typeof v === "string" && (THEME_PREFERENCES as readonly string[]).includes(v);

function readThemePreference(): ThemePreference {
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY);
    return isPreference(v) ? v : "system";
  } catch {
    return "system";
  }
}

const storePreference = (preference: ThemePreference) => {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // Storage blocked: the choice lasts for this visit.
  }
};

const systemDark = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(DARK_QUERY).matches;

export const resolveTheme = (preference: ThemePreference, prefersDark: boolean): ResolvedTheme =>
  preference === "system" ? (prefersDark ? "dark" : "light") : preference;

/** Sets data-theme on <html> and the browser's theme colour (read from the desk token). */
function applyTheme(resolved: ResolvedTheme) {
  const root = document.documentElement;
  if (root.dataset.theme === resolved) return;
  // Switch in one step: without this, every hover transition fades to the new colours.
  root.classList.add("theme-switching");
  root.dataset.theme = resolved;
  // The inline script in index.html set this before the CSS loaded; keep it in step.
  root.style.colorScheme = resolved;
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("theme-switching")));
  const desk = getComputedStyle(root).getPropertyValue("--surface-desk").trim();
  if (desk) document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", desk));
}

export interface ThemeProviderProps {
  children: ReactNode;
  /** Called after the person changes the preference (not on load, not on adopt). */
  onChange?: (preference: ThemePreference) => void;
}

export function ThemeProvider({ children, onChange }: ThemeProviderProps) {
  const [preference, setPref] = useState<ThemePreference>(readThemePreference);
  const [prefersDark, setPrefersDark] = useState(systemDark);

  // Follow the system live while on "Match system".
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia(DARK_QUERY);
    const on = () => setPrefersDark(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  // Another tab changed it.
  useEffect(() => {
    const on = (e: StorageEvent) => {
      if (e.key === THEME_STORAGE_KEY) setPref(isPreference(e.newValue) ? e.newValue : "system");
    };
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, []);

  const resolved = resolveTheme(preference, prefersDark);
  useEffect(() => applyTheme(resolved), [resolved]);

  const adopt = useCallback((next: ThemePreference) => {
    setPref(next);
    storePreference(next);
  }, []);

  const setPreference = useCallback(
    (next: ThemePreference) => {
      adopt(next);
      onChange?.(next);
    },
    [adopt, onChange],
  );

  const value = useMemo(() => ({ preference, resolved, setPreference, adopt }), [preference, resolved, setPreference, adopt]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
