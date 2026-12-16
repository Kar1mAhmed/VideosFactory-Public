// The ideas feature's public surface: what app/ and other features may import. Everything else in
// features/ideas is private to it.
import { lazyModule } from "../../lib/lazy";

export const ideasPagesModule = lazyModule(() => import("./pages"));
