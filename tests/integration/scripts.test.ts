import { beforeAll, describe, expect, it } from "vitest";
import { signIn } from "../helpers/auth";
import { api, apiOk, arr, obj, str } from "../helpers/http";
import { idsIn, mcpCall, mcpOk } from "../helpers/mcp";
import { seedProject } from "../helpers/seed";
import { stable, stableText } from "../helpers/stable";

let member = "";

// Most tests here go through the review flow, so their projects wait for a person's approval.
// A project's default (no approval: scripts arrive approved) has its own test below.
const WAITS = { settings: { requireScriptApproval: true } };

beforeAll(async () => {
  await signIn("admin");
  member = await signIn("member");
});

async function writeScripts(projectId: string, count = 1, request?: string): Promise<string[]> {
  const scripts = Array.from({ length: count }, (_, i) => ({
    title: `Script ${i + 1}`,
    body: `Did you know that octopuses have three hearts? Fact number ${i + 1}.`,
    notes: "Check the heart count.",
  }));
  const text = await mcpOk("add_scripts", { project: projectId, scripts, ...(request ? { request } : {}) });
  return idsIn(text, "scr");
}

describe("writing scripts through MCP", () => {
  it("saves scripts for review and says where to review them", async () => {
    const project = await seedProject({ name: "Script project", ...WAITS });
    const text = await mcpOk("add_scripts", {
      project: str(project.id),
      scripts: [{ title: "Octopus hearts", body: "Octopuses have three hearts.", notes: "Source: a book." }],
    });
    expect(stableText(text)).toMatchInlineSnapshot(`
      "Saved 1 script for Script project, waiting for review (this project waits for a person's approval).

      - \`<scr-id>\` Octopus hearts

      Tell the person they can read them at https://videos.test/projects/<prj-id>/scripts"
    `);

    const tab = await apiOk("GET", `/api/projects/${str(project.id)}/scripts`, { cookie: member });
    expect(Object.keys(tab).sort()).toEqual(["comments", "requests", "scripts"]);
    expect(stable(arr(tab.scripts)[0])).toMatchInlineSnapshot(`
      {
        "body": "Octopuses have three hearts.",
        "comments": 0,
        "createdAt": "<time>",
        "createdByName": "Claude (Test session)",
        "decidedAt": null,
        "decidedBy": "",
        "id": "<scr-id>",
        "notes": "Source: a book.",
        "openComments": 0,
        "projectId": "<prj-id>",
        "projectName": "Script project",
        "requestId": null,
        "status": "review",
        "title": "Octopus hearts",
        "updatedAt": "<time>",
        "version": 1,
        "video": null,
        "voiceover": null,
        "words": 4,
      }
    `);
  });

  it("approves scripts on arrival on a project that does not wait for approval (the default)", async () => {
    const project = await seedProject({ name: "No approval project" });
    expect(obj(project.settings).requireScriptApproval).toBe(false);
    const text = await mcpOk("add_scripts", { project: str(project.id), scripts: [{ title: "Octopus hearts", body: "Octopuses have three hearts." }] });
    expect(stableText(text)).toMatchInlineSnapshot(`
      "Saved 1 script for No approval project, approved: the project does not wait for a review, so they are ready for a voiceover and video.

      - \`<scr-id>\` Octopus hearts

      Tell the person they can read them at https://videos.test/projects/<prj-id>/scripts"
    `);
    const [script] = arr((await apiOk("GET", `/api/projects/${str(project.id)}/scripts`, { cookie: member })).scripts);
    expect(obj(script)).toMatchObject({ status: "approved", decidedBy: "Auto: the project does not wait for approval" });
    expect(obj(script).decidedAt).toBeTruthy();

    // A person's comment holds it back from production until Claude revises it; the revision stays approved.
    const id = str(obj(script).id);
    await apiOk("POST", `/api/projects/${str(project.id)}/comments`, { cookie: member, body: { scriptId: id, body: "Name the hearts." } });
    expect(await mcpOk("get_script_work", { project: str(project.id) })).toContain("- Script approval: off.");
    expect(await mcpOk("get_script_work", { project: str(project.id) })).toContain("## 4. Approved scripts to produce\n\nNone.");
    await mcpOk("revise_script", { script: id, body: "Octopuses have two gill hearts and one body heart." });
    expect(obj(arr((await apiOk("GET", `/api/projects/${str(project.id)}/scripts`, { cookie: member })).scripts)[0]).status).toBe("approved");
  });

  it("refuses a script without text or title, and an unknown project", async () => {
    const project = await seedProject(WAITS);
    expect(await mcpCall("add_scripts", { project: str(project.id), scripts: [{ title: "No body", body: "" }] })).toMatchObject({
      isError: true,
      text: 'Script 1 ("No body") has no text.',
    });
    expect(await mcpCall("add_scripts", { project: str(project.id), scripts: [] })).toMatchObject({ isError: true, text: "Send at least one script." });
    // An item that is not an object is a script without a title: the normal refusal, not a server error.
    expect(await mcpCall("add_scripts", { project: str(project.id), scripts: [null] })).toMatchObject({ isError: true, text: "Script 1 has no title." });
    const unknown = await mcpCall("add_scripts", { project: "no-such-project-anywhere", scripts: [{ title: "x", body: "y" }] });
    expect(unknown.isError).toBe(true);
  });

  it("lists and reads scripts as Markdown", async () => {
    const project = await seedProject({ name: "Listing scripts", ...WAITS });
    const [id] = await writeScripts(str(project.id));
    expect(stableText(await mcpOk("list_scripts", { project: str(project.id) }))).toMatchInlineSnapshot(`
      "1 script in Listing scripts.

      - \`<scr-id>\` **Script 1**: waiting for a person, v1, 11 words, <date>. Did you know that octopuses have three hearts? Fact number 1."
    `);
    expect(stableText(await mcpOk("get_script", { script: id }))).toMatchInlineSnapshot(`
      "### Script 1

      Script id \`<scr-id>\`, version 1, 11 words, waiting for a person.

      \`\`\`text
      Did you know that octopuses have three hearts? Fact number 1.
      \`\`\`

      Your notes: Check the heart count.

      Project Listing scripts (\`<prj-id>\`). Written <date> by Claude (Test session)."
    `);
    expect(await mcpOk("list_scripts", { project: str(project.id), status: "approved" })).toBe("No approved scripts in Listing scripts.");
  });
});

describe("reviewing scripts", () => {
  it("a person's comment asks for changes; Claude revises and resolves it", async () => {
    const project = await seedProject({ name: "Review project", ...WAITS });
    const projectId = str(project.id);
    const [id] = await writeScripts(projectId);

    const comment = obj(
      (await apiOk("POST", `/api/projects/${projectId}/comments`, { cookie: member, body: { scriptId: id, quote: "three hearts", body: "Say which hearts." } }))
        .comment,
    );
    expect(stable(comment)).toMatchInlineSnapshot(`
      {
        "appliedToProject": false,
        "authorKind": "user",
        "authorName": "Max Member",
        "body": "Say which hearts.",
        "createdAt": "<time>",
        "id": "<cmt-id>",
        "projectId": "<prj-id>",
        "quote": "three hearts",
        "reply": "",
        "resolvedAt": null,
        "resolvedBy": "",
        "scope": "script",
        "scriptId": "<scr-id>",
        "scriptTitle": "Script 1",
        "status": "open",
      }
    `);
    const tab = await apiOk("GET", `/api/projects/${projectId}/scripts`, { cookie: member });
    expect(obj(arr(tab.scripts)[0]).status).toBe("changes");

    await expect(stableText(await mcpOk("get_script_work", { project: projectId }))).toMatchFileSnapshot("__snapshots__/get_script_work.md");

    const revised = await mcpOk("revise_script", {
      script: id,
      body: "Octopuses have two gill hearts and one body heart.",
      note: "Named the hearts",
      resolve: [{ comment: str(comment.id), reply: "Named all three." }],
    });
    expect(stableText(revised)).toMatchInlineSnapshot(`"Saved \`<scr-id>\` as version 2, now waiting for a person. Resolved \`<cmt-id>\`."`);

    const versions = arr((await apiOk("GET", `/api/scripts/${id}/versions`, { cookie: member })).versions);
    expect(versions).toHaveLength(2);
    expect(stable(versions[0])).toMatchInlineSnapshot(`
      {
        "at": "<time>",
        "body": "Octopuses have two gill hearts and one body heart.",
        "byKind": "claude",
        "byName": "Claude (Test session)",
        "note": "Named the hearts",
        "title": "Script 1",
        "version": 2,
      }
    `);
  });

  it("only a person approves; approved scripts are listed to produce", async () => {
    const project = await seedProject(WAITS);
    const [id] = await writeScripts(str(project.id));
    const approved = obj((await apiOk("POST", `/api/scripts/${id}/status`, { cookie: member, body: { status: "approved" } })).script);
    expect(approved).toMatchObject({ status: "approved", decidedBy: "Max Member" });
    const bad = await api("POST", `/api/scripts/${id}/status`, { cookie: member, body: { status: "done" } });
    expect(bad.status).toBe(400);
    expect(bad.json).toEqual({ error: "Status must be one of: review, changes, approved, produced, rejected." });
    expect(await mcpOk("get_script_work", { project: str(project.id) })).toContain("## 4. Approved scripts to produce\n\n- `" + id + "` **Script 1**");
  });

  it("a person edits a script's text (new version), and the edit shows in the versions", async () => {
    const project = await seedProject(WAITS);
    const [id] = await writeScripts(str(project.id));
    const edited = obj((await apiOk("PATCH", `/api/scripts/${id}`, { cookie: member, body: { body: "A shorter text.", note: "Trimmed" } })).script);
    expect(edited).toMatchObject({ version: 2, body: "A shorter text." });
    const empty = await api("PATCH", `/api/scripts/${id}`, { cookie: member, body: { body: "   " } });
    expect(empty.status).toBe(400);
    expect(empty.json).toEqual({ error: "A script cannot be empty." });
  });

  it("general notes, resolve, reopen and delete comments", async () => {
    const project = await seedProject(WAITS);
    const projectId = str(project.id);
    const note = obj((await apiOk("POST", `/api/projects/${projectId}/comments`, { cookie: member, body: { body: "Always end with a question." } })).comment);
    expect(note).toMatchObject({ scope: "project", scriptId: null, status: "open" });
    expect((await api("POST", `/api/projects/${projectId}/comments`, { cookie: member, body: { body: "" } })).json).toEqual({
      error: "Write the comment first.",
    });

    const resolvedByClaude = await mcpOk("resolve_comments", { comments: [{ comment: str(note.id), reply: "Added to the rules.", applied_to_project: true }] });
    expect(stableText(resolvedByClaude)).toMatchInlineSnapshot(`"Resolved \`<cmt-id>\` (lesson saved to the project)."`);
    expect(await mcpCall("resolve_comments", { comments: [] })).toMatchObject({ isError: true, text: "Name at least one comment." });
    // An item that is not an object names no comment: the normal refusal, not a server error.
    expect(await mcpCall("resolve_comments", { comments: [null] })).toMatchObject({ isError: true, text: 'No comment with the id "".' });

    const reopened = obj((await apiOk("POST", `/api/comments/${str(note.id)}/reopen`, { cookie: member })).comment);
    expect(reopened.status).toBe("open");
    const resolved = obj((await apiOk("POST", `/api/comments/${str(note.id)}/resolve`, { cookie: member })).comment);
    expect(resolved.status).toBe("resolved");

    const admin = await signIn("admin");
    const notTheirs = await api("DELETE", `/api/comments/${str(note.id)}`, { cookie: admin });
    expect(notTheirs.status).toBe(403);
    expect(notTheirs.json).toEqual({ error: "Only the person who wrote a comment can delete it." });
    expect(await apiOk("DELETE", `/api/comments/${str(note.id)}`, { cookie: member })).toEqual({ ok: true });
  });

  it("archives a script", async () => {
    const project = await seedProject(WAITS);
    const [id] = await writeScripts(str(project.id));
    expect(await apiOk("DELETE", `/api/scripts/${id}`, { cookie: member })).toEqual({ ok: true });
    const tab = await apiOk("GET", `/api/projects/${str(project.id)}/scripts`, { cookie: member });
    expect(arr(tab.scripts)).toHaveLength(0);
    expect(await mcpCall("get_script", { script: "scr_doesnotexist00" })).toMatchObject({
      isError: true,
      text: 'No script with the id "scr_doesnotexist00". Use list_scripts or get_script_work to find it.',
    });
  });
});

describe("changing scripts when a person asks Claude to", () => {
  const ASKED = "Karim: approve the octopus script, I read it in chat";

  it("Claude changes a script's status only with the person's request, kept in its history", async () => {
    const project = await seedProject(WAITS);
    const [id] = await writeScripts(str(project.id));
    expect(await mcpCall("set_script_status", { script: id, status: "approved" })).toMatchObject({
      isError: true,
      text: "Say in `reason` what the person asked for, in their words. You change a script's status, edit it outside a revision or delete it only when a person asks you to.",
    });
    expect(stableText(await mcpOk("set_script_status", { script: id, status: "approved", reason: ASKED }))).toBe(
      "`<scr-id>` Script 1: waiting for a person → approved, ready to produce.",
    );
    expect(await mcpOk("set_script_status", { script: id, status: "approved", reason: ASKED })).toBe(`\`${id}\` is already approved, ready to produce.`);
    const [row] = arr((await apiOk("GET", `/api/projects/${str(project.id)}/scripts`, { cookie: member })).scripts);
    expect(obj(row)).toMatchObject({ status: "approved", decidedBy: "Claude (Test session)" });

    // Back to review: the "approved by mistake" case.
    await mcpOk("set_script_status", { script: id, status: "review", reason: "Put it back, I approved it by mistake" });
    expect(await mcpCall("set_script_status", { script: id, status: "produced", reason: ASKED })).toMatchObject({
      isError: true,
      text: "A script becomes produced when a video is registered with it (add_video with its script_id); it cannot be set to produced by hand.",
    });
    expect(stableText(await mcpOk("get_script", { script: id }))).toContain(
      'History:\n- <time>, Claude (Test session): waiting for a person → approved, ready to produce. Asked: "Karim: approve the octopus script, I read it in chat"\n- <time>, Claude (Test session): approved, ready to produce → waiting for a person. Asked: "Put it back, I approved it by mistake"',
    );
    const feed = await mcpOk("get_activity", { project: str(project.id) });
    expect(feed).toContain(`Marked the script Script 1 as approved (asked: ${ASKED})`);
  });

  it("a person's status change from the dashboard is kept in the history too, without a reason", async () => {
    const project = await seedProject(WAITS);
    const [id] = await writeScripts(str(project.id));
    await apiOk("POST", `/api/scripts/${id}/status`, { cookie: member, body: { status: "rejected" } });
    expect(stableText(await mcpOk("get_script", { script: id }))).toContain("History:\n- <time>, Max Member: waiting for a person → rejected");
  });

  it("Claude edits an approved script at a person's request, and it stays approved", async () => {
    const project = await seedProject({ name: "Edit on request" });
    const [id] = await writeScripts(str(project.id));
    expect(await mcpCall("edit_script", { script: id, body: "New text." })).toMatchObject({ isError: true });
    expect(stableText(await mcpOk("edit_script", { script: id, body: "Octopuses have three hearts and blue blood.", reason: "Add the blue blood" }))).toBe(
      "Saved `<scr-id>` as version 2, still approved, ready to produce.",
    );
    expect(await mcpOk("edit_script", { script: id, body: "Octopuses have three hearts and blue blood.", reason: "Again" })).toBe(
      `Nothing changed in \`${id}\`: send the new title, text or notes.`,
    );
    const versions = arr((await apiOk("GET", `/api/scripts/${id}/versions`, { cookie: member })).versions);
    expect(obj(versions[0])).toMatchObject({ version: 2, note: "Edited at a person's request", byName: "Claude (Test session)" });
    expect(await mcpOk("get_script", { script: id })).toContain('Claude (Test session): edited it. Asked: "Add the blue blood"');
  });

  it("Claude deletes a script at a person's request and brings it back", async () => {
    const project = await seedProject(WAITS);
    const [id, other] = await writeScripts(str(project.id), 2);
    expect(await mcpCall("delete_script", { script: id })).toMatchObject({ isError: true });
    expect(stableText(await mcpOk("delete_script", { script: id, reason: "Delete the duplicate" }))).toBe(
      "Deleted `<scr-id>` Script 1 (was waiting for a person). To bring it back: restore_script with this id.",
    );
    expect(arr((await apiOk("GET", `/api/projects/${str(project.id)}/scripts`, { cookie: member })).scripts).map((s) => obj(s).id)).toEqual([other]);
    expect(await mcpOk("list_scripts", { project: str(project.id) })).not.toContain(id);
    expect(await mcpCall("get_script", { script: id })).toMatchObject({ isError: true });
    expect(await mcpCall("set_script_status", { script: id, status: "approved", reason: "x" })).toMatchObject({ isError: true });

    expect(await mcpCall("restore_script", { script: other, reason: "Bring it back" })).toMatchObject({
      isError: true,
      text: `The script \`${other}\` is not deleted.`,
    });
    expect(await mcpCall("restore_script", { script: "scr_nothinghere00", reason: "x" })).toMatchObject({
      isError: true,
      text: 'No deleted script with the id "scr_nothinghere00".',
    });
    expect(stableText(await mcpOk("restore_script", { script: id, reason: "Bring it back" }))).toBe("Restored `<scr-id>` Script 1, waiting for a person.");
    expect(arr((await apiOk("GET", `/api/projects/${str(project.id)}/scripts`, { cookie: member })).scripts)).toHaveLength(2);
    expect(await mcpOk("get_script", { script: id })).toContain('deleted it. Asked: "Delete the duplicate"');
    expect(await mcpOk("get_activity", { project: str(project.id) })).toContain("Restored the script Script 1 (asked: Bring it back)");
  });
});

describe("script requests", () => {
  it("a write request closes itself when enough scripts are written", async () => {
    const project = await seedProject(WAITS);
    const projectId = str(project.id);
    const request = obj(
      (
        await apiOk("POST", `/api/projects/${projectId}/script-requests`, {
          cookie: member,
          body: { kind: "write", count: 2, brief: "Two facts about octopuses" },
        })
      ).request,
    );
    expect(stable(request)).toMatchInlineSnapshot(`
      {
        "brief": "Two facts about octopuses",
        "closedAt": null,
        "count": 2,
        "createdAt": "<time>",
        "createdByName": "Max Member",
        "id": "<req-id>",
        "kind": "write",
        "projectId": "<prj-id>",
        "result": "",
        "status": "open",
        "written": 0,
      }
    `);
    const first = await mcpOk("add_scripts", { project: projectId, request: str(request.id), scripts: [{ title: "One", body: "One." }] });
    expect(first).toContain(`Request \`${str(request.id)}\`: 1 of 2 written.`);
    const second = await mcpOk("add_scripts", { project: projectId, request: str(request.id), scripts: [{ title: "Two", body: "Two." }] });
    expect(second).toContain(`Request \`${str(request.id)}\` is complete and closed.`);
    const closed = await mcpCall("add_scripts", { project: projectId, request: str(request.id), scripts: [{ title: "Three", body: "Three." }] });
    expect(closed).toMatchObject({ isError: true, text: "That request is already closed." });
  });

  it("a full request's scripts arrive approved; Claude closes it; a person can cancel one", async () => {
    const project = await seedProject(WAITS);
    const projectId = str(project.id);
    const full = obj((await apiOk("POST", `/api/projects/${projectId}/script-requests`, { cookie: member, body: { kind: "full", count: 1 } })).request);
    const text = await mcpOk("add_scripts", { project: projectId, request: str(full.id), scripts: [{ title: "Auto", body: "Approved in advance." }] });
    expect(text).toContain("approved in advance by the request: go on to voiceover and video");
    expect(await mcpOk("close_script_request", { request: str(full.id), result: "One video made" })).toBe(`Request \`${str(full.id)}\` is done.`);
    expect(await mcpOk("close_script_request", { request: str(full.id), result: "again" })).toBe(`Request \`${str(full.id)}\` is already done.`);

    const other = obj((await apiOk("POST", `/api/projects/${projectId}/script-requests`, { cookie: member, body: { count: 3 } })).request);
    const cancelled = obj((await apiOk("POST", `/api/script-requests/${str(other.id)}/cancel`, { cookie: member })).request);
    expect(cancelled).toMatchObject({ status: "cancelled", result: "Cancelled by Max Member" });
    expect((await api("POST", `/api/projects/${projectId}/script-requests`, { cookie: member, body: { count: 0 } })).json).toEqual({
      error: "Ask for between 1 and 30 scripts.",
    });
  });
});
