// MCP tools of styles: the style library: list, read, assets (inline or through a signed upload link), create, update, versions, restore, publish. Listed in mcp/registry.ts.
import { MIN_EXAMPLE_FRAMES, exampleFrameCount, normalizePackage } from "../../../../shared/domain/style";
import { json, toBase64 } from "../../mcp/format";
import { S, obj } from "../../mcp/schema";
import type { Content, Tool } from "../../mcp/types";
import type { Env } from "../../platform/env";
import { optionalString, text } from "../../platform/validate";
import { addLibraryStyle, addStyleAsset, patchStyle, publishStyle, readStyleAsset, restoreStyleVersion, styleUploadLink } from "./library.service";
import { styleMarkdown } from "./styles.markdown";
import { getStyleRow, listStyles, listVersions, loadStyle } from "./styles.service";
import { styleListItem } from "./styles.view";

/** The upload instructions create_style and get_style_upload_link give: one curl per picture, through a signed link. */
async function uploadInstructions(env: Env, styleId: string, origin: string, by: string, have: number): Promise<string> {
  const url = `${await styleUploadLink(env, origin, styleId)}&by=${encodeURIComponent(by.slice(0, 60))}`;
  const missing = Math.max(0, MIN_EXAMPLE_FRAMES - have);
  const need = missing
    ? `**This style has ${have} of the ${MIN_EXAMPLE_FRAMES} example frames it needs. Until it has them, no project can pick it and it cannot be published.** Upload ${missing} more now, before you end your turn.`
    : `It has ${have} example frames, so it is ready.`;
  return `${need}

Example frames are real 9:16 frames of the style (renders of a Remotion sample or stills from a video made in it), never a drawing made to look like one. Export JPG or WebP, up to 8 MB. Upload each picture with its own command (the link works for two hours, for any number of pictures to this style); kind is example, reference, character or texture:

\`\`\`bash
curl -fsS -F "file=@frame-1.jpg" -F "kind=example" -F "caption=What the frame shows and which rule of the style it demonstrates" "${url}"
\`\`\`

Each reply says how many example frames the style has and how many are still missing. Check with get_style afterwards.`;
}

export const styleTools: Tool[] = [
  {
    name: "list_styles",
    description: `List the styles in the shared library with their summaries and what each is best for. \`ready\` is false for a style with fewer than ${MIN_EXAMPLE_FRAMES} example frames: a project cannot pick it until its frames are uploaded (get_style_upload_link).`,
    inputSchema: obj({}),
    run: async (env, _args, actor) =>
      json(
        (await listStyles(env, "library", actor.creatorId)).map(styleListItem).map((s) => ({
          id: s.id,
          slug: s.slug,
          name: s.name,
          version: s.version,
          summary: s.summary,
          tagline: s.tokens.identity.tagline,
          bestFor: s.tokens.identity.bestFor,
          avoidFor: s.tokens.identity.avoidFor,
          technique: s.tokens.rendering.technique,
          frames: s.frames,
          // A style without its example frames cannot be picked by a project yet.
          ready: s.frames >= MIN_EXAMPLE_FRAMES,
        })),
      ),
  },
  {
    name: "get_style",
    description:
      "The full package of one style: contract, tokens, theme module, guides and example frames. Use a library slug, or a style id (a project's own style id is in its brief).",
    inputSchema: obj({ style: S("Style id or library slug"), version: { type: "integer", description: "A past version. Default: the current one." } }, [
      "style",
    ]),
    run: async (env, a) => styleMarkdown(await loadStyle(env, text(a.style, 80), typeof a.version === "number" ? a.version : undefined)),
  },
  {
    name: "get_style_asset",
    description: "Fetch one example frame or reference image of a style so you can look at it.",
    inputSchema: obj({ style: S("Style id or library slug"), asset_id: S("The asset id from the style package") }, ["style", "asset_id"]),
    run: async (env, a): Promise<Content[]> => {
      const asset = await readStyleAsset(env, { style: text(a.style, 80), assetId: a.asset_id });
      if (asset.picture.kind === "svg")
        return [
          { type: "text", text: asset.caption },
          { type: "text", text: asset.picture.text },
        ];
      return [
        { type: "text", text: asset.caption },
        { type: "image", data: toBase64(asset.picture.bytes), mimeType: asset.contentType },
      ];
    },
  },
  {
    name: "create_style",
    description: `Add a style to the shared library, either as a copy of an existing style (base_style) or from a full package. Follow it with update_style to fill in details. A style is not finished until it has at least ${MIN_EXAMPLE_FRAMES} example frames: the reply gives the upload command, and you must upload the frames in the same piece of work. Until then no project can pick the style and it cannot be published.`,
    inputSchema: obj(
      {
        name: S("Style name"),
        summary: S("One or two sentences"),
        base_style: S("Style id or slug to copy"),
        package: { type: "object", description: "Optional {tokens, docs, components} to start from" },
      },
      ["name"],
    ),
    run: async (env, a, actor) => {
      const style = await addLibraryStyle(
        env,
        {
          name: text(a.name, 80),
          summary: text(a.summary, 400),
          fromStyleId: text(a.base_style, 80),
          package: normalizePackage(a.package),
          note: "Created by Claude",
        },
        actor,
      );
      const have = exampleFrameCount((await loadStyle(env, style.id)).package.assets);
      return `Created **${style.name}** (slug \`${style.slug}\`, id \`${style.id}\`, version 1).\n\n${await uploadInstructions(env, style.id, actor.origin ?? "", actor.name, have)}`;
    },
  },
  {
    name: "update_style",
    description:
      "Save a new version of a style. Pass only what changes: `tokens` is merged into the current tokens (objects merge, arrays such as palette replace whole), `docs` adds or replaces guides by id, `remove_docs` deletes guides. Always give a `note` saying what changed and why. Editing a project's style changes only that project.",
    inputSchema: obj(
      {
        style: S("Style id or library slug"),
        note: S("What changed and why"),
        name: S("New name"),
        summary: S("New summary"),
        tokens: { type: "object", description: "Partial tokens to merge" },
        docs: {
          type: "array",
          items: obj({ id: S("guide, characters, motion, sound or a custom id"), title: S("Title"), body: S("Markdown") }, ["id", "body"]),
        },
        remove_docs: { type: "array", items: { type: "string" } },
        components: {
          type: "array",
          items: { type: "object" },
          description: "Older pointer notes only: {kind, name, path, notes}. Reusable code is saved with save_component, not listed here.",
        },
      },
      ["style", "note"],
    ),
    run: async (env, a, actor) => {
      const saved = await patchStyle(
        env,
        text(a.style, 80),
        {
          name: optionalString(a.name),
          summary: optionalString(a.summary),
          tokens: a.tokens,
          docs: a.docs,
          removeDocs: a.remove_docs,
          components: a.components,
          note: a.note,
        },
        actor,
      );
      return json({ id: saved.style.id, name: saved.style.name, version: saved.version });
    },
  },
  {
    name: "add_style_asset",
    description:
      "Attach one small example frame or reference image to a style, sent inline as base64 (PNG, JPG, WebP, GIF or SVG, up to 1.5 MB). Saves a new version of the style. Prefer get_style_upload_link: it uploads files from disk with curl, up to 8 MB, without passing them through your context.",
    inputSchema: obj(
      {
        style: S("Style id or library slug"),
        kind: { type: "string", enum: ["example", "reference", "character", "texture"] },
        caption: S("What the image shows and which rule it demonstrates"),
        content_type: S("image/png, image/jpeg, image/webp, image/gif or image/svg+xml"),
        data_base64: S("The file, base64 encoded"),
      },
      ["style", "kind", "caption", "content_type", "data_base64"],
    ),
    run: async (env, a, actor) =>
      json(await addStyleAsset(env, text(a.style, 80), { kind: a.kind, caption: a.caption, contentType: a.content_type, dataBase64: a.data_base64 }, actor)),
  },
  {
    name: "get_style_upload_link",
    description: `A curl command that uploads example frames and other pictures of a style straight from disk (JPG, PNG, WebP, GIF or SVG, up to 8 MB each), with the style's current frame count. A library style needs at least ${MIN_EXAMPLE_FRAMES} example frames before a project can pick it or it can be published. Use it after create_style when the link expired, and whenever a style has too few frames.`,
    inputSchema: obj({ style: S("Style id or library slug") }, ["style"]),
    run: async (env, a, actor) => {
      const loaded = await loadStyle(env, text(a.style, 80));
      const have = exampleFrameCount(loaded.package.assets);
      return `Upload pictures to **${loaded.style.name}** (\`${loaded.style.id}\`).\n\n${await uploadInstructions(env, loaded.style.id, actor.origin ?? "", actor.name, have)}`;
    },
  },
];

export const styleVersionTools: Tool[] = [
  {
    name: "list_style_versions",
    description: "The saved versions of a style, newest first, with who saved each and the note. Read an old version with `get_style` and its `version`.",
    inputSchema: obj({ style: S("Style id or library slug") }, ["style"]),
    run: async (env, a) => {
      const style = await getStyleRow(env, text(a.style, 80));
      const list = await listVersions(env, style.id);
      return `# Versions of ${style.name} (current: ${style.current_version})\n\n${list.map((v) => `- v${v.version}, ${v.created_at.slice(0, 16).replace("T", " ")} UTC, ${v.created_by_name}${v.note ? `: ${v.note}` : ""}`).join("\n")}`;
    },
  },
  {
    name: "restore_style",
    description: "Bring back an older version of a style. It is saved as a new version, so nothing is lost. Use it when a person asks to undo a style change.",
    inputSchema: obj({ style: S("Style id or library slug"), version: { type: "integer", description: "The version to bring back" } }, ["style", "version"]),
    run: async (env, a, actor) => {
      const saved = await restoreStyleVersion(env, { style: text(a.style, 80), version: a.version }, actor);
      return `${saved.style.name} is now at version ${saved.version}, with the content of version ${String(a.version)}.`;
    },
  },
  {
    name: "publish_style",
    description: `Copy a project's own style into the shared library under a new name, so other projects can pick it. Use it when a person says a project's look should become a library style. Refused while the style has fewer than ${MIN_EXAMPLE_FRAMES} example frames: upload them first with get_style_upload_link.`,
    inputSchema: obj({ style: S("The style id to copy (a project's style id is in get_project)"), name: S("Name for the new library style") }, [
      "style",
      "name",
    ]),
    run: async (env, a, actor) => {
      const style = await publishStyle(env, text(a.style, 80), text(a.name, 80), actor);
      return `Added **${style.name}** to the library (slug \`${style.slug}\`, id \`${style.id}\`).`;
    },
  },
];
