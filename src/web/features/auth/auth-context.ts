// The signed-in person, for every page. app/AuthProvider.tsx fills the context; features read it
// with useAuth() from here, so no feature has to import the app shell.
import { createContext, useContext } from "react";
import type { SessionUserView } from "../../../../shared/contracts/auth";

export interface AuthContextValue {
  user: SessionUserView;
  /** Reads the session again (after sign-out, a password change). */
  refresh: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

/** The signed-in person. Only for components inside the app (every page is). */
export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth is used outside AuthProvider.");
  return value;
}

/** Whether the signed-in person is a creator: they see only their own work, in a smaller dashboard.
 * False outside the provider (a component rendered on its own, as in a test). */
export const useIsCreator = (): boolean => useContext(AuthContext)?.user.kind === "creator";
