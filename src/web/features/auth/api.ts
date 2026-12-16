// The auth feature's calls: who is signed in, first-run setup, sign-in, invite links and the theme
// saved on the account. Password change and sign-out live with the account page (account/api.ts).
import type { AuthStateView, InviteAcceptInput, InviteView, LoginInput, OkView, SetupInput, Theme, ThemeView } from "../../../../shared/contracts/auth";
import { request } from "../../lib/http";

export const inviteKey = (token: string) => `/auth/invite/${token}`;

export const getAuthState = () => request<AuthStateView>("GET", "/auth/state");
export const signIn = (input: LoginInput) => request<OkView>("POST", "/auth/login", input);
export const setUpAdmin = (input: SetupInput) => request<OkView>("POST", "/auth/setup", input);
export const getInvite = (token: string) => request<InviteView>("GET", inviteKey(token));
export const acceptInvite = (token: string, input: InviteAcceptInput) => request<OkView>("POST", inviteKey(token), input);
export const saveTheme = (theme: Theme) => request<ThemeView>("PUT", "/auth/theme", { theme });
