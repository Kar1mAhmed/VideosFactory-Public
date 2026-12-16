// Signed in, the theme saved on the account is the source of truth. This applies it on sign-in and
// on load (and ThemeProvider mirrors it to localStorage, so index.html paints the right theme next
// time), and gives the pages a setPreference that changes the look at once and saves it on the
// account, putting the last saved value back with a toast if the save fails.
import { useCallback, useEffect, useMemo, useRef, type ReactNode } from "react";
import type { Theme } from "../../../shared/contracts/auth";
import { saveTheme } from "../features/auth";
import { errorMessage } from "../lib/http";
import { useToast } from "../ui";
import { ThemeContext, useTheme } from "../lib/theme";

export interface AccountThemeProps {
  /** The theme saved on the signed-in account. */
  theme: Theme;
  /** Called with the saved value after a save succeeds, so the session record stays current. */
  onSaved: (theme: Theme) => void;
  children: ReactNode;
}

export function AccountTheme({ theme, onSaved, children }: AccountThemeProps) {
  const outer = useTheme();
  const { adopt } = outer;
  const toast = useToast();
  /** What the server has: where a failed save goes back to. */
  const saved = useRef(theme);
  /** Only the newest of several quick changes may roll back or report. */
  const latest = useRef(0);
  const report = useRef(onSaved);
  report.current = onSaved;

  useEffect(() => {
    saved.current = theme;
    adopt(theme);
  }, [theme, adopt]);

  const setPreference = useCallback(
    (next: Theme) => {
      const turn = ++latest.current;
      adopt(next);
      saveTheme(next).then(
        (r) => {
          saved.current = r.theme;
          if (turn === latest.current) report.current(r.theme);
        },
        (error: unknown) => {
          if (turn !== latest.current) return;
          adopt(saved.current);
          toast(`The theme was not saved. ${errorMessage(error)}`, { tone: "danger" });
        },
      );
    },
    [adopt, toast],
  );

  const value = useMemo(() => ({ ...outer, setPreference }), [outer, setPreference]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
