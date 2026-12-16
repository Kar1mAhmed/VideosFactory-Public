// The project tools Claude uses to set up and change a project, its Branding tab files, voice
// search (ElevenLabs mocked) and the voice and footage job tools that need a Modal account.
import { beforeAll, describe, expect, it } from "vitest";
import { signIn } from "../helpers/auth";
import { blockedRequests, mockFetch } from "../helpers/fetch-mock";
import { linksIn, pngBytes } from "../helpers/files";
import { api, apiOk, arr, obj, str } from "../helpers/http";
import { idsIn, mcpCall, mcpOk } from "../helpers/mcp";
import { seedProject, seedStyle } from "../helpers/seed";
import { stable, stableText } from "../helpers/stable";

let admin = "";
let styleSlug = "";

beforeAll(async () => {
  admin = await signIn("admin");
  const id = await seedStyle("Tool style");
  styleSlug = str(obj((await apiOk("GET", `/api/styles/${id}`, { cookie: admin })).style).slug);
});

describe("setting up a project through MCP", () => {
  it("creates a project on a library style with an owner from the team", async () => {
    const reply = await mcpOk("create_project", {
      name: "Ocean facts",
      style: styleSlug,
      description: "Facts about the sea.",
      language: "en",
      owner: "Ada Admin",
      settings: { tone: "calm", pillars: ["whales", "reefs", "tides"] },
    });
    expect(stableText(reply)).toMatchInlineSnapshot(`
      "Created **Ocean facts**. Project id \`<prj-id>\`, slug \`ocean-facts\`. In the dashboard: https://videos.test/projects/<prj-id>

      Setup: 4 of 12 filled. Still empty: Channel concept, Audience, Tone, Project instructions, Voice direction, Channel name, Handles and bio, Logo."
    `);
    const id = idsIn(reply, "prj")[0];
    expect(obj((await apiOk("GET", `/api/projects/${id}`, { cookie: admin })).project)).toMatchObject({
      ownerName: "Ada Admin",
      createdByName: "Claude (Test session)",
    });
    expect(await mcpCall("create_project", { name: "No style", style: "no-such-style" })).toMatchObject({ isError: true });
  });

  it("updates settings and branding, edits one section of the instructions, and keeps the history", async () => {
    const project = await seedProject({ name: "Tool project" });
    const id = str(project.id);
    expect(
      stableText(
        await mcpOk("update_project", {
          project: id,
          settings: { audience: "Teens in Egypt" },
          branding: { channelName: "Sea Notes" },
          note: "From the interview",
        }),
      ),
    ).toMatchInlineSnapshot(`
      "Saved **Tool project** (\`<prj-id>\`).

      Setup: 4 of 12 filled. Still empty: One-line description, Channel concept, Tone, Recurring topics, Project instructions, Voice direction, Handles and bio, Logo."
    `);
    expect(stableText(await mcpOk("update_project", { project: id, settings: { audience: "Teens in Egypt" } }))).toMatch(
      /^Nothing changed: what you sent is what the project already has\./,
    );
    expect(stableText(await mcpOk("edit_project_instructions", { project: id, mode: "set_section", heading: "Hook", body: "Open with a question." })))
      .toMatchInlineSnapshot(`
      "Saved. The instructions are now 6 words, sections: Hook.

      Setup: 4 of 12 filled. Still empty: One-line description, Channel concept, Tone, Recurring topics, Project instructions, Voice direction, Handles and bio, Logo."
    `);
    await mcpOk("edit_project_instructions", { project: id, mode: "append", body: "Always end with a question." });
    expect(str(obj((await apiOk("GET", `/api/projects/${id}`, { cookie: admin })).project).customInstructions)).toMatchInlineSnapshot(`
      "## Hook

      Open with a question.

      Always end with a question.
      "
    `);

    const history = await mcpOk("get_project_history", { project: id });
    expect(stableText(history)).toMatchInlineSnapshot(`
      "# Changes to Tool project

      - \`<ph-id>\` <time> UTC, Claude (Test session) changed instructions. Note: append
      - \`<ph-id>\` <time> UTC, Claude (Test session) changed instructions. Note: set section: Hook
      - \`<ph-id>\` <time> UTC, Claude (Test session) changed channel name, audience. Note: From the interview"
    `);
    const [lastChange] = idsIn(history, "ph");
    expect(stableText(await mcpOk("restore_project", { project: id, change: lastChange }))).toMatchInlineSnapshot(`
      "Restored **Tool project**.

      Setup: 4 of 12 filled. Still empty: One-line description, Channel concept, Tone, Recurring topics, Project instructions, Voice direction, Handles and bio, Logo."
    `);
    expect(await mcpCall("restore_project", { project: id, change: "ph_nope" })).toMatchObject({
      isError: true,
      text: "That history entry does not exist for this project.",
    });
  });

  it("moves a project to another library style", async () => {
    const project = await seedProject({ name: "Restyled project" });
    const other = await seedStyle("Other tool style");
    expect(stableText(await mcpOk("set_project_style", { project: str(project.id), style: other }))).toMatchInlineSnapshot(
      `"**Restyled project** now uses its own copy of Other tool style (style id \`<sty-id>\`). Read the new style with get_production_brief before making anything."`,
    );
  });
});

describe("branding files", () => {
  it("adds a slot, takes the upload through the signed link, shows the file and removes it", async () => {
    const project = await seedProject({ name: "Branded project" });
    const id = str(project.id);
    const reply = await mcpOk("add_branding_file", { project: id, kind: "logo", label: "Logo 1080", note: "First logo" });
    expect(stableText(reply)).toMatchInlineSnapshot(`
      "Added the slot \`<bf-id>\` (logo). Now upload the file. Set the content type to match it:

      \`\`\`bash
      curl -fsS -X PUT -H "Content-Type: image/png" --data-binary @"path/to/file.png" "https://videos.test/api/dl/branding/<prj-id>~<bf-id>?exp=<exp>&sig=<sig>"
      \`\`\`

      The link works for two hours and takes one upload. An unfinished slot is cleared after a day."
    `);
    const [put] = linksIn(reply);
    const upload = await api("PUT", put, { body: pngBytes(), headers: { "content-type": "image/png" } });
    expect(upload.status).toBe(200);
    expect(stable(upload.json)).toMatchInlineSnapshot(`
      {
        "contentType": "image/png",
        "file": "<bf-id>",
        "key": "assets/<sha256>.png",
        "ok": true,
        "project": "branded-project",
        "size": 70,
      }
    `);

    const files = arr(obj(obj((await apiOk("GET", `/api/projects/${id}`, { cookie: admin })).project).branding).files);
    const file = obj(files[0]);
    expect(file).toMatchObject({ kind: "logo", label: "Logo 1080", contentType: "image/png" });
    const shown = await mcpCall("get_branding_file", { project: id, file: str(file.id) });
    expect(shown.content.map((c) => obj(c).type)).toEqual(["text", "image"]);
    expect(shown.text).toBe("logo: Logo 1080");

    expect(stableText(await mcpOk("remove_branding_file", { project: id, file: str(file.id), note: "Replaced" }))).toMatchInlineSnapshot(
      `"Removed. Setup: 2 of 12 filled. Still empty: One-line description, Channel concept, Audience, Tone, Recurring topics, Project instructions, Voice direction, Channel name, Handles and bio, Logo."`,
    );
    expect(await mcpCall("get_branding_file", { project: id, file: str(file.id) })).toMatchObject({
      isError: true,
      text: "This project has no branding file with that id.",
    });
  });
});

describe("voices and generated media", () => {
  it("says voice search is off without an ElevenLabs key", async () => {
    expect(await mcpOk("search_voices", {})).toBe(
      "Voice search is switched off: no ElevenLabs key has been added. A person can add one under Settings, Configuration. Until then, ask the person for the voice id from ElevenLabs and save it with update_project.",
    );
  });

  it("searches the account's voices with the key (ElevenLabs mocked)", async () => {
    await apiOk("POST", "/api/keys", { cookie: admin, body: { provider: "elevenlabs", name: "Voices key", value: "sk_test_voices_0123456789abcdef0123" } });
    mockFetch("https://api.elevenlabs.io/v2/voices", () =>
      Response.json({
        voices: [
          {
            voice_id: "v1",
            name: "Calm Nour",
            description: "Warm narrator",
            category: "professional",
            preview_url: "https://example.test/nour.mp3",
            labels: { gender: "female", language: "ar", accent: "egyptian" },
          },
        ],
        has_more: false,
      }),
    );
    // BUG? (wording) "1 voices": the count is not singular for one voice. Pinned as it is today.
    expect(await mcpOk("search_voices", { search: "warm" })).toMatchInlineSnapshot(`
      "# 1 voice from our account

      - \`v1\` **Calm Nour** (female, egyptian, ar, professional): Warm narrator
        Listen: https://example.test/nour.mp3"
    `);
    const listed = await apiOk("GET", "/api/voices?search=warm", { cookie: admin });
    expect(stable(listed)).toMatchInlineSnapshot(`
      {
        "configured": true,
        "hasMore": false,
        "keyName": "Voices key",
        "nextPage": null,
        "voices": [
          {
            "accent": "egyptian",
            "age": "",
            "category": "professional",
            "description": "Warm narrator",
            "gender": "female",
            "id": "v1",
            "language": "ar",
            "name": "Calm Nour",
            "previewUrl": "https://example.test/nour.mp3",
            "source": "account",
            "useCase": "",
          },
        ],
      }
    `);
    expect(blockedRequests()).toEqual([]);
  });

  it("sets Visuals with update_project, states it in the brief, and refuses footage jobs when it is code", async () => {
    const project = await seedProject({ name: "Visuals tool project" });
    const id = str(project.id);
    const brief = () => mcpOk("get_production_brief", { project: id, include_skills: false });
    expect(await brief()).toContain("- Visuals: **Claude decides from the style** (Base style). If the style is built on generated footage");

    await mcpOk("update_project", { project: id, settings: { visuals: "generated" }, note: "Generated footage" });
    expect(await brief()).toContain(
      "- Visuals: **generated footage on Modal**. Make every shot with `generate_stills` and `generate_takes` by the Generated footage skill",
    );

    await mcpOk("update_project", { project: id, settings: { visuals: "mixed" }, note: "A few generated shots" });
    expect(await brief()).toContain("- Visuals: **code with generated shots**.");

    await mcpOk("update_project", { project: id, settings: { visuals: "code" }, note: "Drawn only" });
    expect(obj(obj((await apiOk("GET", `/api/projects/${id}`, { cookie: admin })).project).settings).visuals).toBe("code");
    expect(await brief()).toContain("- Visuals: **drawn in code**. Build every shot in Remotion.");
    const stills = await mcpCall("generate_stills", { project: id, look: "dark dream", shots: { s1: "a whale under the moon" } });
    expect(stills.isError).toBe(true);
    expect(stills.text).toBe(
      'Visuals tool project is set to draw its videos in code (Visuals: Drawn in code (Remotion)), so it does not generate footage. Ask a person to change the project\'s Visuals setting to "Generated footage (Modal)" or "Code with generated shots" in the project\'s settings first.',
    );
    const takes = await mcpCall("generate_takes", {
      project: id,
      stills_job: "ftg_doesnotexist00",
      motion_look: "slow drift",
      takes: { s1: "the whale turns" },
    });
    expect(takes.isError).toBe(true);
    expect(takes.text).toBe(stills.text);

    await mcpOk("update_project", { project: id, settings: { visuals: "photos" }, note: "Unknown value" });
    expect(await brief()).toContain("- Visuals: **Claude decides from the style**");
    expect(blockedRequests()).toEqual([]);
  });

  it("refuses footage jobs without a Modal account, and lists none", async () => {
    const project = await seedProject({ name: "Footage project" });
    const stills = await mcpCall("generate_stills", { project: str(project.id), look: "dark dream", shots: { s1: "a whale under the moon" } });
    expect(stills.isError).toBe(true);
    expect(stills.text).toMatchInlineSnapshot(`"No Modal account is set up. An admin adds one on Settings, Configuration (service Modal)."`);
    const takes = await mcpCall("generate_takes", {
      project: str(project.id),
      stills_job: "ftg_doesnotexist00",
      motion_look: "slow drift",
      takes: { s1: "the whale turns" },
    });
    expect(takes.isError).toBe(true);
    expect(takes.text).toMatchInlineSnapshot(`"No Modal account is set up. An admin adds one on Settings, Configuration (service Modal)."`);
    expect(await mcpOk("get_footage", { project: str(project.id) })).toBe("No footage jobs in Footage project yet.");
    expect(blockedRequests()).toEqual([]);
  });

  it("reads a registered voiceover with get_voiceover", async () => {
    const project = await seedProject({ name: "Take project" });
    const id = idsIn(await mcpOk("add_voiceover", { project: str(project.id), title: "Read take", script: "Hello sea." }), "vo")[0];
    expect(stableText(await mcpOk("get_voiceover", { voiceover: id }))).toMatchInlineSnapshot(`
      "# Read take

      - Voiceover id: \`<vo-id>\`
      - Project: Take project (\`<prj-id>\`)
      - Voice: unnamed (\`\`), model \`eleven_v4\`, settings {}
      - Length: unknown length
      - Made <date> by Claude (Test session)
      - File: not uploaded

      ## Script as sent

      Hello sea."
    `);
  });

  it("updates an idea through MCP", async () => {
    const n = (await mcpOk("add_idea", { title: "Whale songs" })).match(/#(\d+)/)?.[1] ?? "";
    expect(stableText(await mcpOk("update_idea", { idea: n, description: "Why whales sing", tags: ["whales"] }))).toMatchInlineSnapshot(`
      "Saved idea #1 Whale songs.

      To add pictures (screenshots of the reel, JPG, PNG or WebP, at most 3 MB each: resize a larger one to 2560 px on its longest side first; an idea holds 8, it has 0), send each file to this link. Add \`&cover=1\` to make one the cover; the first picture is the cover by default. The link works for two hours.

      \`\`\`bash
      curl -fsS -X PUT -H "Content-Type: image/jpeg" --data-binary @"path/to/screenshot.jpg" "https://videos.test/api/dl/ideas/<ida-id>?exp=<exp>&sig=<sig>"
      \`\`\`"
    `);
  });
});
