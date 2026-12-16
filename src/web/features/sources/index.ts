// The sources feature's public surface: its pages, the list a project's Sources tab shows, the
// ready requests for Claude (video dialog) and the package file browser (component page).
// Everything else in features/sources is private to it.
import { lazyModule } from "../../lib/lazy";

export const sourcesPagesModule = lazyModule(() => import("./pages"));

export { AskClaude, type ClaudeRequest } from "./components/AskClaude";
export { FileBrowser } from "./components/FileBrowser";
export { VersionSelect } from "./components/VersionSelect";
export { sourcePrompts } from "./labels";
