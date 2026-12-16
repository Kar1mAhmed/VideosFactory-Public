// "How scripts are written here": the project's script-writing rules (from its instructions) and
// the notes a person leaves for every script. Opens by itself while notes wait for Claude.
import { useState } from "react";
import { Link } from "react-router-dom";
import type { CommentView } from "../../../../../shared/contracts/scripts";
import type { ProjectView } from "../../../../../shared/contracts/projects";
import { SCRIPT_WRITING_SECTION, sectionBody } from "../../../../../shared/domain/sections";
import { Button, Disclosure, Markdown } from "../../../ui";
import { CommentBox } from "./CommentBox";
import { CommentItem } from "./CommentItem";

export interface GeneralNotesProps {
  project: Pick<ProjectView, "id" | "customInstructions">;
  comments: CommentView[];
}

export function GeneralNotes({ project, comments }: GeneralNotesProps) {
  const rules = sectionBody(project.customInstructions, SCRIPT_WRITING_SECTION);
  const open = comments.filter((c) => c.status === "open");
  const shown = [...open, ...comments.filter((c) => c.status === "resolved").slice(-5)];
  const [expanded, setExpanded] = useState(false);
  return (
    <Disclosure
      className="sc-general"
      defaultOpen={open.length > 0}
      summary={
        <>
          <span className="h3">How scripts are written here</span>
          <span className="small muted">
            {rules ? "Claude's script-writing rules" : "No script-writing rules yet"} ·{" "}
            {open.length ? `${open.length} note${open.length === 1 ? "" : "s"} waiting for Claude` : "notes for every script"}
          </span>
        </>
      }
    >
      <p className="small muted prose">
        A note here is about every script, not one: the dialect, the length, how hooks work, words to avoid. Claude writes each note into the project
        instructions' "{SCRIPT_WRITING_SECTION}" section and follows it from then on. A comment on a single script that Claude judges to be general ends up
        there too.
      </p>
      {rules ? (
        <div className="sc-rules">
          <div className="row between">
            <span className="label">Script-writing rules</span>
            <Link className="small" to={`/projects/${project.id}/instructions`}>
              Edit in Instructions
            </Link>
          </div>
          <div className={expanded ? "" : "sc-clamp"}>
            <Markdown text={rules} />
          </div>
          <Button variant="soft" size="sm" className="self-start" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? "Show less" : "Show all"}
          </Button>
        </div>
      ) : null}
      {shown.length ? (
        <ul className="sc-comments">
          {shown.map((c) => (
            <CommentItem key={c.id} projectId={project.id} comment={c} />
          ))}
        </ul>
      ) : null}
      <CommentBox projectId={project.id} placeholder="A note for every script, e.g. Use Egyptian words, never formal Arabic. Open with a question." />
    </Disclosure>
  );
}
