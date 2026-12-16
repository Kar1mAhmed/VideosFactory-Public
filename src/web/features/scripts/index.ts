// The scripts feature's public surface: a project's Scripts tab. Everything else in
// features/scripts is private to it.
import { lazyModule } from "../../lib/lazy";

export const scriptsTabModule = lazyModule(() => import("./components/ScriptsTab"));
