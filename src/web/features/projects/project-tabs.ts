// The tabs of a project page. Each tab's code is its own chunk, loaded the first time the tab is
// shown or when its tab is hovered or focused. Tabs that belong to other features come from their
// index.ts, loaded the same way.
import { lazyModule } from "../../lib/lazy";
import { accountsTabModule } from "../channel-accounts";
import { componentsPagesModule } from "../components";
import { mediaPagesModule } from "../media";
import { distributionTabModule } from "../publishing";
import { scriptsTabModule } from "../scripts";
import { sourcesPagesModule } from "../sources";
import { styleEditorModule } from "../styles";
import { voiceTabModule } from "../voice";

export const TAB_MODULES = {
  // The Style tab shows the style editor at once: load both together.
  style: lazyModule(async () => (await Promise.all([import("./components/tabs/StyleTab"), styleEditorModule.preload()]))[0]),
  instructions: lazyModule(() => import("./components/tabs/InstructionsTab")),
  voice: voiceTabModule,
  branding: lazyModule(() => import("./components/tabs/BrandingTab")),
  scripts: scriptsTabModule,
  voiceovers: mediaPagesModule,
  videos: mediaPagesModule,
  sources: sourcesPagesModule,
  components: componentsPagesModule,
  settings: lazyModule(() => import("./components/tabs/SettingsTab")),
  brief: lazyModule(() => import("./components/tabs/BriefTab")),
  distribution: distributionTabModule,
  logins: accountsTabModule,
};

export const PROJECT_TABS = [
  { id: "style", label: "Style" },
  { id: "instructions", label: "Instructions" },
  { id: "voice", label: "Voice" },
  { id: "branding", label: "Branding" },
  { id: "scripts", label: "Scripts" },
  { id: "voiceovers", label: "Voiceovers" },
  { id: "videos", label: "Videos" },
  { id: "sources", label: "Sources" },
  { id: "components", label: "Components" },
  { id: "settings", label: "Settings" },
  { id: "brief", label: "What Claude sees" },
  { id: "distribution", label: "Distribution" },
  { id: "logins", label: "Accounts" },
] as const satisfies readonly { id: keyof typeof TAB_MODULES; label: string }[];

export type ProjectTabId = (typeof PROJECT_TABS)[number]["id"];

/** Tabs a creator does not get: scripts, sources and components are the team's workflow; logins holds the team's channel passwords. */
const TEAM_ONLY_TABS: readonly ProjectTabId[] = ["scripts", "sources", "components", "logins"];

/** The tabs a person sees: all of them for the team, fewer for a creator. */
export const tabsFor = (creator: boolean) => (creator ? PROJECT_TABS.filter((t) => !TEAM_ONLY_TABS.includes(t.id)) : PROJECT_TABS);

/** The tab a URL segment names; "accounts" is the old name of Distribution (the Accounts tab is "logins"). A creator asking for a team-only tab gets Style. */
export function tabFromUrl(segment: string | undefined, creator = false): ProjectTabId {
  if (segment === "accounts") return "distribution";
  return tabsFor(creator).find((t) => t.id === segment)?.id ?? "style";
}

/** Starts loading a tab's code. */
export function preloadTab(id: ProjectTabId) {
  TAB_MODULES[id].preload().catch(() => {});
}
