// The open tab of a project page. Its code loads on first use (see project-tabs.ts); until then a
// skeleton holds the space.
import { Suspense } from "react";
import type { ProjectDetailView, ProjectSetup, ProjectView } from "../../../../../shared/contracts/projects";
import { SkeletonText } from "../../../ui";
import { TAB_MODULES, type ProjectTabId } from "../project-tabs";

const StyleTab = TAB_MODULES.style.page("StyleTab");
const InstructionsTab = TAB_MODULES.instructions.page("InstructionsTab");
const VoiceTab = TAB_MODULES.voice.page("VoiceTab");
const BrandingTab = TAB_MODULES.branding.page("BrandingTab");
const ScriptsTab = TAB_MODULES.scripts.page("ScriptsTab");
const VoiceoversList = TAB_MODULES.voiceovers.page("VoiceoversList");
const VideosList = TAB_MODULES.videos.page("VideosList");
const SourcesList = TAB_MODULES.sources.page("SourcesList");
const ComponentsList = TAB_MODULES.components.page("ComponentsList");
const SettingsTab = TAB_MODULES.settings.page("SettingsTab");
const BriefTab = TAB_MODULES.brief.page("BriefTab");
const DistributionTab = TAB_MODULES.distribution.page("DistributionTab");
const AccountsTab = TAB_MODULES.logins.page("AccountsTab");

export interface ProjectTabPanelProps {
  tab: ProjectTabId;
  detail: ProjectDetailView;
  pageKey: string;
  /** A tab saved the project; without `setup` the page refetches it. */
  onProject: (project: ProjectView, setup?: ProjectSetup) => void;
  /** Scripts were decided or changed: the review count on the tab needs a refresh. */
  onScriptsChanged: () => void;
}

function Panel({ tab, detail, pageKey, onProject, onScriptsChanged }: ProjectTabPanelProps) {
  const p = detail.project;
  switch (tab) {
    case "style":
      return <StyleTab detail={detail} pageKey={pageKey} />;
    case "instructions":
      return <InstructionsTab project={p} onSaved={onProject} />;
    case "voice":
      return <VoiceTab project={p} onSaved={(project) => onProject(project)} />;
    case "branding":
      return <BrandingTab project={p} onSaved={onProject} />;
    case "scripts":
      return <ScriptsTab project={p} onChanged={onScriptsChanged} />;
    case "voiceovers":
      return <VoiceoversList projectId={p.id} language={p.language} settings={p.settings} />;
    case "videos":
      return <VideosList projectId={p.id} />;
    case "sources":
      return <SourcesList projectId={p.id} />;
    case "components":
      return <ComponentsList projectId={p.id} />;
    case "settings":
      return <SettingsTab project={p} onSaved={onProject} />;
    case "brief":
      return <BriefTab projectId={p.id} />;
    case "distribution":
      return <DistributionTab project={p} />;
    case "logins":
      return <AccountsTab project={p} />;
  }
}

export function ProjectTabPanel(props: ProjectTabPanelProps) {
  return (
    <div role="tabpanel" id="project-tab-panel" className="projects-panel">
      <Suspense fallback={<SkeletonText lines={6} />}>
        {/* Keyed by project: going to another project starts every tab's drafts afresh. */}
        <Panel key={props.detail.project.id} {...props} />
      </Suspense>
    </div>
  );
}
