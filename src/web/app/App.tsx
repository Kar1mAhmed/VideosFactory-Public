// The route table. Everything else lives in the shell, the providers and the features.
import { Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./AuthProvider";
import { CreatorGuard } from "./CreatorGuard";
import {
  AccountPage,
  AccountsPage,
  AnalyticsPage,
  ClaudePage,
  CommunityPage,
  ExpensesPage,
  TasksPage,
  ComponentPage,
  ConfigurationPage,
  IdeaPage,
  IdeasPage,
  NewProjectPage,
  ProjectPage,
  ProjectsPage,
  PublishingPage,
  ChannelHealthPage,
  RulesPage,
  SkillPage,
  SkillsPage,
  SoundsPage,
  SourcePage,
  StartPage,
  StylePage,
  StylesPage,
  TeamPage,
  VideosPage,
} from "./pages";
import { MorePage } from "./MorePage";
import { Shell } from "./Shell";

export function App() {
  return (
    <AuthProvider>
      <Shell>
        <CreatorGuard>
          <Routes>
            <Route path="/start" element={<StartPage />} />
            <Route path="/projects" element={<ProjectsPage />} />
            <Route path="/projects/new" element={<NewProjectPage />} />
            <Route path="/projects/:id" element={<ProjectPage />} />
            <Route path="/projects/:id/:tab" element={<ProjectPage />} />
            <Route path="/videos" element={<VideosPage />} />
            {/* Voiceovers and sources live in each project's tabs; the old all-projects pages are gone. */}
            <Route path="/voiceovers" element={<Navigate to="/projects" replace />} />
            <Route path="/sources" element={<Navigate to="/projects" replace />} />
            <Route path="/sources/:id" element={<SourcePage />} />
            <Route path="/components/:id" element={<ComponentPage />} />
            <Route path="/styles" element={<StylesPage />} />
            <Route path="/styles/:id" element={<StylePage />} />
            <Route path="/skills" element={<SkillsPage />} />
            <Route path="/skills/:id" element={<SkillPage />} />
            <Route path="/sounds" element={<SoundsPage />} />
            <Route path="/sounds/:kind" element={<SoundsPage />} />
            <Route path="/ideas" element={<IdeasPage />} />
            <Route path="/ideas/:number" element={<IdeaPage />} />
            <Route path="/team" element={<TeamPage />} />
            <Route path="/claude" element={<ClaudePage />} />
            <Route path="/configuration" element={<ConfigurationPage />} />
            <Route path="/publishing" element={<PublishingPage />} />
            <Route path="/publishing/health" element={<ChannelHealthPage />} />
            <Route path="/publishing/rules" element={<RulesPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/community" element={<CommunityPage />} />
            <Route path="/expenses" element={<ExpensesPage />} />
            <Route path="/accounts" element={<AccountsPage />} />
            <Route path="/tasks" element={<TasksPage />} />
            <Route path="/account" element={<AccountPage />} />
            <Route path="/more" element={<MorePage />} />
            <Route path="*" element={<Navigate to="/projects" replace />} />
          </Routes>
        </CreatorGuard>
      </Shell>
    </AuthProvider>
  );
}
