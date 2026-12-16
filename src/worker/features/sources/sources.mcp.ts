// MCP tools for source packages: the code and documents a video was built
// from. A session saves a package after the final render and starts from one
// when it edits, translates or reuses a video. Listed in mcp/registry.ts.
import { S, VERSION, obj } from "../../mcp/schema";
import type { Tool } from "../../mcp/types";
import type { Env } from "../../platform/env";
import { sizeInBytes as bytes } from "../../platform/format";
import { text } from "../../platform/validate";
import { signLink } from "../settings";
import { type SourceFile, mediaKind, pointerHelp } from "./sources.rules";
import { RELATIONS, findFile, listSavedSources, listSourceVersions, loadSource, openSourceForSave, readSourceText, sourceLinks } from "./sources.service";
import { sourceLinksView, sourceVersionView, sourceView } from "./sources.view";

const SOURCE = S("Source id (src_…), or the id of a video made from it (vid_…)");

/** The package's media: where each file goes and what it points at. */
function mediaSection(files: SourceFile[]): string {
  const media = files.filter((f) => mediaKind(f.path));
  if (!media.length) return "";
  const slugs = (kind: string) => [...new Set(media.filter((f) => f.origin.startsWith(`${kind}:`)).map((f) => f.origin.slice(kind.length + 1)))];
  const [sounds, images, voices] = [slugs("sound"), slugs("image"), slugs("voiceover")];
  const loose = media.filter((f) => f.origin === "unlinked");
  return [
    "## Media\n\nNot stored in the package. Each file is a pointer; the restore command above fetches every one to the path shown.",
    `| Goes to | Pointer | Size |\n|---|---|---|\n${media.map((f) => `| \`${f.path}\` | ${f.origin === "unlinked" ? "none" : f.origin === "blob" ? "stored copy (saved before media became pointers)" : `\`${f.origin}\``} | ${bytes(f.size)} |`).join("\n")}`,
    "To get them one kind at a time, without a restore:",
    sounds.length ? `- Sounds, with \`get_sounds\`: ${sounds.map((s) => `\`${s}\``).join(", ")}` : "",
    images.length ? `- Images, with \`get_images\`: ${images.map((s) => `\`${s}\``).join(", ")}` : "",
    voices.length ? `- Voice, with \`get_voiceover\`: ${voices.map((s) => `\`${s}\``).join(", ")}` : "",
    loose.length
      ? `${loose.length} file${loose.length === 1 ? " has" : "s have"} no pointer (in no library when saved). SOURCE.md says how each is made or where it came from; once one is added to its library unchanged, this package points at it without a new save.`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

const signed = (env: Env, origin: string, purpose: "put" | "get", id: string) =>
  signLink(env, { origin: origin, purpose: purpose, id: id, minutes: 240, path: "sources" });

async function saveCommand(env: Env, origin: string, id: string, voiceover: string): Promise<string> {
  const url = `${await signed(env, origin, "put", id)}${voiceover ? `&vo=${encodeURIComponent(voiceover)}` : ""}`;
  return `From the root of the renderer repo, after writing \`SOURCE.md\` in the video's folder:\n\n\`\`\`bash\nnode scripts/save-source.mjs remotion/src/<video> --project-dir projects/<nn>-<name> --note "<what this version is>" --to "${url}"\n\`\`\`\n\nThe script collects the video's folder, every file it imports from elsewhere in \`remotion/src/\`, the audio and images it plays from \`remotion/public/\`, and the text files of the project folder. Only code and text are uploaded. A sound, image or voice file is never uploaded: it is saved as a pointer to the sound library, the image library or the voiceover. Sounds and voice are matched by their content; a picture is matched by the library slug written beside it in the project's \`images/images.json\` (\`"slug"\` on its entry), because the image library keeps links, not files. The script lists any media file it could not match; those are recorded by name only, so add the sound with \`add_sound\`, or record the picture with \`add_image\` and put its slug in \`images.json\`, and run the command again, unless a script of the package rebuilds them. Add \`--dry-run\` to see the file list without uploading. The link works for four hours.`;
}

export const sourceTools: Tool[] = [
  {
    name: "save_video_source",
    description:
      "Save the source of a video: the code, timings, cue sheet, plan and script it was built from, with its SOURCE.md. A package stores code and text only; its sounds, images and voice are pointers to their libraries. Call it after the final render and before add_video. It registers the package (or opens a new version of an existing one) and returns the command that uploads the files. For an edit of the same video pass `source` to add a version; for a translation or a video built on another one pass `made_from` so the new package links back.",
    inputSchema: obj(
      {
        project: S("Project id, slug or name. Needed for a new package."),
        title: S("The video's title. Needed for a new package."),
        summary: S("Two lines: what the video is and what is worth reusing from it (a character rig, a set, a way of showing numbers)"),
        language: S("Language code of the video, e.g. ar-EG. Defaults to the project's."),
        source: S("An existing source id, to save a new version of it (an edit of the same video)"),
        made_from: S("The source or video this one was built from (src_… or vid_…), for a translation or a remix"),
        relation: {
          type: "string",
          enum: [...RELATIONS],
          description:
            "How it relates to made_from: translation (same video, other language), remix (new idea on the same code), edit (a changed copy kept apart from the original). Default remix.",
        },
        voiceover: S("Id of the voiceover from add_voiceover, so its audio is linked instead of stored twice"),
      },
      [],
    ),
    run: async (env, a, actor) => {
      const origin = actor.origin ?? "";
      const voiceover = text(a.voiceover, 60);
      const { row, created } = await openSourceForSave(
        env,
        { source: a.source, project: a.project, title: a.title, summary: a.summary, language: a.language, madeFrom: a.made_from, relation: a.relation },
        actor,
      );
      if (!created)
        return `Source \`${row.id}\` (${row.title}) is at version ${row.current_version}; the next save makes version ${row.current_version + 1}, unless no file changed. ${await saveCommand(env, origin, row.id, voiceover)}`;
      return `Registered source \`${row.id}\` for ${row.project_name}${row.parent_id ? ` (${row.relation} of \`${row.parent_id}\` v${row.parent_version})` : ""}. Nothing is stored until the upload runs. ${await saveCommand(env, origin, row.id, voiceover)}\n\nThen pass \`${row.id}\` as \`source\` when you call add_video.`;
    },
  },
  {
    name: "get_video_source",
    description:
      "Open the source package of a video: its SOURCE.md, how it is rendered, the file list, the versions, what it was made from and what was made from it, and the command that restores the files into the renderer repo. Start here for any change to an existing video, a version in another language, or a new video that reuses its code.",
    inputSchema: obj({ source: SOURCE, version: VERSION }, ["source"]),
    run: async (env, a, actor) => {
      const loaded = await loadSource(env, text(a.source, 60), a.version);
      const { source, version, files, meta } = loaded;
      const [versions, links] = await Promise.all([
        listSourceVersions(env, source.id).then((rows) => rows.map(sourceVersionView)),
        sourceLinks(env, source.id).then(sourceLinksView),
      ]);
      const url = `${await signed(env, actor.origin ?? "", "get", source.id)}&version=${version.version}`;
      const metaLines = Object.entries(meta)
        .filter(([, v]) => v !== null && v !== "" && typeof v !== "object")
        .map(([k, v]) => `- ${k}: ${String(v)}`);
      const root = meta.root && typeof meta.root === "object" ? (meta.root as { imports?: string[]; compositions?: string[] }) : null;
      return [
        `# Source \`${source.id}\`: ${source.title}`,
        `${source.project_name}, ${source.language || "language not set"}, version ${version.version} of ${source.current_version} (${version.file_count} files, ${bytes(version.size)}), saved ${version.created_at.slice(0, 10)}${version.note ? `: ${version.note}` : ""}.${source.summary ? `\n\n${source.summary}` : ""}`,
        source.parent_id ? `Made from \`${source.parent_id}\` v${source.parent_version} (${source.parent_title ?? "removed"}) as a ${source.relation}.` : "",
        links.children.length
          ? `Made from this one:\n${links.children.map((c) => `- \`${c.id}\` ${c.title} (${c.relation}, ${c.language}, from v${c.fromVersion})`).join("\n")}`
          : "",
        links.videos.length
          ? `Videos rendered from it:\n${links.videos.map((v) => `- \`${v.id}\` ${v.title} (${v.status}, source v${v.sourceVersion}${v.fileRemoved ? ", MP4 removed" : v.hasFile ? "" : ", no file"})`).join("\n")}`
          : "No video is linked to it yet.",
        versions.length > 1
          ? `Versions:\n${versions.map((v) => `- v${v.version}, ${v.createdAt.slice(0, 10)}, ${v.fileCount} files${v.note ? `: ${v.note}` : ""}`).join("\n")}`
          : "",
        `## Restore\n\nFrom the root of the renderer repo:\n\n\`\`\`bash\nnode scripts/restore-source.mjs "${url}"\n\`\`\`\n\nIt writes each file back to its path, fetches every sound, image and voice file from its library, lists the media files the package has no pointer for, and prints the lines to put back in \`Root.tsx\` and \`package.json\`. It will not overwrite a file that differs unless you add \`--force\`; \`--into <folder>\` restores somewhere else. The link works for four hours. To answer a question or copy one piece, \`read_source_file\` is enough.`,
        metaLines.length ? `## Build\n\n${metaLines.join("\n")}` : "",
        root?.imports?.length || root?.compositions?.length
          ? `## Registration in Root.tsx\n\n\`\`\`tsx\n${[...(root.imports ?? []), ...(root.compositions ?? [])].join("\n")}\n\`\`\``
          : "",
        `## Files\n\nCode and text, stored in the package:\n\n${files
          .filter((f) => !mediaKind(f.path))
          .map((f) => `- \`${f.path}\` (${bytes(f.size)})`)
          .join("\n")}`,
        mediaSection(files),
        `## SOURCE.md\n\n${version.docs_md}`,
      ]
        .filter(Boolean)
        .join("\n\n");
    },
  },
  {
    name: "read_source_file",
    description:
      "Read one text file of a source package (code, JSON, markdown) without restoring it. Pass the path from get_video_source; a file name is enough when only one file has it. For a media file it answers with the pointer and how to get the file.",
    inputSchema: obj({ source: SOURCE, path: S("File path inside the package, e.g. remotion/src/batar/sets.tsx"), version: VERSION }, ["source", "path"]),
    run: async (env, a) => {
      const loaded = await loadSource(env, text(a.source, 60), a.version);
      const file = findFile(loaded, text(a.path, 300));
      if (mediaKind(file.path))
        return `\`${file.path}\` (${loaded.source.id} v${loaded.version.version}, ${bytes(file.size)}, sha256 ${file.sha256}) is media, so the package holds a pointer, not the file. ${file.origin === "unlinked" ? "It has no pointer: it was in no library when the package was saved. SOURCE.md says how it is made or where it came from." : `It is ${pointerHelp(file.origin)}. Save it to that path, or run the restore command from get_video_source to fetch every media file at once.`}`;
      const body = await readSourceText(env, file);
      const max = 120000;
      return `\`${file.path}\` (${loaded.source.id} v${loaded.version.version}, ${bytes(file.size)})\n\n\`\`\`\n${body.slice(0, max)}\n\`\`\`${body.length > max ? `\n\nCut at ${max} characters of ${body.length}. Restore the package to read the rest.` : ""}`;
    },
  },
  {
    name: "list_video_sources",
    description:
      'Find saved source packages, newest first, for one project or all: id, title, language, version, size and summary. `query` looks in the title, the summary and SOURCE.md, so it finds a package by what it contains ("cat rig", "papyrus", "counter"). Use it before building something that an earlier video may already have.',
    inputSchema: obj({
      project: S("Project id, slug or name. Leave out for every project."),
      query: S("Words to look for; every word must appear"),
      language: S("Only this language code"),
      limit: { type: "number", description: "How many, 1 to 100. Default 30." },
    }),
    run: async (env, a) => {
      const all = (
        await listSavedSources(env, { project: a.project, query: text(a.query, 120) || undefined, language: text(a.language, 20) || undefined })
      ).map(sourceView);
      const n = Math.min(Math.max(typeof a.limit === "number" ? Math.round(a.limit) : 30, 1), 100);
      if (!all.length) return a.query ? "No saved source matches those words. Try fewer or different words." : "No source has been saved yet.";
      return `${all.length} source${all.length === 1 ? "" : "s"}${all.length > n ? `, showing the newest ${n}` : ""}.\n\n${all
        .slice(0, n)
        .map(
          (s) =>
            `- \`${s.id}\` **${s.title}** (${s.projectName}, ${s.language || "no language"}, v${s.version}, ${s.fileCount} files, ${bytes(s.size)}${s.parentId ? `, ${s.relation} of \`${s.parentId}\`` : ""}, ${s.updatedAt.slice(0, 10)}): ${s.summary || "no summary"}`,
        )
        .join("\n")}`;
    },
  },
];
