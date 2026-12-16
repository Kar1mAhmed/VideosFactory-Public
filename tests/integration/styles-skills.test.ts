import { beforeAll, describe, expect, it } from "vitest";
import { signIn } from "../helpers/auth";
import { api, apiOk, arr, obj, str, type JsonObject } from "../helpers/http";
import { linksIn, pngBytes } from "../helpers/files";
import { idsIn, mcpCall, mcpOk } from "../helpers/mcp";
import { addExampleFrames, seedProject, seedStyle } from "../helpers/seed";
import { shapeOf, stable, stableText } from "../helpers/stable";

let member = "";

beforeAll(async () => {
  await signIn("admin");
  member = await signIn("member");
});

const PNG_1PX = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

describe("styles through the API", () => {
  it("creates a library style with the default package and reads it back", async () => {
    const created = await apiOk("POST", "/api/styles", { cookie: member, body: { name: "Paper Cut", summary: "Layered paper" } });
    const id = str(created.id);
    const view = await apiOk("GET", `/api/styles/${id}`, { cookie: member });
    expect(stable(obj(view.style))).toMatchInlineSnapshot(`
      {
        "currentVersion": 1,
        "id": "<sty-id>",
        "name": "Paper Cut",
        "originStyleId": null,
        "originVersion": null,
        "ownerId": null,
        "project": null,
        "scope": "library",
        "slug": "paper-cut",
        "summary": "Layered paper",
        "updatedAt": "<time>",
      }
    `);
    expect(Object.keys(view).sort()).toEqual(["package", "style", "version", "versions"]);
    expect(Object.keys(obj(view.package)).sort()).toMatchInlineSnapshot(`
      [
        "assets",
        "components",
        "docs",
        "tokens",
      ]
    `);
    expect(stable(arr(view.versions))).toMatchInlineSnapshot(`
      [
        {
          "created_at": "<time>",
          "created_by_kind": "user",
          "created_by_name": "Max Member",
          "note": "Created",
          "version": 1,
        },
      ]
    `);
  });

  it("refuses a style without a name", async () => {
    const res = await api("POST", "/api/styles", { cookie: member, body: { name: "  " } });
    expect(res.status).toBe(400);
    expect(res.json).toEqual({ error: "Give the style a name." });
  });

  it("saves a new version, refuses a stale base version, and restores an old one", async () => {
    const id = await seedStyle("Versioned style", 0);
    const v1 = await apiOk("GET", `/api/styles/${id}`, { cookie: member });
    const pkg = obj(v1.package);
    const saved = await apiOk("PUT", `/api/styles/${id}`, {
      cookie: member,
      body: { name: "Versioned style 2", package: pkg, note: "Renamed", baseVersion: 1 },
    });
    expect(obj(saved.style)).toMatchObject({ name: "Versioned style 2", currentVersion: 2 });
    expect(arr(saved.versions)).toHaveLength(2);

    const stale = await api("PUT", `/api/styles/${id}`, { cookie: member, body: { package: pkg, baseVersion: 1 } });
    expect(stale.status).toBe(409);
    expect(stale.json).toEqual({ error: "Someone saved version 2 while you were editing. Reload to see it, then apply your changes again." });

    const restored = await apiOk("POST", `/api/styles/${id}/restore`, { cookie: member, body: { version: 1 } });
    expect(obj(restored.style).currentVersion).toBe(3);
    expect(restored.version).toBe(3);
    expect(obj(arr(restored.versions)[0])).toMatchObject({ version: 3, note: "Restored version 1" });

    const old = await apiOk("GET", `/api/styles/${id}?version=1`, { cookie: member });
    expect(old.version).toBe(1);
    expect((await api("GET", `/api/styles/${id}?version=9`, { cookie: member })).json).toEqual({ error: "Version 9 of that style does not exist." });
    expect((await api("POST", `/api/styles/${id}/restore`, { cookie: member, body: {} })).json).toEqual({ error: "Say which version to restore." });
  });

  it("lists library styles but not project copies", async () => {
    const project = await seedProject();
    const styles = arr((await apiOk("GET", "/api/styles", { cookie: member })).styles);
    expect(styles.some((s) => obj(s).id === project.styleId)).toBe(false);
    expect(shapeOf(styles[0])).toMatchInlineSnapshot(`
      {
        "cover": "null",
        "frames": "number",
        "id": "string",
        "name": "string",
        "ownerId": "null",
        "scope": "string",
        "slug": "string",
        "summary": "string",
        "tokens": {
          "captions": {
            "background": "string",
            "case": "string",
            "highlight": "string",
            "position": "string",
            "reveal": "string",
          },
          "characters": {
            "build": "string",
            "face": "string",
            "proportions": "string",
            "use": "string",
          },
          "disclosure": {
            "realistic": "boolean",
          },
          "format": {
            "aspect": "string",
            "fps": "number",
          },
          "identity": {
            "avoidFor": [],
            "bestFor": [],
            "keywords": [],
            "tagline": "string",
          },
          "motion": {
            "camera": "string",
            "easing": "string",
            "pace": "string",
            "shotLengthSec": "number",
            "squashStretch": "number",
            "transitions": [],
          },
          "palette": [
            {
              "hex": "string",
              "id": "string",
              "name": "string",
              "role": "string",
              "usage": "string",
            },
          ],
          "photo": {
            "credit": "string",
            "frame": "string",
            "light": "string",
            "logos": "string",
            "textures": [],
            "treatment": "string",
            "use": "string",
          },
          "rendering": {
            "corners": "string",
            "depth": "string",
            "fill": "string",
            "glow": "boolean",
            "method": "string",
            "outline": {
              "color": "string",
              "mode": "string",
              "width": "number",
            },
            "shadow": {
              "mode": "string",
              "offset": "number",
              "opacity": "number",
            },
            "technique": "string",
            "texture": {
              "amount": "number",
              "mode": "string",
            },
          },
          "schema": "number",
          "sound": {
            "instruments": [],
            "musicMood": "string",
            "musicUnderVoiceDb": "null",
            "sfxKit": "string",
          },
          "typography": {
            "arabic": {
              "body": {
                "family": "string",
                "transform": "string",
                "weight": "number",
              },
              "display": {
                "family": "string",
                "transform": "string",
                "weight": "number",
              },
            },
            "latin": {
              "body": {
                "family": "string",
                "transform": "string",
                "weight": "number",
              },
              "display": {
                "family": "string",
                "transform": "string",
                "weight": "number",
              },
            },
            "notes": "string",
          },
        },
        "updatedAt": "string",
        "version": "number",
      }
    `);
  });

  it("publishes a project's style to the library, and only archives library styles", async () => {
    const project = await seedProject();
    const projectStyle = str(project.styleId);
    const published = await apiOk("POST", `/api/styles/${projectStyle}/publish`, { cookie: member, body: { name: "From a project" } });
    const libraryId = str(published.id);
    expect(obj((await apiOk("GET", `/api/styles/${libraryId}`, { cookie: member })).style)).toMatchObject({ scope: "library", name: "From a project" });

    const refuse = await api("DELETE", `/api/styles/${projectStyle}`, { cookie: member });
    expect(refuse.status).toBe(400);
    expect(refuse.json).toEqual({ error: "A project's style goes away with the project. Change the project's style instead." });
    expect(await apiOk("DELETE", `/api/styles/${libraryId}`, { cookie: member })).toEqual({ ok: true });
    const styles = arr((await apiOk("GET", "/api/styles", { cookie: member })).styles);
    expect(styles.some((s) => obj(s).id === libraryId)).toBe(false);
  });

  it("copies a style with fromStyleId", async () => {
    const base = await seedStyle("Copy source");
    const copy = str((await apiOk("POST", "/api/styles", { cookie: member, body: { name: "The copy", fromStyleId: base } })).id);
    const view = await apiOk("GET", `/api/styles/${copy}`, { cookie: member });
    expect(obj(view.style)).toMatchObject({ name: "The copy", originStyleId: base, originVersion: 2, scope: "library" });
  });
});

describe("styles through MCP", () => {
  it("creates, updates, lists versions and restores a style", async () => {
    const created = await mcpOk("create_style", { name: "Claude style", summary: "Made in a session" });
    expect(stableText(created).split("\n")[0]).toBe("Created **Claude style** (slug `claude-style`, id `<sty-id>`, version 1).");
    const [id] = idsIn(created, "sty");

    const updated = await mcpOk("update_style", {
      style: id,
      note: "Warmer ground",
      tokens: { identity: { tagline: "Warm and calm" } },
      docs: [{ id: "guide", title: "Art direction", body: "Use warm light." }],
    });
    expect(stable(JSON.parse(updated))).toMatchInlineSnapshot(`
      {
        "id": "<sty-id>",
        "name": "Claude style",
        "version": 2,
      }
    `);
    const view = await apiOk("GET", `/api/styles/${id}`, { cookie: member });
    expect(obj(obj(obj(view.package).tokens).identity).tagline).toBe("Warm and calm");

    expect(stableText(await mcpOk("list_style_versions", { style: id }))).toMatchInlineSnapshot(`
      "# Versions of Claude style (current: 2)

      - v2, <time> UTC, Claude (Test session): Warmer ground
      - v1, <time> UTC, Claude (Test session): Created by Claude"
    `);
    expect(stableText(await mcpOk("restore_style", { style: id, version: 1 }))).toMatchInlineSnapshot(
      `"Claude style is now at version 3, with the content of version 1."`,
    );
  });

  it("skips a guide that is not an object instead of failing", async () => {
    const id = await seedStyle();
    const saved = await mcpCall("update_style", { style: id, note: "Nothing usable", docs: [null, { id: "guide", title: "Guide", body: "Kept." }] });
    expect(saved.isError).toBeFalsy();
    expect(await mcpOk("get_style", { style: id })).toContain("### Guide: Guide");
  });

  it("reads a style as Markdown and lists the library", async () => {
    const id = await seedStyle("Markdown style", 0);
    await expect(stableText(await mcpOk("get_style", { style: id }))).toMatchFileSnapshot("__snapshots__/get_style.md");
    const list = JSON.parse(await mcpOk("list_styles")) as JsonObject[];
    expect(list.find((s) => s.id === id)).toMatchObject({ name: "Markdown style", version: 1, frames: 0, ready: false });
  });

  it("adds an example frame and returns it as an image", async () => {
    const id = await seedStyle("Asset style", 0);
    const added = JSON.parse(
      await mcpOk("add_style_asset", { style: id, kind: "example", caption: "A frame", content_type: "image/png", data_base64: PNG_1PX }),
    ) as JsonObject;
    expect(added).toMatchObject({ style: id, version: 2, frames: 1, frames_missing: 2 });
    const asset = await mcpCall("get_style_asset", { style: id, asset_id: str(added.asset_id) });
    expect(asset.isError).toBe(false);
    expect(asset.content.map((c) => obj(c).type)).toContain("image");

    const bad = await mcpCall("add_style_asset", { style: id, kind: "example", caption: "x", content_type: "text/plain", data_base64: "eA==" });
    expect(bad).toMatchObject({ isError: true, text: "content_type must be a PNG, JPG, WebP, GIF or SVG image type." });
  });

  it("hands out an upload link with create_style, and the frames uploaded through it make the style ready", async () => {
    const created = await mcpOk("create_style", { name: "Needs frames", summary: "Made without pictures" });
    expect(created).toContain("has 0 of the 3 example frames it needs");
    const [id] = idsIn(created, "sty");
    const [link] = linksIn(created);
    expect(link).toMatch(new RegExp(`^/api/dl/style-assets/${id}\\?exp=\\d+&sig=[^&]+&by=`));

    const upload = (fields: Record<string, string>, file: File | null = new File([pngBytes()], "frame.png", { type: "image/png" }), path = link) => {
      const form = new FormData();
      if (file) form.append("file", file);
      for (const [k, v] of Object.entries(fields)) form.append(k, v);
      return api("POST", path, { body: form });
    };
    // Arabic captions survive the form encoding.
    const first = await upload({ kind: "example", caption: "الإطار الأول: الشخصية في المشهد" });
    expect(first.json).toMatchObject({ ok: true, style: id, version: 2, frames: 1, frames_missing: 2 });
    expect((await upload({ kind: "example", caption: "" })).json).toEqual({
      error: "Caption the image: what it shows and which rule of the style it demonstrates.",
    });
    expect((await upload({ kind: "poster", caption: "x" })).status).toBe(400);
    expect((await upload({ caption: "x" }, new File(["hi"], "a.txt", { type: "text/plain" }))).status).toBe(415);
    expect((await upload({ caption: "x" }, null)).status).toBe(400);
    expect((await upload({ caption: "x" }, undefined, link.replace(/sig=[^&]+/, "sig=forged"))).status).toBe(403);

    // Not ready yet: no project may pick it, and the picker list says so.
    const admin = await signIn("admin");
    const refused = await api("POST", "/api/projects", { cookie: admin, body: { name: "Too early", styleId: id } });
    expect(refused.status).toBe(409);
    expect(refused.json).toEqual({
      error:
        "Needs frames has 1 of the 3 example frames a style needs before it can be used. Upload 2 more (Examples in the style editor, or get_style_upload_link for a Claude session).",
    });
    const listed = arr((await apiOk("GET", "/api/styles", { cookie: member })).styles).map(obj);
    expect(listed.find((s) => s.id === id)).toMatchObject({ frames: 1 });

    await upload({ kind: "example", caption: "Second frame" });
    const third = await upload({ kind: "example", caption: "Third frame" });
    expect(third.json).toMatchObject({ frames: 3, frames_missing: 0 });
    expect(await mcpOk("get_style_upload_link", { style: id })).toContain("It has 3 example frames, so it is ready.");
    await apiOk("POST", "/api/projects", { cookie: admin, body: { name: "In time", styleId: id } });
  });

  it("refuses to move a project onto, or publish, a style without its frames", async () => {
    const bare = await seedStyle("Bare style", 0);
    const project = await seedProject();
    expect(await mcpCall("set_project_style", { project: str(project.id), style: bare })).toMatchObject({ isError: true });
    await addExampleFrames(bare, 2);
    const admin = await signIn("admin");
    expect((await api("POST", `/api/projects/${str(project.id)}/style`, { cookie: admin, body: { styleId: bare } })).status).toBe(409);
    await addExampleFrames(bare, 1);
    await apiOk("POST", `/api/projects/${str(project.id)}/style`, { cookie: admin, body: { styleId: bare } });
    // A project copy that lost its frames cannot be published either.
    const copy = str(obj((await apiOk("GET", `/api/projects/${str(project.id)}`, { cookie: admin })).project).styleId);
    const pkg = obj((await apiOk("GET", `/api/styles/${copy}`, { cookie: member })).package);
    await apiOk("PUT", `/api/styles/${copy}`, { cookie: member, body: { package: { ...pkg, assets: [] }, note: "Dropped the frames" } });
    expect(await mcpCall("publish_style", { style: copy, name: "Too bare" })).toMatchObject({ isError: true });
  });

  it("publishes a project's style through MCP", async () => {
    const project = await seedProject();
    expect(stableText(await mcpOk("publish_style", { style: str(project.styleId), name: "Published by Claude" }))).toMatchInlineSnapshot(
      `"Added **Published by Claude** to the library (slug \`published-by-claude\`, id \`<sty-id>\`)."`,
    );
  });
});

describe("skills", () => {
  it("creates, reads, saves a new version and reads an old version", async () => {
    const created = await apiOk("POST", "/api/skills", {
      cookie: member,
      body: { name: "Hooks", description: "How to open a video", body: "Open with a question." },
    });
    const skill = obj(created.skill);
    expect(stable(skill)).toMatchInlineSnapshot(`
      {
        "body": "Open with a question.",
        "currentVersion": 1,
        "description": "How to open a video",
        "id": "<skl-id>",
        "isEnabled": true,
        "name": "Hooks",
        "slug": "hooks",
        "sortOrder": 100,
        "version": 1,
        "versions": [
          {
            "created_at": "<time>",
            "created_by_kind": "user",
            "created_by_name": "Max Member",
            "note": "Created",
            "version": 1,
          },
        ],
      }
    `);
    const id = str(skill.id);

    const saved = obj(
      (await apiOk("PUT", `/api/skills/${id}`, { cookie: member, body: { body: "Open with a surprise.", note: "Sharper", baseVersion: 1 } })).skill,
    );
    expect(saved).toMatchObject({ currentVersion: 2, version: 2, body: "Open with a surprise." });
    const stale = await api("PUT", `/api/skills/${id}`, { cookie: member, body: { body: "Other", baseVersion: 1 } });
    expect(stale.status).toBe(409);

    const old = obj((await apiOk("GET", `/api/skills/${id}?version=1`, { cookie: member })).skill);
    expect(old).toMatchObject({ version: 1, currentVersion: 2, body: "Open with a question." });

    const disabled = obj((await apiOk("PUT", `/api/skills/${id}`, { cookie: member, body: { isEnabled: false } })).skill);
    expect(disabled).toMatchObject({ isEnabled: false, currentVersion: 2 });

    const list = arr((await apiOk("GET", "/api/skills", { cookie: member })).skills);
    expect(shapeOf(list.find((s) => obj(s).id === id))).toMatchInlineSnapshot(`
      {
        "description": "string",
        "id": "string",
        "isEnabled": "boolean",
        "name": "string",
        "slug": "string",
        "sortOrder": "number",
        "updatedAt": "string",
        "version": "number",
        "words": "number",
      }
    `);
  });

  it("refuses a skill without a name, and archives a skill", async () => {
    expect((await api("POST", "/api/skills", { cookie: member, body: { body: "x" } })).json).toEqual({ error: "Give the skill a name." });
    const skill = obj((await apiOk("POST", "/api/skills", { cookie: member, body: { name: "Short lived", body: "x" } })).skill);
    expect(await apiOk("DELETE", `/api/skills/${str(skill.id)}`, { cookie: member })).toEqual({ ok: true });
    expect((await api("GET", `/api/skills/${str(skill.id)}`, { cookie: member })).status).toBe(404);
    expect((await api("GET", "/api/skills/short-lived", { cookie: member })).status).toBe(404);
  });

  it("is read and saved by Claude through MCP", async () => {
    const saved = JSON.parse(await mcpOk("save_skill", { name: "Claude skill", description: "From a session", body: "# Rule\n\nBe brief." })) as JsonObject;
    expect(saved).toEqual({ slug: "claude-skill", name: "Claude skill", version: 1 });
    expect(JSON.parse(await mcpOk("save_skill", { skill: "claude-skill", body: "# Rule\n\nBe briefer.", note: "Tighter" }))).toEqual({
      slug: "claude-skill",
      name: "Claude skill",
      version: 2,
    });
    expect(await mcpOk("get_skill", { skill: "claude-skill" })).toMatchInlineSnapshot(`
      "# Claude skill (\`claude-skill\`, version 2)

      From a session

      # Rule

      Be briefer."
    `);
    const list = JSON.parse(await mcpOk("list_skills")) as JsonObject[];
    expect(list.find((s) => s.slug === "claude-skill")).toEqual({
      slug: "claude-skill",
      name: "Claude skill",
      description: "From a session",
      enabled: true,
      version: 2,
      words: expect.any(Number),
    });
    expect(await mcpCall("get_skill", { skill: "nope" })).toMatchObject({ isError: true, text: "That skill does not exist." });
  });
});
