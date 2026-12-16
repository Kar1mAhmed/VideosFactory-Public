// The start guide's public surface: its page and the card on a creator's Projects page, loaded
// together as one code-split module. Everything else in features/guide is private to it.
import { lazyModule } from "../../lib/lazy";

export const guidePagesModule = lazyModule(() => import("./pages"));
