// An open request for Claude (write N scripts, or a full run): who asked, how far it is, the prompt
// to copy again, and Cancel.
import type { RequestView, ScriptsTabView } from "../../../../../shared/contracts/scripts";
import type { ProjectView } from "../../../../../shared/contracts/projects";
import { scriptPrompt } from "../../../../../shared/domain/prompts";
import { when } from "../../../lib/format";
import { useAction } from "../../../lib/hooks";
import { setQueryData } from "../../../lib/query";
import { Button, CopyButton, useConfirm } from "../../../ui";
import { cancelScriptRequest, scriptsKey } from "../api";

export interface RequestRowProps {
  request: RequestView;
  project: Pick<ProjectView, "id" | "slug" | "name">;
}

const what = (r: RequestView) => (r.kind === "full" ? `video${r.count === 1 ? "" : "s"}, straight through` : `script${r.count === 1 ? "" : "s"}`);
const short = (text: string) => (text.length > 140 ? `${text.slice(0, 140)}…` : text);

export function RequestRow({ request: r, project }: RequestRowProps) {
  const confirm = useConfirm();
  const cancel = useAction(() => cancelScriptRequest(r.id), {
    success: "Request cancelled",
    onSuccess: (done) =>
      setQueryData<ScriptsTabView | undefined>(scriptsKey(project.id), (d) =>
        d ? { ...d, requests: d.requests.map((x) => (x.id === done.id ? done : x)) } : d,
      ),
  });
  const ask = async () => {
    if (await confirm("Cancel request", "Claude will no longer see it. Scripts already written stay.")) void cancel.run();
  };
  return (
    <div className="sc-request">
      <div className="sc-request-text">
        <strong>
          Waiting for Claude: {r.count} {what(r)}
        </strong>
        <span className="small sc-request-sub">
          {r.createdByName} asked {when(r.createdAt)}. {r.written} written so far.{r.brief ? ` “${short(r.brief)}”` : ""}
        </span>
      </div>
      <CopyButton
        text={scriptPrompt(r.kind === "full" ? "full" : "write", project.slug, project.name, { count: r.count, brief: r.brief })}
        label="Copy prompt"
      />
      <Button variant="ghost" size="sm" pending={cancel.pending} onClick={() => void ask()}>
        Cancel
      </Button>
    </div>
  );
}
