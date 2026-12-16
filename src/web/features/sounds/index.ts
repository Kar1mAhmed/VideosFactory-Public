// The sound library's public surface: what app/ and other features may import. Everything else in
// features/sounds is private to it.
import { lazyModule } from "../../lib/lazy";

export const soundsPageModule = lazyModule(() => import("./pages/SoundsPage"));
