// One style's page: the editor, Edit with Claude, and (for a library style) removing it. The
// header reads the same cached query as the editor. A creator opening a team style sees it read-only.
import { useParams } from "react-router-dom";
import { useAuth } from "../../auth";
import { useQuery } from "../../../lib/query";
import { PageHead } from "../../../ui";
import { getStyle, styleKey } from "../api";
import { EditWithClaude } from "../components/EditWithClaude";
import { RemoveFromLibrary } from "../components/RemoveFromLibrary";
import { StyleEditor } from "../components/StyleEditor";

export function StylePage() {
  const { id = "" } = useParams();
  const { data } = useQuery(styleKey(id), () => getStyle(id));
  const style = data?.style;
  const project = style?.project;
  const { user } = useAuth();
  // The team's library styles are shared with creators to read and start from, not to change.
  const readOnly = user.kind === "creator" && style?.scope === "library" && style.ownerId !== user.id;

  return (
    <div className="page">
      <PageHead
        title={style?.name ?? "Style"}
        lead={
          style
            ? readOnly
              ? "A team style, shared with you. Start a project from it, or copy it into your own styles with New style on the Styles page."
              : project
                ? `The private style of the project ${project.name}.`
                : "A library style. Projects that already use it keep their own copy; new projects get this version."
            : undefined
        }
        back={project ? { to: `/projects/${project.id}`, label: "Back to the project" } : { to: "/styles", label: "Back to styles" }}
      >
        {style && !readOnly ? (
          <EditWithClaude variant="primary" style={{ id: style.id, name: style.name, version: style.currentVersion, project: project?.name ?? null }} />
        ) : null}
      </PageHead>
      <StyleEditor key={id} styleId={id} readOnly={readOnly} />
      {style && !project && !readOnly ? <RemoveFromLibrary style={style} /> : null}
    </div>
  );
}
