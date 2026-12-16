// The channel accounts feature's public surface: its page and a project's Accounts tab. Everything else in features/channel-accounts is private to it.
import { lazyModule } from "../../lib/lazy";

export const accountsPageModule = lazyModule(() => import("./pages/AccountsPage"));
export const accountsTabModule = lazyModule(() => import("./components/AccountsTab"));

// Read call and key: the Feasibility Study counts the accounts made per channel set from the register.
export { CHANNEL_ACCOUNTS_KEY, listAccounts } from "./api";
