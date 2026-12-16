// One component: the name Claude knows it by, Always use, the ready requests, its facts, how to use
// it, the videos that used it and its files. The version shown and the open file are in the URL.
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import type { ComponentDetailView } from "../../../../../shared/contracts/components";
import { when } from "../../../lib/format";
import { useAction, useUrlFields } from "../../../lib/hooks";
import { invalidate, useQuery } from "../../../lib/query";
import { Button, Card, Chip, Markdown, PageHead, QueryState, SkeletonText, useConfirm } from "../../../ui";
import { FileBrowser, VersionSelect } from "../../sources";
import { COMPONENTS_KEY, componentKey, getComponent, removeComponent } from "../api";
import { ComponentFacts } from "../components/ComponentFacts";
import { ComponentSummary } from "../components/ComponentSummary";
import { ComponentUsesTable } from "../components/ComponentUsesTable";
import { EditComponentDialog } from "../components/EditComponentDialog";
import { useComponentPatch } from "../hooks";

const needsOf = (d: ComponentDetailView) =>
  Array.isArray(d.shown.meta.requires)
    ? (d.shown.meta.requires as { slug?: unknown }[]).map((r) => r.slug).filter((s): s is string => typeof s === "string" && Boolean(s))
    : [];

export function ComponentPage() {
  const { id = "" } = useParams();
  // Keyed by the id: a link to another component starts afresh, so nothing of the one before is
  // shown or acted on under the new address.
  return <ComponentView key={id} id={id} />;
}

function ComponentView({ id }: { id: string }) {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [url, setUrl] = useUrlFields({ version: "", file: "" });
  // The previous version stays on screen while another version of this component loads.
  const detail = useQuery(componentKey(id, url.version), () => getComponent(id, url.version), { keepPreviousData: true });
  const patch = useComponentPatch(id, url.version);
  const [editing, setEditing] = useState(false);
  const c = detail.data?.component;
  const remove = useAction((componentId: string) => removeComponent(componentId), {
    success: "Component removed",
    onSuccess: () => {
      void invalidate(COMPONENTS_KEY);
      navigate(c ? `/projects/${c.projectId}/components` : "/projects");
    },
  });

  const setAlways = async (d: ComponentDetailView, on: boolean) => {
    const whose = d.component.projectName ?? "this project";
    if (
      on &&
      !(await confirm(
        "Always use this piece",
        `Every new video of ${whose} will use "${d.component.name}" as it is. Claude will not redraw it or swap it for something similar, and will ask you before changing how it looks.`,
        false,
      ))
    )
      return;
    await patch(d, { alwaysUse: on }, on ? "Claude will use it in every video" : "It is now optional");
  };
  const setRetired = async (d: ComponentDetailView) => {
    const retire = d.component.status === "active";
    if (
      retire &&
      !(await confirm(
        "Retire component",
        `Claude will stop offering "${d.component.name}" for new videos. Videos already made keep their copies, and you can bring it back.`,
      ))
    )
      return;
    await patch(d, { status: retire ? "retired" : "active" }, retire ? "Retired" : "Back on the shelf");
  };
  // The patch shows its own toast; this gives the button its pending state.
  const retiring = useAction(setRetired);

  return (
    <div className="page">
      <PageHead
        title={
          <>
            {c?.name ?? "Component"}
            {c?.status === "retired" ? (
              <Chip tone="soft" className="component-title-chip">
                Retired
              </Chip>
            ) : null}
          </>
        }
        documentTitle={c?.name ?? "Component"}
        back={{ to: c ? `/projects/${c.projectId}/components` : "/projects", label: `${c?.projectName ?? "Project"} components` }}
        lead={c?.summary || undefined}
      >
        {c ? (
          <Button variant="ghost" onClick={() => setEditing(true)}>
            Edit details
          </Button>
        ) : null}
      </PageHead>
      <QueryState query={detail} skeleton={<SkeletonText lines={8} />}>
        {(d) => (
          <>
            <div className="source-top">
              <ComponentSummary detail={d} onAlwaysUse={(on) => void setAlways(d, on)} />
              <ComponentFacts component={d.component} needs={needsOf(d)} />
            </div>
            {d.versions.length > 1 ? (
              <VersionSelect
                value={d.shown.version}
                onChange={(v) => setUrl({ version: v === d.component.version ? "" : String(v), file: "" })}
                options={d.versions.map((v) => ({
                  value: v.version,
                  label: `v${v.version}, ${when(v.createdAt)}${v.uses ? `, in ${v.uses} video${v.uses === 1 ? "" : "s"}` : ""}${v.note ? `: ${v.note}` : ""}`,
                }))}
              />
            ) : d.shown.note ? (
              <p className="small muted">Note on this version: {d.shown.note}</p>
            ) : null}
            <section className="stack">
              <h2 className="h2">How to use it</h2>
              <Card>
                <Markdown text={d.shown.docs.replace(/^#\s.*\n+/, "")} />
              </Card>
            </section>
            <section className="stack">
              <h2 className="h2">Videos that used it</h2>
              {d.uses.length ? (
                <ComponentUsesTable uses={d.uses} onOpen={(sourceId) => navigate(`/sources/${sourceId}`)} />
              ) : (
                <p className="muted">No saved video has used it yet.</p>
              )}
            </section>
            <section className="stack">
              <h2 className="h2">Files</h2>
              <FileBrowser
                kind="components"
                id={d.component.id}
                version={d.shown.version}
                files={d.files}
                path={url.file}
                onPick={(file) => setUrl({ file })}
              />
            </section>
            <div className="quiet-zone">
              <Button variant="ghost" size="sm" pending={retiring.pending} onClick={() => void retiring.run(d)}>
                {d.component.status === "active" ? "Retire" : "Bring back"}
              </Button>
              <Button
                variant="danger"
                size="sm"
                pending={remove.pending}
                onClick={async () => {
                  if (
                    await confirm(
                      "Remove component",
                      `"${d.component.name}" leaves the library and Claude can no longer fetch it. Videos already made keep their copies. To only stop it going into new videos, retire it instead.`,
                    )
                  )
                    void remove.run(d.component.id);
                }}
              >
                Remove component
              </Button>
            </div>
            {editing ? <EditComponentDialog component={d.component} onClose={() => setEditing(false)} onSave={(change) => patch(d, change, "Saved")} /> : null}
          </>
        )}
      </QueryState>
    </div>
  );
}
