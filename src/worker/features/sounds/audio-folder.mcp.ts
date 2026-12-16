// MCP tools of the team's audio folder in Google Drive: browse it, get download links, get an
// upload command. Listed in mcp/registry.ts after the sound library's tools. The rules (the
// folder lock, the file types and the size limit) are in audio-folder.service.ts and .rules.ts.
import { S, obj } from "../../mcp/schema";
import type { Tool } from "../../mcp/types";
import { fail } from "../../platform/errors";
import { text } from "../../platform/validate";
import { audioFolderFile, audioFolderLink, browseAudioFolder, uploadTarget } from "./audio-folder.service";

export const audioFolderTools: Tool[] = [
  {
    name: "browse_audio_folder",
    description:
      'Browse the team\'s audio folder in Google Drive ("VideosFactory": library, archives, uploads and any folders people made). Lists one folder: subfolders first, then files with their size. Only this folder tree can be reached; nothing else in the Drive. To search the described sound library use search_sounds instead; this tool shows the raw files, including ones people uploaded that are not in the library yet.',
    inputSchema: obj({
      folder: S("Folder id from an earlier listing. Leave out for the top folder."),
      search: S("Only names containing these words"),
      page: S("next_page value from the previous call, for the next 200 entries"),
    }),
    run: async (env, a) => {
      const r = await browseAudioFolder(env, { folder: text(a.folder, 200) || null, page: text(a.page, 500), search: text(a.search, 100) });
      const size = (n: number | null) => (n == null ? "" : n > 1e6 ? `, ${(n / 1e6).toFixed(1)} MB` : `, ${Math.max(1, Math.round(n / 1e3))} KB`);
      const lines = r.items.map((f) => (f.folder ? `- [folder] ${f.name} (id \`${f.id}\`)` : `- ${f.name} (id \`${f.id}\`${size(f.size)})`));
      const more = r.nextPageToken ? `\n\nMore entries: call again with page \`${r.nextPageToken}\`.` : "";
      return `## ${r.folder.path} (id \`${r.folder.id}\`)\n\n${lines.join("\n") || "Empty."}${more}\n\nDownload files with get_audio_folder_links; add files with upload_to_audio_folder.`;
    },
  },
  {
    name: "get_audio_folder_links",
    description:
      "Download links for files in the team's audio folder in Google Drive, by file id from browse_audio_folder. Returns one curl command per file; the links work for two hours.",
    inputSchema: obj({ files: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 40, description: "File ids from browse_audio_folder" } }, [
      "files",
    ]),
    run: async (env, a, actor) => {
      const ids = Array.isArray(a.files) ? [...new Set(a.files.map((s) => text(s, 200)).filter(Boolean))].slice(0, 40) : [];
      if (!ids.length) throw fail(400, "Name at least one file id.");
      const out: string[] = [];
      for (const id of ids) {
        const meta = await audioFolderFile(env, id).catch((err: unknown) => (err instanceof Error ? err.message : String(err)));
        if (typeof meta === "string") {
          out.push(`- \`${id}\`: ${meta}`);
          continue;
        }
        const url = await audioFolderLink(env, actor.origin ?? "", "drive-get", id);
        out.push(`### ${meta.name}\n\n\`\`\`bash\ncurl -fsSL -o "${meta.name.replace(/["\\$`]/g, "_")}" "${url}"\n\`\`\``);
      }
      return out.join("\n\n");
    },
  },
  {
    name: "upload_to_audio_folder",
    description:
      'Get an upload command for putting an audio file (mp3, wav, flac, ogg, opus, m4a, aac, aiff, or a zip of audio) into the team\'s audio folder in Google Drive, up to 95 MB each. Goes to the "uploads" folder unless you name another folder inside the team folder. This only stores the file; to make a sound findable with search_sounds, register it with add_sound.',
    inputSchema: obj({ folder: S("Folder id from browse_audio_folder. Leave out for the uploads folder.") }),
    run: async (env, a, actor) => {
      const folder = await uploadTarget(env, text(a.folder, 200) || null);
      const url = await audioFolderLink(env, actor.origin ?? "", "drive-put", folder);
      const by = encodeURIComponent(actor.name.slice(0, 60));
      return `Upload each file with its own name (set name= to the file name, URL-encoded). The link works for two hours and for any number of files into this folder:

\`\`\`bash
curl -fsS -X PUT --data-binary @"path/to/file.wav" "${url}&by=${by}&name=file.wav"
\`\`\``;
    },
  },
];
