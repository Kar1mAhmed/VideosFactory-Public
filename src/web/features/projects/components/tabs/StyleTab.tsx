// A project's Style tab: the project's own copy of its style in the style editor, with Edit with
// Claude, Save to library and Switch style.
import { Suspense, useState } from "react";
import type { ProjectDetailView } from "../../../../../../shared/contracts/projects";
import { Button, Card, EmptyState, SkeletonText } from "../../../../ui";
import { EditWithClaude, SaveToLibrary, styleEditorModule } from "../../../styles";
import { refreshProject } from "../../hooks";
import { SwitchStyleModal } from "../SwitchStyleModal";

const StyleEditor = styleEditorModule.page("StyleEditor");

export interface StyleTabProps {
  detail: ProjectDetailView;
  /** The cache key of the project page. */
  pageKey: string;
}

export function StyleTab({ detail, pageKey }: StyleTabProps) {
  const [switching, setSwitching] = useState(false);
  const { project, style } = detail;
  const modal = switching ? <SwitchStyleModal project={project} pageKey={pageKey} onClose={() => setSwitching(false)} /> : null;

  if (!style)
    return (
      <>
        <EmptyState title="This project has no style" action={<Button onClick={() => setSwitching(true)}>Pick a style</Button>} />
        {modal}
      </>
    );

  return (
    <div className="stack">
      <Card className="projects-style-card">
        <div className="min-0">
          <strong>{style.name}</strong>
          <p className="small muted">
            This project's own copy{style.origin ? `, started from ${style.origin.name} v${style.originVersion}` : ""}. Edits here affect only this project.
          </p>
        </div>
        <div className="row">
          <EditWithClaude style={{ id: style.id, name: style.name, version: style.version, project: project.name }} />
          <SaveToLibrary styleId={style.id} suggestedName={`${project.name} style`} />
          <Button variant="ghost" size="sm" onClick={() => setSwitching(true)}>
            Switch style
          </Button>
        </div>
      </Card>
      <Suspense fallback={<SkeletonText lines={8} />}>
        <StyleEditor key={style.id} styleId={style.id} onSaved={() => refreshProject(pageKey, project.id)} />
      </Suspense>
      {modal}
    </div>
  );
}
