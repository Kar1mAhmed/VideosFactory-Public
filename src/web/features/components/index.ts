// The components feature's public surface: its page, and the list a project's Components tab
// shows. Everything else in features/components is private to it.
import { lazyModule } from "../../lib/lazy";

export const componentsPagesModule = lazyModule(() => import("./pages"));
