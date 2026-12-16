import { beforeAll, describe, expect, it } from "vitest";
import { signIn } from "../helpers/auth";
import { linksIn, pngBytes } from "../helpers/files";
import { api, apiOk, arr, obj, str, type JsonObject } from "../helpers/http";
import { idsIn, mcpCall, mcpOk } from "../helpers/mcp";
import { longDoc, uploadPackage } from "../helpers/packages";
import { seedProject } from "../helpers/seed";
import { stable, stableText } from "../helpers/stable";

let member = "";
let project: JsonObject = {};

beforeAll(async () => {
  await signIn("admin");
  member = await signIn("member");
  project = await seedProject({ name: "Package project" });
});

async function saveSource(title: string): Promise<{ id: string; reply: string; commit: JsonObject }> {
  const reply = await mcpOk("save_video_source", { project: str(project.id), title, summary: "A test video" });
  const [id] = idsIn(reply, "src");
  const link = linksIn(reply)[0];
  const commit = await uploadPackage(link, [
    { path: "remotion/src/test-video/SOURCE.md", content: longDoc(title) },
    { path: "remotion/src/test-video/Main.tsx", content: "export const Main = () => null;\n" },
  ]);
  return { id, reply, commit };
}

async function saveComponent(slug: string): Promise<{ id: string; reply: string; commit: JsonObject }> {
  const reply = await mcpOk("save_component", {
    project: str(project.id),
    name: `Component ${slug}`,
    slug,
    kind: "character",
    summary: "A mascot rig with blinking eyes and three poses for intros.",
    use_when: "The mascot appears",
  });
  const [id] = idsIn(reply, "cmp");
  const commit = await uploadPackage(linksIn(reply)[0], [
    { path: `remotion/src/components/${slug}/COMPONENT.md`, content: longDoc(`Component ${slug}`) },
    { path: `remotion/src/components/${slug}/index.tsx`, content: "export const Mascot = () => null;\n" },
  ]);
  return { id, reply, commit };
}

describe("source packages", () => {
  it("registers a package, uploads its files through the signed link, and shows it", async () => {
    const { id, reply, commit } = await saveSource("Octopus hearts");
    expect(stableText(reply)).toMatchInlineSnapshot(`
      "Registered source \`<src-id>\` for Package project. Nothing is stored until the upload runs. From the root of the renderer repo, after writing \`SOURCE.md\` in the video's folder:

      \`\`\`bash
      node scripts/save-source.mjs remotion/src/<video> --project-dir projects/<nn>-<name> --note "<what this version is>" --to "https://videos.test/api/dl/sources/<src-id>?exp=<exp>&sig=<sig>"
      \`\`\`

      The script collects the video's folder, every file it imports from elsewhere in \`remotion/src/\`, the audio and images it plays from \`remotion/public/\`, and the text files of the project folder. Only code and text are uploaded. A sound, image or voice file is never uploaded: it is saved as a pointer to the sound library, the image library or the voiceover. Sounds and voice are matched by their content; a picture is matched by the library slug written beside it in the project's \`images/images.json\` (\`"slug"\` on its entry), because the image library keeps links, not files. The script lists any media file it could not match; those are recorded by name only, so add the sound with \`add_sound\`, or record the picture with \`add_image\` and put its slug in \`images.json\`, and run the command again, unless a script of the package rebuilds them. Add \`--dry-run\` to see the file list without uploading. The link works for four hours.

      Then pass \`<src-id>\` as \`source\` when you call add_video."
    `);
    expect(stable(commit)).toMatchInlineSnapshot(`
      {
        "files": 2,
        "missing": [],
        "newBytes": 418,
        "ok": true,
        "reused": [],
        "size": 418,
        "unlinked": [],
        "version": 1,
      }
    `);

    const view = await apiOk("GET", `/api/sources/${id}`, { cookie: member });
    expect(Object.keys(view).sort()).toMatchInlineSnapshot(`
      [
        "children",
        "files",
        "shown",
        "source",
        "versions",
        "videos",
      ]
    `);
    expect(arr(view.files).map((f) => obj(f).path)).toEqual(["remotion/src/test-video/Main.tsx", "remotion/src/test-video/SOURCE.md"]);
    const file = await api("GET", `/api/sources/${id}/file?path=remotion/src/test-video/Main.tsx`, { cookie: member });
    expect(file.text).toBe("export const Main = () => null;\n");
    const zip = await api("GET", `/api/sources/${id}/zip`, { cookie: member });
    expect(zip.status).toBe(200);
    expect(zip.headers.get("content-type")).toBe("application/zip");
    expect(arr((await apiOk("GET", `/api/sources?project=${str(project.id)}`, { cookie: member })).sources).map((s) => obj(s).id)).toContain(id);
  });

  it("refuses a package without SOURCE.md, and an unchanged save makes no new version", async () => {
    const reply = await mcpOk("save_video_source", { project: str(project.id), title: "No doc" });
    const link = linksIn(reply)[0];
    const res = await api("POST", link.replace("?", "/commit?"), { body: { files: [{ path: "a/Main.tsx", size: 1, sha256: "a".repeat(64) }] } });
    expect(res.status).toBe(400);
    expect(res.json).toEqual({ error: "The package has no SOURCE.md. Write it first: the Video source skill says what goes in it." });

    const saved = await saveSource("Same twice");
    const again = await uploadPackage(linksIn(await mcpOk("save_video_source", { source: saved.id }))[0], [
      { path: "remotion/src/test-video/SOURCE.md", content: longDoc("Same twice") },
      { path: "remotion/src/test-video/Main.tsx", content: "export const Main = () => null;\n" },
    ]);
    expect(again).toMatchObject({ ok: true, version: 1, newBytes: 0 });
  });

  it("is opened and read by Claude", async () => {
    const { id } = await saveSource("Readable source");
    await expect(stableText(await mcpOk("get_video_source", { source: id }))).toMatchFileSnapshot("__snapshots__/get_video_source.md");
    expect(await mcpOk("read_source_file", { source: id, path: "Main.tsx" })).toContain("export const Main = () => null;");
    expect(stableText(await mcpOk("list_video_sources", { project: str(project.id), query: "Readable" }))).toMatchInlineSnapshot(`
      "1 source.

      - \`<src-id>\` **Readable source** (Package project, en, v1, 2 files, 419 B, <date>): A test video"
    `);
  });

  it("archives a package", async () => {
    const { id } = await saveSource("Archive source");
    expect(await apiOk("DELETE", `/api/sources/${id}`, { cookie: member })).toEqual({ ok: true });
    expect((await api("GET", `/api/sources/${id}`, { cookie: member })).status).toBe(404);
  });
});

describe("components", () => {
  it("registers a component, uploads its code, and shows it", async () => {
    const { id, reply, commit } = await saveComponent("octo-mascot");
    expect(stableText(reply)).toMatchInlineSnapshot(`
      "Registered component \`octo-mascot\` (id \`<cmp-id>\`, character, project Package project). Nothing is stored until the upload runs. Put the code in \`remotion/src/components/octo-mascot/\` (entry file \`index.tsx\`, the docs in \`COMPONENT.md\`, the demo in \`demo.tsx\`), then from the root of the renderer repo:

      \`\`\`bash
      node scripts/save-component.mjs octo-mascot --note "<what this version is or changes>" --preview <still.png> --to "https://videos.test/api/dl/components/<cmp-id>?exp=<exp>&sig=<sig>"
      \`\`\`

      Add \`--dry-run\` first to see the file list and what the checks say. \`--preview\` is a still of the demo composition (PNG, JPG or WebP, up to 1.5 MB); pass it on the first save and whenever the look changes. Only code and text are uploaded: a sound or image the component plays is saved as a pointer to its library, so add it there first. The link works for four hours."
    `);
    expect(stable(commit)).toMatchInlineSnapshot(`
      {
        "changed": true,
        "files": 2,
        "id": "<cmp-id>",
        "missing": [],
        "ok": true,
        "pointers": [],
        "size": 427,
        "slug": "octo-mascot",
        "version": 1,
      }
    `);
    const view = await apiOk("GET", `/api/components/${id}`, { cookie: member });
    expect(Object.keys(view).sort()).toEqual(["component", "files", "shown", "uses", "versions"]);
    expect(stable(obj(view.component))).toMatchInlineSnapshot(`
      {
        "alwaysUse": false,
        "avoidWhen": "",
        "createdAt": "<time>",
        "createdByName": "Claude (Test session)",
        "fileCount": 2,
        "forkedFrom": null,
        "hasPreview": false,
        "id": "<cmp-id>",
        "kind": "character",
        "lastUsed": null,
        "name": "Component octo-mascot",
        "originSource": null,
        "projectId": "<prj-id>",
        "projectName": "Package project",
        "size": 427,
        "slug": "octo-mascot",
        "status": "active",
        "summary": "A mascot rig with blinking eyes and three poses for intros.",
        "updatedAt": "<time>",
        "useWhen": "The mascot appears",
        "uses": 0,
        "version": 1,
      }
    `);
  });

  it("refuses a short summary and a taken slug", async () => {
    await saveComponent("taken-slug");
    const taken = await mcpCall("save_component", {
      project: str(project.id),
      name: "Again",
      slug: "taken-slug",
      kind: "prop",
      summary: "A long enough summary for the component check.",
      use_when: "x",
    });
    expect(taken).toMatchObject({
      isError: true,
      text: 'A component "taken-slug" already exists. To save a new version of it pass it as `component`; for a different piece choose another slug.',
    });
    const short = await mcpCall("save_component", {
      project: str(project.id),
      name: "Short",
      slug: "short",
      kind: "prop",
      summary: "Too short",
      use_when: "x",
    });
    expect(short).toMatchObject({
      isError: true,
      text: "Give a summary of one or two sentences: what the piece is and what it can do. It is how the next session decides whether to open it.",
    });
  });

  it("is found, read, updated and archived", async () => {
    const { id } = await saveComponent("findable-rig");
    expect(stableText(await mcpOk("search_components", { project: str(project.id), query: "findable" }))).toMatchInlineSnapshot(`
      "1 component. Open one with get_component.

      - \`findable-rig\` **Component findable-rig** (character, v1, not used yet): A mascot rig with blinking eyes and three poses for intros. Use when: The mascot appears."
    `);
    await expect(stableText(await mcpOk("get_component", { component: "findable-rig" }))).toMatchFileSnapshot("__snapshots__/get_component.md");
    expect(await mcpOk("read_component_file", { component: "findable-rig", path: "index.tsx" })).toContain("export const Mascot");
    expect(
      stableText(await mcpOk("update_component", { component: "findable-rig", always_use: true, note: "The mascot is in every video" })),
    ).toMatchInlineSnapshot(
      `"Saved. - \`findable-rig\` **Component findable-rig** (character, v1, not used yet): A mascot rig with blinking eyes and three poses for intros. Use when: The mascot appears. **Always use.**"`,
    );

    const patched = obj((await apiOk("PATCH", `/api/components/${id}`, { cookie: member, body: { status: "retired" } })).component);
    expect(patched).toMatchObject({ status: "retired" });
    const listed = arr((await apiOk("GET", `/api/components?project=${str(project.id)}`, { cookie: member })).components);
    expect(listed.some((c) => obj(c).id === id)).toBe(false);
    const withRetired = arr((await apiOk("GET", `/api/components?project=${str(project.id)}&retired=1`, { cookie: member })).components);
    expect(withRetired.some((c) => obj(c).id === id)).toBe(true);
    expect(await apiOk("DELETE", `/api/components/${id}`, { cookie: member })).toEqual({ ok: true });
    expect((await api("GET", `/api/components/${id}`, { cookie: member })).status).toBe(404);
  });

  it("restores an earlier version", async () => {
    const first = await saveComponent("versioned-rig");
    const reply = await mcpOk("save_component", { component: "versioned-rig" });
    const second = await uploadPackage(
      linksIn(reply)[0],
      [
        { path: "remotion/src/components/versioned-rig/COMPONENT.md", content: longDoc("Component versioned-rig, v2") },
        { path: "remotion/src/components/versioned-rig/index.tsx", content: "export const Mascot = () => 'v2';\n" },
      ],
      "Second pose added, old calls keep working",
    );
    expect(second).toMatchObject({ ok: true, version: 2 });
    expect(stableText(await mcpOk("restore_component", { component: first.id, version: 1 }))).toMatchInlineSnapshot(
      `"Restored. \`versioned-rig\` is now at version 3, with the files of version 1."`,
    );
    expect(await mcpCall("restore_component", { component: first.id, version: 3 })).toMatchObject({
      isError: true,
      text: "Version 3 is already the current one.",
    });
  });
});

describe("packages and the components they use", () => {
  it("records the components a saved source names in its meta, and shows the use on the component", async () => {
    const component = await saveComponent("used-rig");
    const reply = await mcpOk("save_video_source", { project: str(project.id), title: "Uses a rig" });
    const [sourceId] = idsIn(reply, "src");
    const commit = await uploadPackage(
      linksIn(reply)[0],
      [
        { path: "remotion/src/test-video/SOURCE.md", content: longDoc("Uses a rig") },
        { path: "remotion/src/test-video/Main.tsx", content: "export const Main = () => 'rig';\n" },
      ],
      "Saved by a test",
      { components: [{ slug: "used-rig", version: 1, modified: true }, { slug: "no-such-rig", version: 1 }, { slug: "used-rig" }] },
    );
    expect(commit).toMatchObject({ ok: true, version: 1 });

    const view = await apiOk("GET", `/api/components/${component.id}`, { cookie: member });
    expect(arr(view.uses).map((u) => stable(obj(u)))).toEqual([
      { version: 1, sourceId: "<src-id>", sourceVersion: 1, modified: true, usedAt: "<time>", title: "Uses a rig", projectName: "Package project" },
    ]);
    expect(obj(view.component)).toMatchObject({ uses: 1 });
    expect(arr(view.versions).map((v) => obj(v).uses)).toEqual([1]);
    expect(await mcpOk("get_component", { component: "used-rig" })).toContain(
      `- \`${sourceId}\` Uses a rig (Package project, component v1, copy was changed in the video)`,
    );
  });

  it("keeps a media file that is in no library as a name and hash only", async () => {
    const reply = await mcpOk("save_video_source", { project: str(project.id), title: "Loose picture" });
    const [id] = idsIn(reply, "src");
    const commit = await uploadPackage(linksIn(reply)[0], [
      { path: "remotion/src/test-video/SOURCE.md", content: longDoc("Loose picture") },
      { path: "remotion/public/loose.png", content: "not really a png" },
    ]);
    expect(commit).toMatchObject({ ok: true, version: 1, unlinked: ["remotion/public/loose.png"], size: 385 });
    const file = await api("GET", `/api/sources/${id}/file?path=loose.png`, { cookie: member });
    expect(file.status).toBe(404);
    expect(file.json).toEqual({
      error:
        "remotion/public/loose.png is a media file that was in no library when the package was saved, so only its name and hash are kept. SOURCE.md says where it comes from.",
    });
    expect(await mcpOk("read_source_file", { source: id, path: "loose.png" })).toContain("It has no pointer: it was in no library when the package was saved.");
  });

  it("points a picture at the library image its images.json names, and sends a session to get_images for it", async () => {
    await mcpOk("add_image", {
      kind: "photo",
      name: "Package tower",
      description: "A tower",
      file_url: "https://upload.example/tower.jpg",
      source_url: "https://example.org/tower",
      search_terms: "tower photo",
      source: "Example",
      license: "CC0",
      rights: "free",
    });
    const reply = await mcpOk("save_video_source", { project: str(project.id), title: "Linked picture" });
    const [id] = idsIn(reply, "src");
    const commit = await uploadPackage(linksIn(reply)[0], [
      { path: "remotion/src/test-video/SOURCE.md", content: longDoc("Linked picture") },
      { path: "projects/01-x/images/tower.jpg", content: "a picture", image: "package-tower" },
      { path: "projects/01-x/images/other.jpg", content: "another picture", image: "no-such-image" },
    ]);
    expect(commit).toMatchObject({
      ok: true,
      unlinked: ["projects/01-x/images/other.jpg"],
      reused: ["projects/01-x/images/tower.jpg = library image package-tower"],
    });
    const file = await api("GET", `/api/sources/${id}/file?path=tower.jpg`, { cookie: member });
    expect(file.status).toBe(404);
    expect(str(obj(file.json).error)).toContain("is library image `package-tower`, which keeps a link, not a file. Get it with get_images");
    expect(await mcpOk("get_video_source", { source: id })).toContain("- Images, with `get_images`: `package-tower`");
  });

  it("shows an earlier version on request, and refuses a version that does not exist", async () => {
    const first = await saveSource("Two versions");
    const second = await uploadPackage(linksIn(await mcpOk("save_video_source", { source: first.id, summary: "Now longer" }))[0], [
      { path: "remotion/src/test-video/SOURCE.md", content: longDoc("Two versions") },
      { path: "remotion/src/test-video/Main.tsx", content: "export const Main = () => 'v2';\n" },
    ]);
    expect(second).toMatchObject({ ok: true, version: 2, newBytes: 32 });
    const old = await apiOk("GET", `/api/sources/${first.id}?version=1`, { cookie: member });
    expect(obj(old.shown).version).toBe(1);
    expect(obj(old.source)).toMatchObject({ version: 2, summary: "Now longer" });
    expect(arr(old.versions).map((v) => obj(v).version)).toEqual([2, 1]);
    expect((await api("GET", `/api/sources/${first.id}/file?path=Main.tsx&version=1`, { cookie: member })).text).toBe("export const Main = () => null;\n");
    const missing = await api("GET", `/api/sources/${first.id}?version=9`, { cookie: member });
    expect(missing.status).toBe(404);
    expect(missing.json).toEqual({ error: `The source ${first.id} has no version 9.` });
  });
});

describe("fetching packages through their signed links", () => {
  const sub = (link: string, part: string, query = "") => {
    const [path, search] = link.split("?");
    return `${path}/${part}?${search}${query}`;
  };

  it("restores a source the way restore-source.mjs does: the manifest, then each file", async () => {
    const { id } = await saveSource("Restorable source");
    const link = linksIn(await mcpOk("get_video_source", { source: id })).find((l) => l.startsWith(`/api/dl/sources/${id}?`)) ?? "";
    const manifest = await apiOk("GET", sub(link, "manifest"));
    expect(stable(manifest)).toMatchInlineSnapshot(`
      {
        "files": [
          {
            "origin": "blob",
            "path": "remotion/src/test-video/Main.tsx",
            "sha256": "<sha256>",
            "size": 32,
          },
          {
            "origin": "blob",
            "path": "remotion/src/test-video/SOURCE.md",
            "sha256": "<sha256>",
            "size": 389,
          },
        ],
        "id": "<src-id>",
        "meta": {},
        "title": "Restorable source",
        "version": 1,
      }
    `);
    const file = await api("GET", sub(link, "file", "&path=remotion/src/test-video/Main.tsx"));
    expect(file.text).toBe("export const Main = () => null;\n");
    expect((await api("GET", sub(link.replace(/sig=[^&]+/, "sig=wrong"), "manifest"))).status).toBe(403);
  });

  it("fetches a component the way get-component.mjs does, and stores its preview picture", async () => {
    const { id, reply } = await saveComponent("fetchable-rig");
    const preview = await api("PUT", sub(linksIn(reply)[0], "preview"), { body: pngBytes(), headers: { "content-type": "image/png" } });
    expect(stable(preview.json)).toMatchInlineSnapshot(`
      {
        "ok": true,
        "size": 70,
      }
    `);
    expect((await api("GET", `/api/components/${id}/preview`, { cookie: member })).bytes).toEqual(pngBytes());

    const link = linksIn(await mcpOk("get_component", { component: id })).find((l) => l.startsWith(`/api/dl/components/${id}?`)) ?? "";
    const manifest = await apiOk("GET", sub(link, "manifest"));
    expect(manifest).toMatchObject({ id, slug: "fetchable-rig", version: 1, current: 1 });
    const file = await api("GET", sub(link, "file", "&path=remotion/src/components/fetchable-rig/index.tsx"));
    expect(file.text).toBe("export const Mascot = () => null;\n");
    const inDashboard = await api("GET", `/api/components/${id}/file?path=index.tsx`, { cookie: member });
    expect(inDashboard.text).toBe("export const Mascot = () => null;\n");
  });
});
