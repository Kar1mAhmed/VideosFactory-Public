// The styles feature's public surface: its pages, a style's frame, the picker, and the editor a
// project's Style tab embeds. Everything else in features/styles is private to it.
import { lazyModule } from "../../lib/lazy";

export const stylesPagesModule = lazyModule(() => import("./pages"));
/** The style editor, which a project's Style tab embeds: large, so it loads on its own. */
export const styleEditorModule = lazyModule(() => import("./components/StyleEditor"));

export { EditWithClaude } from "./components/EditWithClaude";
export { SaveToLibrary } from "./components/SaveToLibrary";
export { StylePicker } from "./components/StylePicker";
export { StyleThumb } from "./components/StyleThumb";
// The style list: the start guide counts the styles a creator made.
export { STYLES_KEY, listStyles } from "./api";
