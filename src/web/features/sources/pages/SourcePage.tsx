// One source package: its id and ready requests, its facts, SOURCE.md, and its files. The version
// shown and the open file are in the URL.
import { useNavigate, useParams } from "react-router-dom";
import { when } from "../../../lib/format";
import { useAction, useUrlFields } from "../../../lib/hooks";
import { invalidate, useQuery } from "../../../lib/query";
import { Button, Card, Markdown, PageHead, QueryState, SkeletonText, buttonClass, useConfirm } from "../../../ui";
import { SOURCES_KEY, getSource, removeSource, sourceKey, sourceZipUrl } from "../api";
import { FileBrowser } from "../components/FileBrowser";
import { SourceFacts } from "../components/SourceFacts";
import { SourceSummary } from "../components/SourceSummary";
import { VersionSelect } from "../components/VersionSelect";

export function SourcePage() {
  const { id = "" } = useParams();
  // Keyed by the id: a link to another source starts afresh, so nothing of the one before is shown
  // or acted on under the new address.
  return <SourceView key={id} id={id} />;
}

function SourceView({ id }: { id: string }) {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [url, setUrl] = useUrlFields({ version: "", file: "" });
  // The previous version stays on screen while another version of this source loads.
  const detail = useQuery(sourceKey(id, url.version), () => getSource(id, url.version), { keepPreviousData: true });
  const title = detail.data?.source.title ?? "Source";
  // Sources are listed in their project's Sources tab; back goes there (Projects until it loads).
  const source = detail.data?.source;
  const back = source ? { to: `/projects/${source.projectId}/sources`, label: source.projectName } : { to: "/projects", label: "Projects" };
  const remove = useAction((sourceId: string) => removeSource(sourceId), {
    success: "Source removed",
    onSuccess: () => {
      void invalidate(SOURCES_KEY);
      navigate(back.to);
    },
  });

  return (
    <div className="page">
      <PageHead title={title} back={back} lead={detail.data?.source.summary || undefined}>
        {detail.data ? (
          <a className={buttonClass({ variant: "ghost" })} href={sourceZipUrl(detail.data.source.id, detail.data.shown.version)}>
            Download zip
          </a>
        ) : null}
      </PageHead>
      <QueryState query={detail} skeleton={<SkeletonText lines={8} />}>
        {(d) => {
          const s = d.source;
          return (
            <>
              <div className="source-top">
                <SourceSummary source={s} shown={d.shown} fileCount={d.files.length} />
                <SourceFacts detail={d} />
              </div>
              {d.versions.length > 1 ? (
                <VersionSelect
                  value={d.shown.version}
                  onChange={(v) => setUrl({ version: v === s.version ? "" : String(v), file: "" })}
                  options={d.versions.map((v) => ({ value: v.version, label: `v${v.version}, ${when(v.createdAt)}${v.note ? `: ${v.note}` : ""}` }))}
                />
              ) : d.shown.note ? (
                <p className="small muted">Note on this version: {d.shown.note}</p>
              ) : null}
              <section className="stack">
                <h2 className="h2">About this source</h2>
                <Card>
                  <Markdown text={d.shown.docs.replace(/^#\s.*\n+/, "")} />
                </Card>
              </section>
              <section className="stack">
                <h2 className="h2">Files</h2>
                <FileBrowser kind="sources" id={s.id} version={d.shown.version} files={d.files} path={url.file} onPick={(file) => setUrl({ file })} />
              </section>
              <div className="quiet-zone">
                <span className="small muted">Removing a source stops Claude from changing or rebuilding this video from its code.</span>
                <Button
                  variant="danger"
                  size="sm"
                  pending={remove.pending}
                  onClick={async () => {
                    if (
                      await confirm(
                        "Remove source",
                        `"${s.title}" leaves the list. Claude will no longer be able to change or rebuild this video from its code.`,
                      )
                    )
                      void remove.run(s.id);
                  }}
                >
                  Remove source
                </Button>
              </div>
            </>
          );
        }}
      </QueryState>
    </div>
  );
}
