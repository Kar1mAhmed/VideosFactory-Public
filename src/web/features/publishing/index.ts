// The publishing feature's public surface: its page, the Rules page, the Channel health page, a project's Distribution
// tab, and where a video is posted (one look everywhere). Everything else in features/publishing is private to it.
import { lazyModule } from "../../lib/lazy";

export const publishingPageModule = lazyModule(() => import("./pages/PublishingPage"));
export const channelHealthPageModule = lazyModule(() => import("./pages/ChannelHealthPage"));
export const rulesPageModule = lazyModule(() => import("./pages/RulesPage"));
export const distributionTabModule = lazyModule(() => import("./components/DistributionTab"));

export { PlatformLegend } from "./components/PlatformLegend";
export { PlatformsPanel } from "./components/PlatformsPanel";
export { PlatformStrip } from "./components/PlatformStrip";
// A project's channels: the start guide checks that one is connected.
export { accountsKey, listSocialAccounts } from "./api";
// Polling while something changes by itself (media's lists use it too). Generic: to move to lib/hooks.
