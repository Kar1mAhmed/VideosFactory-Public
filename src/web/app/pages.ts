// Every page of the dashboard. Each feature's index.ts declares its code-split modules; App.tsx
// routes to the pages made from them here, and every in-app link preloads them on hover, focus or
// touch (preloadPath, called from app/preload.ts). "/projects/new" and "/projects/:id" share a module.
import { accountPagesModule } from "../features/account";
import { analyticsPageModule } from "../features/analytics";
import { authPagesModule } from "../features/auth";
import { accountsPageModule } from "../features/channel-accounts";
import { communityPageModule } from "../features/community";
import { componentsPagesModule } from "../features/components";
import { expensesPageModule } from "../features/expenses";
import { guidePagesModule } from "../features/guide";
import { tasksPageModule } from "../features/tasks";
import { ideasPagesModule } from "../features/ideas";
import { mediaPagesModule } from "../features/media";
import { projectPagesModule, projectsPageModule } from "../features/projects";
import { channelHealthPageModule, publishingPageModule, rulesPageModule } from "../features/publishing";
import { settingsPagesModule } from "../features/settings";
import { skillsPagesModule } from "../features/skills";
import { soundsPageModule } from "../features/sounds";
import { sourcesPagesModule } from "../features/sources";
import { stylesPagesModule } from "../features/styles";
import { teamPageModule } from "../features/team";

export const AccountPage = accountPagesModule.page("AccountPage");
export const AccountsPage = accountsPageModule.page("AccountsPage");
export const AnalyticsPage = analyticsPageModule.page("AnalyticsPage");
export const HomePage = authPagesModule.page("HomePage");
export const LoginPage = authPagesModule.page("LoginPage");
export const SetupPage = authPagesModule.page("SetupPage");
export const InvitePage = authPagesModule.page("InvitePage");
export const CommunityPage = communityPageModule.page("CommunityPage");
export const ComponentPage = componentsPagesModule.page("ComponentPage");
export const ExpensesPage = expensesPageModule.page("ExpensesPage");
export const TasksPage = tasksPageModule.page("TasksPage");
export const IdeasPage = ideasPagesModule.page("IdeasPage");
export const IdeaPage = ideasPagesModule.page("IdeaPage");
export const VideosPage = mediaPagesModule.page("VideosPage");
export const ProjectsPage = projectsPageModule.page("ProjectsPage");
export const NewProjectPage = projectPagesModule.page("NewProjectPage");
export const ProjectPage = projectPagesModule.page("ProjectPage");
export const PublishingPage = publishingPageModule.page("PublishingPage");
export const ChannelHealthPage = channelHealthPageModule.page("ChannelHealthPage");
export const RulesPage = rulesPageModule.page("RulesPage");
export const ClaudePage = settingsPagesModule.page("ClaudePage");
export const ConfigurationPage = settingsPagesModule.page("ConfigurationPage");
export const SkillsPage = skillsPagesModule.page("SkillsPage");
export const SkillPage = skillsPagesModule.page("SkillPage");
export const SoundsPage = soundsPageModule.page("SoundsPage");
export const SourcePage = sourcesPagesModule.page("SourcePage");
export const StartPage = guidePagesModule.page("StartPage");
export const StylesPage = stylesPagesModule.page("StylesPage");
export const StylePage = stylesPagesModule.page("StylePage");
export const TeamPage = teamPageModule.page("TeamPage");

/** The module behind a path's first segment, for preloading from a link. */
const BY_SEGMENT: Record<string, { preload: () => Promise<unknown> }> = {
  "": projectsPageModule,
  projects: projectPagesModule,
  ideas: ideasPagesModule,
  videos: mediaPagesModule,
  sources: sourcesPagesModule,
  components: componentsPagesModule,
  styles: stylesPagesModule,
  skills: skillsPagesModule,
  sounds: soundsPageModule,
  team: teamPageModule,
  claude: settingsPagesModule,
  configuration: settingsPagesModule,
  publishing: publishingPageModule,
  analytics: analyticsPageModule,
  community: communityPageModule,
  expenses: expensesPageModule,
  accounts: accountsPageModule,
  tasks: tasksPageModule,
  account: accountPagesModule,
  start: guidePagesModule,
};

/** Starts loading the code of the page at `path`. Errors are left for the page's own load to show. */
export function preloadPath(path: string) {
  const segment = path.replace(/^\//, "").split(/[/?#]/)[0];
  BY_SEGMENT[segment]?.preload().catch(() => {});
}
