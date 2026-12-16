// The auth feature's public surface: who is signed in (useAuth, filled by app/AuthProvider), the
// signed-out screens, and the session and theme calls the shell makes. Everything else in
// features/auth is private to it.
import { lazyModule } from "../../lib/lazy";

export const authPagesModule = lazyModule(() => import("./pages"));

export { AuthContext, useAuth, useIsCreator, type AuthContextValue } from "./auth-context";
export { getAuthState, saveTheme } from "./api";
