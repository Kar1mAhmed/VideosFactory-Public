// MCP tools for components: reusable code pieces kept as versioned packages, so
// a session on any machine can find, read, fetch, save and update them.
// Listed in mcp/registry.ts. The method is the Components skill.
import { toBase64 } from "../../mcp/format";
import { S, VERSION, obj } from "../../mcp/schema";
import type { Tool } from "../../mcp/types";
import type { Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { sizeInBytes as bytes } from "../../platform/format";
import { text } from "../../platform/validate";
import { signLink } from "../settings";
import { mediaKind, pointerHelp } from "../sources";
import { componentLine } from "./components.markdown";
import type { ComponentRow } from "./components.repo";
import {
  COMPONENT_KINDS,
  componentDirs,
  componentUses,
  editComponent,
  findComponentFile,
  getComponentRow,
  listComponentVersions,
  loadComponent,
  readComponentPreview,
  readComponentText,
  registerComponent,
  restoreComponentVersion,
  searchProjectComponents,
  updateComponent,
} from "./components.service";
import { componentUseView, componentVersionView, componentView } from "./components.view";

const COMPONENT = S("Component slug (e.g. manqool-mascot) or id (cmp_…)");
const KIND = {
  type: "string",
  enum: [...COMPONENT_KINDS],
  description: "character, set, prop, camera, type (a text treatment), effect, audio, or helper (code with no picture: a cue player, lip sync, a counter)",
};

const signed = (env: Env, origin: string, purpose: "put" | "get", id: string) =>
  signLink(env, { origin: origin, purpose: purpose, id: id, minutes: 240, path: "components" });

async function saveCommand(env: Env, origin: string, row: ComponentRow): Promise<string> {
  const dirs = componentDirs(row.slug);
  return `Put the code in \`${dirs.src}\` (entry file \`index.tsx\`, the docs in \`COMPONENT.md\`, the demo in \`demo.tsx\`), then from the root of the renderer repo:\n\n\`\`\`bash\nnode scripts/save-component.mjs ${row.slug} --note "<what this version is or changes>" --preview <still.png> --to "${await signed(env, origin, "put", row.id)}"\n\`\`\`\n\nAdd \`--dry-run\` first to see the file list and what the checks say. \`--preview\` is a still of the demo composition (PNG, JPG or WebP, up to 1.5 MB); pass it on the first save and whenever the look changes. Only code and text are uploaded: a sound or image the component plays is saved as a pointer to its library, so add it there first. The link works for four hours.`;
}

export const componentTools: Tool[] = [
  {
    name: "search_components",
    description:
      'Find reusable components: character rigs, sets, props, effects, type treatments and helpers saved as fetchable code. Pass the `project` to see its components, which are the only ones its videos use; add `query` words to narrow by what a piece is or does ("mascot", "stamp", "counter", "lip sync"). Use it before building anything a video before this one may already have. No code is returned: open a result with get_component.',
    inputSchema: obj(
      {
        project: S("Project id, slug or name"),
        query: S("Words to look for in the name, summary, use notes and COMPONENT.md; every word must appear"),
        kind: KIND,
        include_retired: { type: "boolean", description: "Also list retired components. Default false." },
      },
      ["project"],
    ),
    run: async (env, a) => {
      const all = (
        await searchProjectComponents(env, a.project, {
          query: text(a.query, 120) || undefined,
          kind: text(a.kind, 20) || undefined,
          includeRetired: a.include_retired === true,
        })
      ).map(componentView);
      if (!all.length)
        return `No component matches. ${a.query ? "Try fewer or different words. " : ""}Pieces of earlier videos that were never saved as components are in their source packages: \`list_video_sources\` with \`query\` finds them, and \`read_source_file\` reads one.`;
      return `${all.length} component${all.length === 1 ? "" : "s"}. Open one with get_component.\n\n${all.map((c) => `${componentLine(c)}${c.alwaysUse ? " **Always use.**" : ""}`).join("\n")}`;
    },
  },
  {
    name: "get_component",
    description:
      "Open one component: what it is, when to use it and when not, its COMPONENT.md (props, variants, a usage example, limits), its files, versions, which videos used it, its preview picture, and the command that fetches its code into the renderer repo. Read it before deciding to use, extend or pass over a component.",
    inputSchema: obj({ component: COMPONENT, version: VERSION }, ["component"]),
    run: async (env, a, actor) => {
      const loaded = await loadComponent(env, a.component, a.version);
      const { component: c, version, files, meta } = loaded;
      const view = componentView(c);
      const [versions, uses] = await Promise.all([
        listComponentVersions(env, c.id).then((rows) => rows.map(componentVersionView)),
        componentUses(env, c.id).then((rows) => rows.map(componentUseView)),
      ]);
      const url = `${await signed(env, actor.origin ?? "", "get", c.id)}&version=${version.version}`;
      const dirs = componentDirs(c.slug);
      const requires = Array.isArray(meta.requires) ? (meta.requires as { slug?: string; version?: number }[]).filter((r) => r?.slug) : [];
      const repo = Array.isArray(meta.repoImports) ? (meta.repoImports as string[]) : [];
      const media = files.filter((f) => mediaKind(f.path));
      const doc = [
        `# Component \`${c.slug}\`: ${c.name}`,
        `${c.kind}, project ${c.project_name ?? c.project_id}, version ${version.version} of ${c.current_version} (${version.file_count} files, ${bytes(version.size)}), saved ${version.created_at.slice(0, 10)}${version.note ? `: ${version.note}` : ""}. Id \`${c.id}\`.${c.status === "retired" ? " **Retired**: kept for old videos, not for new ones." : ""}${view.alwaysUse ? " **Always use**: a person made this piece binding for every video of its project." : ""}`,
        c.summary,
        c.use_when ? `**Use when:** ${c.use_when}` : "",
        c.avoid_when ? `**Not for:** ${c.avoid_when}` : "",
        c.forked_from ? `A variant of \`${c.forked_from}\` v${c.forked_version}.` : "",
        c.origin_source ? `Lifted from the video source \`${c.origin_source}\`.` : "",
        `## Fetch\n\nFrom the root of the renderer repo:\n\n\`\`\`bash\nnode scripts/get-component.mjs "${url}"\n\`\`\`\n\nIt writes the code to \`${dirs.src}\`, fetches any media to \`${dirs.pub}\`, and leaves a stamp (\`.component.json\`) that says which version the folder holds. Import from \`../components/${c.slug}\` in the video. The copy is the video's own from then on: a later version of the component does not change a video already made. It will not overwrite a folder that was edited unless you add \`--force\`. The link works for four hours. To read one file without fetching, use read_component_file.`,
        requires.length
          ? `## Needs these components\n\n${requires.map((r) => `- \`${r.slug}\`${r.version ? ` (v${r.version} when saved)` : ""}`).join("\n")}\n\nFetch each of them too.`
          : "",
        repo.length ? `## Needs from the renderer repo\n\n${repo.map((p) => `- \`${p}\``).join("\n")}` : "",
        `## Files\n\n${files
          .filter((f) => !mediaKind(f.path))
          .map((f) => `- \`${f.path}\` (${bytes(f.size)})`)
          .join("\n")}`,
        media.length ? `## Media (pointers, fetched by the command above)\n\n${media.map((f) => `- \`${f.path}\`: ${pointerHelp(f.origin)}`).join("\n")}` : "",
        versions.length > 1
          ? `## Versions\n\n${versions.map((v) => `- v${v.version}, ${v.createdAt.slice(0, 10)}${v.uses ? `, in ${v.uses} video${v.uses === 1 ? "" : "s"}` : ""}${v.note ? `: ${v.note}` : ""}`).join("\n")}`
          : "",
        uses.length
          ? `## Used in\n\n${uses
              .slice(0, 20)
              .map((u) => `- \`${u.sourceId}\` ${u.title} (${u.projectName}, component v${u.version}${u.modified ? ", copy was changed in the video" : ""})`)
              .join("\n")}`
          : "## Used in\n\nNo saved video has used it yet.",
        `## COMPONENT.md\n\n${version.docs_md}`,
      ]
        .filter(Boolean)
        .join("\n\n");
      if (!c.preview_key) return `${doc}\n\nNo preview picture was saved for it.`;
      const preview = await readComponentPreview(env, c);
      if (!preview) return doc;
      return [
        { type: "text", text: doc },
        { type: "image", data: toBase64(preview), mimeType: c.preview_type ?? "image/png" },
      ];
    },
  },
  {
    name: "read_component_file",
    description:
      "Read one code or text file of a component without fetching it. Pass the path from get_component; a file name is enough when only one file has it.",
    inputSchema: obj({ component: COMPONENT, path: S("File path or name, e.g. index.tsx"), version: VERSION }, ["component", "path"]),
    run: async (env, a) => {
      const loaded = await loadComponent(env, a.component, a.version);
      const file = findComponentFile(loaded, text(a.path, 300));
      if (mediaKind(file.path))
        return `\`${file.path}\` is media, so the component holds a pointer, not the file. It is ${pointerHelp(file.origin)}. The fetch command from get_component gets it.`;
      const body = await readComponentText(env, file);
      const max = 120000;
      return `\`${file.path}\` (${loaded.component.slug} v${loaded.version.version}, ${bytes(file.size)})\n\n\`\`\`\n${body.slice(0, max)}\n\`\`\`${body.length > max ? `\n\nCut at ${max} characters of ${body.length}. Fetch the component to read the rest.` : ""}`;
    },
  },
  {
    name: "save_component",
    description:
      "Save a reusable piece as a component, or save a new version of one. For a new component pass project, name, kind, summary and use_when; for a new version pass `component`. It registers the component and returns the command that uploads the code from remotion/src/components/<slug>/. Save a piece only when it passes the test in the Components skill: part of the channel's identity, about to be built or copied a second time, or a costly rig or engine not tied to one script. A new version must keep videos' existing calls working (new props get defaults); a different look that must live beside the old one is a new component with `fork_of`. Changing the look of an Always use component needs a person's OK first.",
    inputSchema: obj({
      component: S("An existing component's slug or id, to save a new version of it"),
      name: S('Name, e.g. "Manqool mascot". Needed for a new component.'),
      slug: S("Folder name in lowercase Latin letters, digits and hyphens, e.g. manqool-mascot. Default: made from the name."),
      kind: KIND,
      project: S("Project id, slug or name: the project the component belongs to. Needed for a new component."),
      summary: S(
        "One or two sentences: what the piece is and what it can do (poses, variants, what its props change). The next session decides from this line whether to open it.",
      ),
      use_when: S("The shots or needs it fits, in a few words"),
      avoid_when: S("What it cannot do, or where rebuilding is the better choice"),
      from_source: S("The video source (src_…) it was lifted from, if any"),
      fork_of: S("The component of the same project this one is a variant of, if any"),
    }),
    run: async (env, a, actor) => {
      const origin = actor.origin ?? "";
      if (a.component) {
        let row = await getComponentRow(env, a.component);
        const patch: Record<string, unknown> = {};
        for (const [arg, field] of [
          ["name", "name"],
          ["kind", "kind"],
          ["summary", "summary"],
          ["use_when", "useWhen"],
          ["avoid_when", "avoidWhen"],
        ] as const)
          if (a[arg] !== undefined) patch[field] = a[arg];
        if (Object.keys(patch).length) row = await updateComponent(env, row.id, patch);
        return `Component \`${row.slug}\` (${row.name}) is at version ${row.current_version}; the next save makes version ${row.current_version + 1}, unless no file changed.${row.always_use ? " It is marked Always use: a change to how it looks needs a person's OK before you save." : ""} ${await saveCommand(env, origin, row)}`;
      }
      if (!a.name)
        throw fail(400, "For a new component pass project, name, kind, summary and use_when. To save a new version of an existing one pass component.");
      const row = await registerComponent(
        env,
        {
          name: a.name,
          slug: a.slug,
          kind: a.kind,
          project: a.project,
          summary: a.summary,
          useWhen: a.use_when,
          avoidWhen: a.avoid_when,
          originSource: a.from_source,
          forkOf: a.fork_of,
        },
        actor,
      );
      return `Registered component \`${row.slug}\` (id \`${row.id}\`, ${row.kind}, project ${row.project_name ?? row.project_id}). Nothing is stored until the upload runs. ${await saveCommand(env, origin, row)}`;
    },
  },
  {
    name: "update_component",
    description:
      "Change what is written about a component, or its status, without touching its code: name, kind, summary, use_when, avoid_when, always_use, status. Set `always_use` only when a person said every video of the project must use this piece. Set status `retired` when a piece should not go into new videos; old videos keep their copies.",
    inputSchema: obj(
      {
        component: COMPONENT,
        name: S("New name"),
        kind: KIND,
        summary: S("New summary"),
        use_when: S("New use notes"),
        avoid_when: S("New limits"),
        always_use: { type: "boolean", description: "Binding for every video of its project. Only on a person's word." },
        status: { type: "string", enum: ["active", "retired"] },
        note: S("Why, in one line"),
      },
      ["component"],
    ),
    run: async (env, a, actor) => {
      const changes = {
        name: a.name,
        kind: a.kind,
        summary: a.summary,
        useWhen: a.use_when,
        avoidWhen: a.avoid_when,
        alwaysUse: a.always_use,
        status: a.status,
      };
      const row = await editComponent(env, { component: a.component, changes, note: a.note ? text(a.note, 120) : undefined }, actor);
      return `Saved. ${componentLine(componentView(row))}${row.always_use ? " **Always use.**" : ""}`;
    },
  },
  {
    name: "restore_component",
    description:
      "Bring back an older version of a component. It is saved as a new version, so nothing is lost. Use it when a person asks to undo a component change. Videos already made are not affected: each keeps the copy it was built with.",
    inputSchema: obj({ component: COMPONENT, version: { type: "integer", description: "The version to bring back" } }, ["component", "version"]),
    run: async (env, a, actor) => {
      const done = await restoreComponentVersion(env, a.component, a.version, actor);
      return `Restored. \`${done.component.slug}\` is now at version ${done.version}, with the files of version ${a.version}.`;
    },
  },
];
