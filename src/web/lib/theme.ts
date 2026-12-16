// The theme every component can read: Light, Dark or Match system, and the one shown. The provider
// that keeps it (localStorage, the system setting, data-theme on <html>) is app/ThemeProvider.tsx.
import { createContext, useContext } from "react";
import { THEMES, type Theme } from "../../../shared/contracts/auth";

export const THEME_PREFERENCES = THEMES;
export type ThemePreference = Theme;
export type ResolvedTheme = "light" | "dark";

export const THEME_STORAGE_KEY = "vf:theme";

export interface ThemeState {
  preference: ThemePreference;
  resolved: ResolvedTheme;
  /** The person's choice: applied at once, kept in this browser (and on the account when signed in). */
  setPreference: (preference: ThemePreference) => void;
  /** Applies a preference that came from elsewhere (the account), without reporting it as a change. */
  adopt: (preference: ThemePreference) => void;
}

export const ThemeContext = createContext<ThemeState>({ preference: "system", resolved: "light", setPreference: () => {}, adopt: () => {} });

export const useTheme = () => useContext(ThemeContext);
