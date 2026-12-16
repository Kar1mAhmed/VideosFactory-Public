// The channel accounts' calls: the list (all, or one project's), adding, changing and removing an
// account, revealing one password (admins; each reveal is logged) and the password log (admins).
// A revealed password is returned to the caller only: it is never put in the query cache.
import type { OkView } from "../../../../shared/contracts/auth";
import type {
  ChannelAccountResultView,
  ChannelAccountUpdateInput,
  ChannelAccountsView,
  NewChannelAccountInput,
  PasswordAuditView,
  RevealedPasswordView,
} from "../../../../shared/contracts/channel-accounts";
import { request } from "../../lib/http";

export const CHANNEL_ACCOUNTS_KEY = "/channel-accounts";

const forProject = (path: string, projectId?: string) => (projectId ? `${path}?project=${encodeURIComponent(projectId)}` : path);

/** The list's key (and path): every account, or one project's. */
export const accountsKey = (projectId?: string) => forProject(CHANNEL_ACCOUNTS_KEY, projectId);
/** The password log's key; under CHANNEL_ACCOUNTS_KEY, so every change refreshes it. */
export const auditKey = (projectId?: string) => forProject(`${CHANNEL_ACCOUNTS_KEY}/audit`, projectId);

const one = (id: string) => `${CHANNEL_ACCOUNTS_KEY}/${encodeURIComponent(id)}`;

export const listAccounts = (key: string) => request<ChannelAccountsView>("GET", key);
export const listPasswordAudit = (key: string) => request<PasswordAuditView>("GET", key);
export const createAccount = (input: NewChannelAccountInput) => request<ChannelAccountResultView>("POST", CHANNEL_ACCOUNTS_KEY, input).then((r) => r.account);
export const updateAccount = (id: string, input: ChannelAccountUpdateInput) =>
  request<ChannelAccountResultView>("PATCH", one(id), input).then((r) => r.account);
export const deleteAccount = (id: string) => request<OkView>("DELETE", one(id));
export const revealPassword = (id: string) => request<RevealedPasswordView>("POST", `${one(id)}/reveal`).then((r) => r.password);
