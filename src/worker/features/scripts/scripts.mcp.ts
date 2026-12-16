// MCP tools for the script stage: Claude writes scripts, a person reviews them
// in the dashboard, Claude answers the comments and revises, and approved
// scripts go on to a voiceover and a video. Listed in mcp/registry.ts.
import { SCRIPT_STATUSES } from "../../../../shared/contracts/scripts";
import { PROJECT, S, obj } from "../../mcp/schema";
import type { Tool } from "../../mcp/types";
import { text } from "../../platform/validate";
import { findProject, overridesSection, projectOverrides } from "../projects";
import { resolveComments } from "./comments.service";
import { closeOpenRequest } from "./requests.service";
import { STATUS_WORDS, commentLine, eventLine, resolvedLine, scriptBlock, workDocument } from "./scripts.markdown";
import { addScripts, archiveScript, editScriptOnRequest, getScriptRow, listScripts, restoreScript, setScriptStatus } from "./scripts.service";
import { commentView, scriptVersionView, scriptView, scriptWorkView } from "./scripts.view";
import { getScriptDetail, reviseScript, scriptWork } from "./work.service";

export const scriptTools: Tool[] = [
  {
    name: "get_script_work",
    description:
      'Start here for any script or production job on a project. Returns, in one document: the requests a person queued from the dashboard ("write 10 scripts", "make 5 videos without asking me"), the general notes on the writing, every script a person asked to change with its comments and full text, the approved scripts waiting for a voiceover and video, and the project\'s current script-writing rules.',
    inputSchema: obj({ project: PROJECT }, ["project"]),
    run: async (env, a, actor) => {
      const work = await scriptWork(env, a.project);
      return workDocument(scriptWorkView(work), overridesSection(await projectOverrides(env, work.project)), actor.origin ?? "");
    },
  },
  {
    name: "list_scripts",
    description:
      "The scripts of a project, newest first, with status, version, length and open comments. Read it before proposing topics so a channel does not repeat itself.",
    inputSchema: obj({ project: PROJECT, status: { type: "string", enum: [...SCRIPT_STATUSES] } }, ["project"]),
    run: async (env, a) => {
      const project = await findProject(env, a.project);
      const list = (await listScripts(env, project.id, text(a.status, 20) || undefined)).map(scriptView);
      if (!list.length) return a.status ? `No ${String(a.status)} scripts in ${project.name}.` : `${project.name} has no scripts yet.`;
      return `${list.length} script${list.length === 1 ? "" : "s"} in ${project.name}.\n\n${list
        .map(
          (s) =>
            `- \`${s.id}\` **${s.title}**: ${STATUS_WORDS[s.status]}, v${s.version}, ${s.words} words${s.openComments ? `, ${s.openComments} open comment${s.openComments === 1 ? "" : "s"}` : ""}, ${s.createdAt.slice(0, 10)}. ${s.body.replace(/\s+/g, " ").slice(0, 120)}${s.body.length > 120 ? "…" : ""}`,
        )
        .join("\n")}`;
    },
  },
  {
    name: "get_script",
    description:
      "One script in full: its text, your notes, status, its history (status changes, edits on request, deletes, restores: who and why), every comment (open and resolved, with replies) and the earlier versions of its text.",
    inputSchema: obj({ script: S("Script id") }, ["script"]),
    run: async (env, a) => {
      const detail = await getScriptDetail(env, text(a.script, 60));
      const s = scriptView(detail.script);
      const comments = detail.comments.map(commentView);
      const versions = detail.versions.map(scriptVersionView);
      const open = comments.filter((c) => c.status === "open");
      const done = comments.filter((c) => c.status === "resolved");
      return [
        scriptBlock(s, open),
        `Project ${s.projectName} (\`${s.projectId}\`). Written ${s.createdAt.slice(0, 10)} by ${s.createdByName ?? "unknown"}.${s.decidedBy ? ` ${s.status === "rejected" ? "Rejected" : "Approved"} by ${s.decidedBy}.` : ""}`,
        detail.events.length ? `History:\n${detail.events.map(eventLine).join("\n")}` : "",
        done.length ? `Resolved comments:\n${done.map((c) => `${commentLine(c)}\n  Reply (${c.resolvedBy}): ${c.reply || "none"}`).join("\n")}` : "",
        versions.length > 1
          ? `Earlier versions:\n${versions
              .slice(1)
              .map((v) => `- v${v.version} by ${v.byName}, ${v.at.slice(0, 16).replace("T", " ")}: ${v.note}\n\`\`\`text\n${v.body}\n\`\`\``)
              .join("\n")}`
          : "",
      ]
        .filter(Boolean)
        .join("\n\n");
    },
  },
  {
    name: "add_scripts",
    description:
      "Save new scripts for a project, one or many at once. They appear on the project's Scripts tab, approved and ready to produce, or waiting for a person's review when the project's setting requireScriptApproval is on. Write the spoken text only, clean, without audio tags (tags are added at the voiceover step). Read `get_script_work` first so you follow the project's script-writing rules and do not repeat a topic.",
    inputSchema: obj(
      {
        project: PROJECT,
        request: S("The request id from get_script_work, when writing for one"),
        scripts: {
          type: "array",
          minItems: 1,
          maxItems: 30,
          items: obj(
            {
              title: S("Working title"),
              body: S("The spoken script, in the project's language and dialect"),
              notes: S("For the reviewer: the angle, the sources of the facts, anything to check. Short."),
            },
            ["title", "body"],
          ),
        },
      },
      ["project", "scripts"],
    ),
    run: async (env, a, actor) => {
      const { project, scripts, request, requestClosed } = await addScripts(
        env,
        { project: a.project, items: a.scripts, requestId: text(a.request, 60) || undefined },
        actor,
      );
      const closed = !request
        ? ""
        : requestClosed
          ? ` Request \`${request.id}\` is complete and closed.`
          : ` Request \`${request.id}\`: ${request.written} of ${request.count} written.`;
      const auto = scripts[0]?.status === "approved";
      const how = !auto
        ? ", waiting for review (this project waits for a person's approval)"
        : request?.kind === "full"
          ? ", approved in advance by the request: go on to voiceover and video"
          : ", approved: the project does not wait for a review, so they are ready for a voiceover and video";
      return `Saved ${scripts.length} script${scripts.length === 1 ? "" : "s"} for ${project.name}${how}.${closed}\n\n${scripts.map((s) => `- \`${s.id}\` ${s.title}`).join("\n")}${actor.origin ? `\n\nTell the person they can read them at ${actor.origin}/projects/${project.id}/scripts` : ""}`;
    },
  },
  {
    name: "revise_script",
    description:
      "Save a new version of a script after a person's comments, and resolve those comments in the same call. Pass only what changes. The script goes back to the person for review. A produced script cannot change. Resolve every comment you acted on, with a reply that says what you did.",
    inputSchema: obj(
      {
        script: S("Script id"),
        title: S("New title"),
        body: S("The whole new text of the script"),
        notes: S("New notes for the reviewer. Replaces the old notes."),
        note: S("What this version changed, one line"),
        resolve: {
          type: "array",
          description: "Comments this revision answers",
          items: obj(
            {
              comment: S("Comment id"),
              reply: S("What you did, one or two sentences, in the person's language"),
              applied_to_project: { type: "boolean", description: "True if you also wrote the lesson into the project's script-writing rules" },
            },
            ["comment", "reply"],
          ),
        },
      },
      ["script", "note"],
    ),
    run: async (env, a, actor) => {
      const {
        row,
        resolved,
        stillOpen: left,
      } = await reviseScript(env, { id: text(a.script, 60), title: a.title, body: a.body, notes: a.notes, note: a.note, resolve: a.resolve }, actor);
      return `Saved \`${row.id}\` as version ${row.version}, now ${STATUS_WORDS[row.status]}. ${resolvedLine(resolved)}${left ? ` ${left} comment${left === 1 ? " is" : "s are"} still open on it.` : ""}`;
    },
  },
  {
    name: "edit_script",
    description:
      "Only when a person asks you to change a script: edit its title, text or notes whatever its status (approved included), and the status stays as it is. Not for answering comments (use `revise_script`). A produced script cannot change: write a new one. A new title or text is a new version; the person's request goes into the script's history.",
    inputSchema: obj(
      {
        script: S("Script id"),
        title: S("New title"),
        body: S("The whole new text of the script"),
        notes: S("New notes. Replaces the old notes."),
        note: S("What this version changed, one line"),
        reason: S("What the person asked for, in their words"),
      },
      ["script", "reason"],
    ),
    run: async (env, a, actor) => {
      const { row, changed } = await editScriptOnRequest(
        env,
        {
          id: text(a.script, 60),
          changes: { title: a.title, body: a.body, notes: a.notes, note: text(a.note, 300) || "Edited at a person's request" },
          reason: a.reason,
        },
        actor,
      );
      if (!changed) return `Nothing changed in \`${row.id}\`: send the new title, text or notes.`;
      return `Saved \`${row.id}\` as version ${row.version}, still ${STATUS_WORDS[row.status]}.`;
    },
  },
  {
    name: "set_script_status",
    description:
      "Only when a person asks you to: move a script to review, changes, approved or rejected (for example to approve scripts they read in chat, or to put back a script approved by mistake). Never decide it yourself. Produced follows the videos: a script becomes produced when a video is registered with it, and leaves produced only once that video is removed. The change, with who made it and the person's request, goes into the script's history and the activity feed.",
    inputSchema: obj(
      {
        script: S("Script id"),
        status: { type: "string", enum: ["review", "changes", "approved", "rejected", "produced"] },
        reason: S("What the person asked for, in their words"),
      },
      ["script", "status", "reason"],
    ),
    run: async (env, a, actor) => {
      const before = await getScriptRow(env, text(a.script, 60));
      const row = await setScriptStatus(env, { id: before.id, status: a.status, reason: a.reason }, actor);
      if (row.status === before.status) return `\`${row.id}\` is already ${STATUS_WORDS[row.status]}.`;
      return `\`${row.id}\` ${row.title}: ${STATUS_WORDS[before.status]} → ${STATUS_WORDS[row.status]}.`;
    },
  },
  {
    name: "delete_script",
    description:
      "Only when a person asks you to: delete a script, for example a duplicate. It leaves the Scripts tab and every list, and can be brought back with `restore_script` (keep the id). Voiceovers and videos made from it stay. The person's request goes into the script's history and the activity feed.",
    inputSchema: obj({ script: S("Script id"), reason: S("What the person asked for, in their words") }, ["script", "reason"]),
    run: async (env, a, actor) => {
      const row = await archiveScript(env, { id: text(a.script, 60), reason: a.reason }, actor);
      const made = row.video_id || row.voiceover_id ? " The voiceover and video made from it stay." : "";
      return `Deleted \`${row.id}\` ${row.title} (was ${STATUS_WORDS[row.status]}).${made} To bring it back: restore_script with this id.`;
    },
  },
  {
    name: "restore_script",
    description: "Only when a person asks you to: bring back a script deleted with `delete_script` or from the dashboard, with the status it had.",
    inputSchema: obj({ script: S("Script id"), reason: S("What the person asked for, in their words") }, ["script", "reason"]),
    run: async (env, a, actor) => {
      const row = await restoreScript(env, { id: text(a.script, 60), reason: a.reason }, actor);
      return `Restored \`${row.id}\` ${row.title}, ${STATUS_WORDS[row.status]}.`;
    },
  },
  {
    name: "resolve_comments",
    description:
      "Answer and close comments without changing a script's text: a general note you turned into a project rule, a question you answered, or a comment that needed no change. Set `applied_to_project` when the lesson is now in the project's `## Script writing` rules.",
    inputSchema: obj(
      {
        comments: {
          type: "array",
          minItems: 1,
          items: obj({ comment: S("Comment id"), reply: S("What you did, in the person's language"), applied_to_project: { type: "boolean" } }, [
            "comment",
            "reply",
          ]),
        },
      },
      ["comments"],
    ),
    run: async (env, a, actor) => resolvedLine(await resolveComments(env, { list: a.comments }, actor)),
  },
  {
    name: "close_script_request",
    description: "Close a request from the dashboard when it is done (for a `full` request: after the videos are registered), or say why it cannot be done.",
    inputSchema: obj(
      { request: S("Request id"), status: { type: "string", enum: ["done", "cancelled"] }, result: S("One line for the person: what was made, or why not") },
      ["request", "result"],
    ),
    run: async (env, a, actor) => {
      const { row, closed } = await closeOpenRequest(
        env,
        { id: text(a.request, 60), status: a.status === "cancelled" ? "cancelled" : "done", result: a.result },
        actor,
      );
      if (!closed) return `Request \`${row.id}\` is already ${row.status}.`;
      return `Request \`${closed.id}\` is ${closed.status}.`;
    },
  },
];
