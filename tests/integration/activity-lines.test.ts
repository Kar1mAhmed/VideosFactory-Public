// The activity lines written by project, style, skill, script and idea actions, from the
// dashboard and from Claude. Pins who logs what (and what is not logged) while the logging
// lives in the services.
import { beforeAll, describe, expect, it } from "vitest";
import { signIn } from "../helpers/auth";
import { apiOk, arr, obj, str } from "../helpers/http";
import { idsIn, mcpOk } from "../helpers/mcp";
import { addExampleFrames, seedProject, seedStyle } from "../helpers/seed";

let admin = "";

beforeAll(async () => {
  admin = await signIn("admin");
});

async function summaries(projectId?: string): Promise<string[]> {
  const path = projectId ? `/api/activity?project=${projectId}` : "/api/activity";
  return arr((await apiOk("GET", path, { cookie: admin })).activity).map((a) => str(obj(a).summary));
}

describe("activity lines", () => {
  it("for project changes from the dashboard and from Claude", async () => {
    const project = await seedProject({ name: "Logged project" });
    const id = str(project.id);
    const other = await seedStyle("Other look");
    await apiOk("PATCH", `/api/projects/${id}`, { cookie: admin, body: { description: "A channel about logging things" } });
    await apiOk("POST", `/api/projects/${id}/style`, { cookie: admin, body: { styleId: other } });
    await mcpOk("set_project_style", { project: id, style: other });
    const history = arr((await apiOk("GET", `/api/projects/${id}/history`, { cookie: admin })).history);
    await apiOk("POST", `/api/projects/${id}/restore`, { cookie: admin, body: { historyId: str(obj(history[0]).id) } });
    await mcpOk("update_project", { project: id, settings: { tone: "calm" }, note: "Set the tone" });
    await mcpOk("edit_project_instructions", { project: id, mode: "set_section", heading: "Hook", body: "Start with a question." });
    await apiOk("DELETE", `/api/projects/${id}`, { cookie: admin });
    expect((await summaries(id)).sort()).toEqual(
      [
        "Created project Logged project",
        "Changed the style of Logged project",
        "Changed the style of Logged project to Other look",
        "Restored an earlier state of Logged project",
        "Updated project Logged project: Set the tone",
        "Edited the instructions of Logged project (Hook)",
        "Archived project Logged project",
      ].sort(),
    );
  });

  it("for styles and skills", async () => {
    const created = str((await apiOk("POST", "/api/styles", { cookie: admin, body: { name: "Logged style" } })).id);
    // The edit gives the style its example frames, which publishing below needs.
    await addExampleFrames(created);
    await apiOk("POST", `/api/styles/${created}/restore`, { cookie: admin, body: { version: 1 } });
    await mcpOk("restore_style", { style: created, version: 2 });
    await apiOk("POST", `/api/styles/${created}/publish`, { cookie: admin, body: { name: "Logged copy" } });
    await apiOk("DELETE", `/api/styles/${created}`, { cookie: admin });
    const skill = obj((await apiOk("POST", "/api/skills", { cookie: admin, body: { name: "Logged skill", body: "One" } })).skill);
    await apiOk("PUT", `/api/skills/${str(skill.id)}`, { cookie: admin, body: { body: "Two" } });
    await mcpOk("save_skill", { name: "Claude skill", body: "Rules" });
    await apiOk("DELETE", `/api/skills/${str(skill.id)}`, { cookie: admin });
    // The nine newest lines are this test's; the ones before come from the first test.
    expect((await summaries()).slice(0, 9).sort()).toEqual(
      [
        "Added style Logged style to the library",
        "Saved Logged style v2",
        "Restored Logged style to version 2",
        "Added style Logged copy to the library",
        "Removed style Logged style from the library",
        "Added skill Logged skill",
        "Saved skill Logged skill v2",
        "Saved skill Claude skill v1",
        "Removed skill Logged skill",
      ].sort(),
    );
  });

  it("for scripts, comments, requests and ideas", async () => {
    const project = await seedProject({ name: "Script log" });
    const id = str(project.id);
    const [first, second] = idsIn(
      await mcpOk("add_scripts", {
        project: id,
        scripts: [
          { title: "First", body: "One." },
          { title: "Second", body: "Two." },
        ],
      }),
      "scr",
    );
    await apiOk("PATCH", `/api/scripts/${first}`, { cookie: admin, body: { notes: "Only notes" } });
    await apiOk("PATCH", `/api/scripts/${first}`, { cookie: admin, body: { body: "One, edited." } });
    await apiOk("POST", `/api/scripts/${first}/status`, { cookie: admin, body: { status: "rejected" } });
    await apiOk("POST", `/api/scripts/${first}/status`, { cookie: admin, body: { status: "approved" } });
    await apiOk("POST", `/api/projects/${id}/comments`, { cookie: admin, body: { scriptId: second, body: "Shorter" } });
    await apiOk("POST", `/api/projects/${id}/comments`, { cookie: admin, body: { body: "Use Egyptian words" } });
    await apiOk("POST", `/api/projects/${id}/script-requests`, { cookie: admin, body: { count: 2 } });
    await apiOk("DELETE", `/api/scripts/${second}`, { cookie: admin });
    expect((await summaries(id)).sort()).toEqual(
      [
        "Created project Script log",
        "Wrote 2 scripts for Script log",
        "Edited the script First (v2)",
        "Marked the script First as rejected",
        "Marked the script First as approved",
        "Commented on the script Second",
        "Left a note on how scripts are written",
        "Asked Claude for 2 scripts",
        "Removed the script Second",
      ].sort(),
    );

    const idea = obj((await apiOk("POST", "/api/ideas", { cookie: admin, body: { title: "Logged idea" } })).idea);
    await apiOk("DELETE", `/api/ideas/${str(idea.id)}`, { cookie: admin });
    const all = await summaries();
    expect(all.slice(0, 2)).toEqual([`Deleted idea #${String(idea.number)} Logged idea`, `Added idea #${String(idea.number)} Logged idea`]);
  });
});
