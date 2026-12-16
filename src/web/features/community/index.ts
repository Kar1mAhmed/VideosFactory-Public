// The community feature's public surface: its page. Everything else in features/community is private to it.
import { lazyModule } from "../../lib/lazy";

export const communityPageModule = lazyModule(() => import("./pages/CommunityPage"));
