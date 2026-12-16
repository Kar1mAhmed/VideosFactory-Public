// The analytics feature's public surface: what app/ and other features may import. Everything else
// in features/analytics is private to it.
import { lazyModule } from "../../lib/lazy";

export const analyticsPageModule = lazyModule(() => import("./pages/AnalyticsPage"));
