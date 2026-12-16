// The settings feature's public surface: its pages, the API keys (read by a project's Voice tab),
// the Claude connection (the start guide checks for a token) and installing the starter library
// (first-run setup, an empty Styles page). Everything else in features/settings is private to it.
import { lazyModule } from "../../lib/lazy";

export const settingsPagesModule = lazyModule(() => import("./pages"));

export { CLAUDE_KEY, KEYS_KEY, getClaudeConnection, listKeys } from "./api";
export { installStarterLibrary } from "./starter-library";
