// The account page's calls: change your password, sign out. (The theme is saved by app/AccountTheme
// through auth/api.ts.)
import type { OkView, PasswordChangeInput } from "../../../../shared/contracts/auth";
import { request } from "../../lib/http";

export const changePassword = (input: PasswordChangeInput) => request<OkView>("POST", "/auth/password", input);
export const signOut = () => request<OkView>("POST", "/auth/logout");
