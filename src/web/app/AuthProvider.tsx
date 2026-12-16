// Who is signed in. "/" is always the public home page (the product, for visitors and for TikTok's
// and Google's reviews), signed in or not; the dashboard starts at /projects. Before there is a
// user it shows the setup, invite or sign-in screen; with one, it renders the app, gives `useAuth()` to every page and makes the account's theme the one shown.
// A 401 anywhere (`vf:signed-out`) reads the state again, which drops the person back to sign-in.
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import type { AuthStateView, Theme } from "../../../shared/contracts/auth";
import { AuthContext, getAuthState } from "../features/auth";
import { SIGNED_OUT_EVENT, errorMessage } from "../lib/http";
import { clearQueryCache } from "../lib/query";
import { Button, Spinner } from "../ui";
import { AccountTheme } from "./AccountTheme";
import { HomePage, InvitePage, LoginPage, SetupPage } from "./pages";

export interface AuthProviderProps {
  children: ReactNode;
}

/** The whole screen while the session or a signed-out screen loads. */
function Waiting() {
  return (
    <div className="auth">
      <Spinner />
    </div>
  );
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [state, setState] = useState<AuthStateView | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const { pathname } = useLocation();

  // Whose data the query cache holds. When the session ends or another person signs in, the cache
  // is emptied before anything renders for the new state, so nobody sees the last person's pages.
  const cachedFor = useRef<string | null>(null);
  const refresh = useCallback(async () => {
    try {
      const next = await getAuthState();
      const who = next.user?.id ?? null;
      if (cachedFor.current !== who) {
        if (cachedFor.current !== null) clearQueryCache();
        cachedFor.current = who;
      }
      setState(next);
      setFailed(null);
    } catch (e) {
      setFailed(errorMessage(e, "Could not load."));
    }
  }, []);

  useEffect(() => {
    void refresh();
    const onSignedOut = () => void refresh();
    window.addEventListener(SIGNED_OUT_EVENT, onSignedOut);
    return () => window.removeEventListener(SIGNED_OUT_EVENT, onSignedOut);
  }, [refresh]);

  const onThemeSaved = useCallback((theme: Theme) => setState((s) => (s?.user ? { ...s, user: { ...s.user, theme } } : s)), []);
  const user = state?.user ?? null;
  const auth = useMemo(() => (user ? { user, refresh } : null), [user, refresh]);

  if (failed)
    return (
      <div className="auth">
        <div className="auth-card" role="alert">
          <h1 className="h2">The dashboard did not load</h1>
          <p>{failed}</p>
          <Button className="self-start" onClick={() => void refresh()}>
            Try again
          </Button>
        </div>
      </div>
    );
  if (!state) return <Waiting />;

  let screen: ReactNode = null;
  if (pathname.startsWith("/invite/"))
    screen = (
      <Routes>
        <Route path="/invite/:token" element={<InvitePage onDone={refresh} />} />
      </Routes>
    );
  else if (state.needsSetup) screen = <SetupPage onDone={refresh} />;
  else if (pathname === "/") screen = <HomePage signedIn={Boolean(auth)} />;
  else if (!auth) screen = <LoginPage onDone={refresh} />;
  if (screen || !auth) return <Suspense fallback={<Waiting />}>{screen}</Suspense>;

  return (
    <AuthContext.Provider value={auth}>
      <AccountTheme theme={auth.user.theme} onSaved={onThemeSaved}>
        {children}
      </AccountTheme>
    </AuthContext.Provider>
  );
}
