// The skills feature's public surface: what app/ and other features may import. Everything else in
// features/skills is private to it.
import { lazyModule } from "../../lib/lazy";

export const skillsPagesModule = lazyModule(() => import("./pages"));
