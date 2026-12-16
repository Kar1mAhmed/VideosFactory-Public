// One project: the header (status, language, Project ID, Work with Claude), the setup bar, and the
// tab bar bound to the URL (/projects/:id/:tab). Each tab's code loads on its own.
import { useIsCreator } from "../../auth";
import { useParams } from "react-router-dom";
import type { ProjectSetup, ProjectView } from "../../../../../shared/contracts/projects";
import { Button, EmptyState, PageHead, Skeleton, SkeletonText } from "../../../ui";
import { projectKey } from "../api";
import { ProjectFacts } from "../components/ProjectFacts";
import { ProjectTabPanel } from "../components/ProjectTabPanel";
import { ProjectTabsBar } from "../components/ProjectTabsBar";
import { SetupNotice } from "../components/SetupNotice";
import { SetupWithClaude } from "../components/SetupWithClaude";
import { refreshProject, storeProject, useProject } from "../hooks";
import { preloadTab, tabFromUrl } from "../project-tabs";

const BACK = { to: "/projects", label: "Back to projects" };

export function ProjectPage() {
  const { id = "", tab: segment } = useParams();
  const tab = tabFromUrl(segment, useIsCreator());
  const key = projectKey(id);
  const query = useProject(id);
  const detail = query.data;
  // The open tab's code starts loading with the page's data, not after it.
  preloadTab(tab);

  if (!detail)
    return (
      <div className="page">
        <PageHead title="Project" back={BACK} />
        {query.error ? (
          <EmptyState title={query.error} action={<Button variant="ghost" size="sm" onClick={() => void query.reload()}>Try again</Button>} />
        ) : (
          <div className="stack" role="status" aria-label="Loading the project">
            <Skeleton width={320} height={28} />
            <Skeleton height={42} radius="var(--r-md)" />
            <SkeletonText lines={6} />
          </div>
        )}
      </div>
    );

  const p = detail.project;
  const onProject = (project: ProjectView, setup?: ProjectSetup) => storeProject(key, project, setup);

  return (
    <div className="page">
      <div className="projects-head">
        <PageHead title={p.name} back={BACK}>
          <SetupWithClaude project={p} setup={detail.setup} label="Work with Claude" />
        </PageHead>
        <ProjectFacts pageKey={key} project={p} />
      </div>
      <SetupNotice project={p} setup={detail.setup} />
      <ProjectTabsBar projectId={id} tab={tab} scriptsToReview={detail.scriptsToReview} />
      <ProjectTabPanel tab={tab} detail={detail} pageKey={key} onProject={onProject} onScriptsChanged={() => refreshProject(key, id)} />
    </div>
  );
}
