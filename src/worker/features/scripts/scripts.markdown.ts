// Scripts as the Markdown Claude reads: the script work document (get_script_work), one script
// block with its open comments, and the line that lists resolved comments.
import { SCRIPT_STATUSES, type CommentView, type RequestView, type ScriptView } from "../../../../shared/contracts/scripts";
import { SCRIPT_WRITING_SECTION, sectionBody } from "../../../../shared/domain/sections";
import type { ScriptWorkView } from "./scripts.view";

// The rule every session reads about scripts: written into get_started, every production brief
// and get_script_work.
export const SCRIPT_RULE =
  "Write scripts with `add_scripts`. By default a script arrives approved, ready for its voiceover and video; a person can still read it on the project's Scripts tab, comment or reject it. A project whose setting `requireScriptApproval` is on (Settings tab, \"Wait for approval before videos\") waits instead: its scripts arrive in review and only a person approves them. `get_script_work` says which way the project works. Start every scripting or production job with `get_script_work`: it lists what a person asked for, the comments waiting for you and the approved scripts waiting for a voice and a video. Fix a script with `revise_script` and answer each comment with `resolve_comments`. A comment that is about the channel's writing in general (or that you judge applies to every script) goes into the project instructions' `## Script writing` section with `edit_project_instructions` before you resolve it, so the next script already follows it. If a comment is unclear, answer it with a question instead of guessing. Make voiceovers and videos only from approved scripts: use the approved text word for word (add only audio tags) and pass the script id as `script_id` to `add_voiceover` and `add_video`. A request of kind \"full\" means the person approved in advance, whatever the setting; close it with `close_script_request` when the videos are registered. You never approve, reject, delete or change the status of a script on your own: a person does, or the project's setting does. Only when a person asks you to, in chat or in a request: `set_script_status` (review, changes, approved, rejected), `edit_script` (any script not yet produced; its status stays), `delete_script` (recoverable with `restore_script`), each with the person's request in their words as `reason`, which the script's history keeps. Before proposing topics, read `list_scripts` (and `list_videos`) so a channel does not repeat itself.";

export const STATUS_WORDS: Record<string, string> = {
  review: "waiting for a person",
  changes: "changes asked",
  approved: "approved, ready to produce",
  produced: "produced",
  rejected: "rejected",
};

export const commentLine = (c: CommentView) =>
  `- comment \`${c.id}\` by ${c.authorName}, ${c.createdAt.slice(0, 16).replace("T", " ")}${c.scope === "project" ? " (marked: applies to every script)" : ""}:${c.quote ? `\n  On the words: "${c.quote}"` : ""}\n  ${c.body.replace(/\n/g, "\n  ")}`;

export const scriptBlock = (s: ScriptView, comments: CommentView[], full = true) =>
  [
    `### ${s.title}`,
    `Script id \`${s.id}\`, version ${s.version}, ${s.words} words, ${STATUS_WORDS[s.status]}.${s.voiceover ? ` Voiceover \`${s.voiceover.id}\`.` : ""}${s.video ? ` Video \`${s.video.id}\`.` : ""}`,
    full ? `\`\`\`text\n${s.body}\n\`\`\`` : "",
    s.notes ? `Your notes: ${s.notes}` : "",
    comments.length ? `Open comments:\n${comments.map(commentLine).join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

/** One line of a script's history (get_script): who changed its status, edited, deleted or restored it, and what the person asked. */
export const eventLine = (e: { action: string; from_status: string; to_status: string; reason: string; actor_name: string; created_at: string }) => {
  const what =
    e.action === "status"
      ? `${STATUS_WORDS[e.from_status] ?? e.from_status} → ${STATUS_WORDS[e.to_status] ?? e.to_status}`
      : e.action === "edited"
        ? "edited it"
        : e.action === "deleted"
          ? "deleted it"
          : "restored it";
  return `- ${e.created_at.slice(0, 16).replace("T", " ")}, ${e.actor_name}: ${what}${e.reason ? `. Asked: "${e.reason}"` : ""}`;
};

/** "Resolved `cmt_a`, `cmt_b` (lesson saved to the project)." or "" when nothing was named. */
export const resolvedLine = (done: { id: string; applied: boolean }[]): string =>
  done.length ? `Resolved ${done.map((d) => `\`${d.id}\`${d.applied ? " (lesson saved to the project)" : ""}`).join(", ")}.` : "";

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function summary(w: ScriptWorkView, origin: string): string {
  const { project, scripts } = w;
  return [
    `- Project id \`${project.id}\`, language ${project.language}, target length ${w.settings.videoLengthSec} seconds.`,
    w.settings.requireScriptApproval
      ? "- Script approval: on. New scripts wait for a person to approve them before they are produced."
      : "- Script approval: off. New scripts arrive approved, ready to produce; a person may still comment on or reject one.",
    `- Scripts: ${SCRIPT_STATUSES.map((st) => `${scripts.filter((s) => s.status === st).length} ${st}`).join(", ")}.`,
    `- To do now: ${count(w.requests.length, "open request")}, ${count(w.general.length, "general note")}, ${count(w.toRevise.length, "script")} to revise, ${count(w.toProduce.length, "approved script")} to produce.`,
    origin ? `- The person reads them at ${origin}/projects/${project.id}/scripts` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function rulesSection(customInstructions: string): string {
  const rules = sectionBody(customInstructions, SCRIPT_WRITING_SECTION);
  return `## The project's script-writing rules\n\nThe \`## ${SCRIPT_WRITING_SECTION}\` section of the project instructions. Every lesson from a comment that applies beyond one script belongs here.\n\n${rules || '_Empty so far. Create it with `edit_project_instructions` (mode set_section, heading "' + SCRIPT_WRITING_SECTION + '") the first time a comment teaches something general._'}`;
}

const requestLine = (r: RequestView) =>
  `- request \`${r.id}\` from ${r.createdByName}, ${r.createdAt.slice(0, 10)}: **${r.count} ${r.kind === "full" ? `video${r.count === 1 ? "" : "s"}, straight through without review` : `script${r.count === 1 ? "" : "s"}`}**, ${r.written} written so far.${r.brief ? `\n  What they want: ${r.brief.replace(/\n/g, "\n  ")}` : ""}`;

function requestsSection(requests: RequestView[]): string {
  return `## 1. Requests from people\n\n${
    requests.length
      ? requests.map(requestLine).join("\n") +
        "\n\nWrite them with `add_scripts` and pass the request id. A `write` request closes itself when enough scripts are in. A `full` request means the person approved in advance: its scripts arrive approved whatever the project's setting, so go on to voiceover and video for each, then close it with `close_script_request`."
      : "None open."
  }`;
}

function generalSection(general: CommentView[]): string {
  return `## 2. General notes on the writing\n\n${
    general.length
      ? general.map(commentLine).join("\n") +
        `\n\nThese are about every script. Turn each into a short, checkable rule in \`## ${SCRIPT_WRITING_SECTION}\` with \`edit_project_instructions\` (merge with what is there, do not just append), check the scripts not yet produced against it, then \`resolve_comments\` with \`applied_to_project: true\` and a reply saying what rule you wrote.`
      : "None open."
  }`;
}

function reviseSection(toRevise: ScriptView[], open: CommentView[]): string {
  const byScript = (id: string) => open.filter((c) => c.scriptId === id);
  return `## 3. Scripts to revise\n\n${
    toRevise.length
      ? toRevise.map((s) => scriptBlock(s, byScript(s.id))).join("\n\n") +
        `\n\nFor each: change what the comment asks, nothing more, with \`revise_script\` and a one-line \`note\`; resolve its comments in the same call. Then ask yourself whether the comment would apply to other scripts too (wording, dialect, length, hook, facts, tone). If it would, write it into \`## ${SCRIPT_WRITING_SECTION}\` and resolve with \`applied_to_project: true\`. If a comment is unclear, do not guess: answer it with a question in \`reply\` and leave the script.`
      : "None."
  }`;
}

function produceSection(toProduce: ScriptView[]): string {
  return `## 4. Approved scripts to produce\n\n${
    toProduce.length
      ? toProduce
          .map(
            (s) =>
              `- \`${s.id}\` **${s.title}** (v${s.version}, ${s.words} words, approved by ${s.decidedBy || "a person"})${s.voiceover ? `, voiceover \`${s.voiceover.id}\` already made` : ""}`,
          )
          .join("\n") +
        "\n\nA script with an open comment is not listed here: revise it first. Read each with `get_script`. Produce them only when the person asked you to make videos in this session. Use the approved text word for word (add audio tags only), and pass the script id as `script_id` to `add_voiceover` and `add_video`: that marks it produced."
      : "None."
  }`;
}

/** The script work on a project, in the order to do it. `overrides` is the brief's "Which source wins" section. */
export function workDocument(w: ScriptWorkView, overrides: string, origin: string): string {
  const out: string[] = [`# Script work for ${w.project.name}`, summary(w, origin), SCRIPT_RULE, overrides, rulesSection(w.project.custom_instructions)];
  out.push(requestsSection(w.requests), generalSection(w.general), reviseSection(w.toRevise, w.open), produceSection(w.toProduce));
  if (w.waiting.length)
    out.push(
      `## Waiting for the person\n\n${w.waiting.map((s) => `- \`${s.id}\` ${s.title} (v${s.version})`).join("\n")}\n\nNothing to do on these until they review them.`,
    );
  return out.join("\n\n");
}
