// MCP tools of media: registering voiceovers and videos, their upload links, updates and lists, and one video in full. Listed in mcp/registry.ts.
import { CAPTION_RULE } from "../../../../shared/domain/captions";
import { PLATFORM_LABELS } from "../../../../shared/domain/platforms";
import { POST_STATE_LABEL, publishSummary } from "../../../../shared/domain/publishing";
import { S, obj } from "../../mcp/schema";
import type { Tool } from "../../mcp/types";
import type { Env } from "../../platform/env";
import { lengthAsClock } from "../../platform/format";
import { directUploadReady, presignPut } from "../../platform/storage";
import { text } from "../../platform/validate";
import { findProject } from "../projects";
import { getVideoWithState, listNewestVideosWithState, prepareVideoReplace, registerVideo, reviseVideo, videoWithStateView } from "../publishing";
import { signLink } from "../settings";
import { directVideoKey, replacementVideoKey } from "./media.rules";
import { voiceoverView } from "./media.view";
import { getVideoRow } from "./videos.service";
import { listVoiceovers, registerVoiceover } from "./voiceovers.service";

/** A signed link under /api/dl/videos/<id>/<step>. */
const videoStepLink = async (env: Env, origin: string, id: string, purpose: string, step: string) =>
  (await signLink(env, { origin: origin, purpose: purpose, id: id, minutes: 120, path: "videos" })).replace(`/videos/${id}?`, `/videos/${id}/${step}?`);

/**
 * Upload commands for a video's file and poster. Direct to R2 when the R2 keys are set, else through the Worker (95 MB cap).
 * With `replace`, the links overwrite the current file (the video's current file key is given), and the old file is deleted once the new one lands.
 */
async function videoUploadCommands(env: Env, id: string, origin: string, replace?: { currentKey: string | null }): Promise<string> {
  const poster = (await signLink(env, { origin: origin, purpose: "poster", id: id, minutes: 120, path: "videos" })).replace(
    `/videos/${id}?`,
    `/videos/${id}/poster?`,
  );
  const preview = (await signLink(env, { origin: origin, purpose: "preview", id: id, minutes: 120, path: "videos" })).replace(
    `/videos/${id}?`,
    `/videos/${id}/preview?`,
  );
  // The preview is what the dashboard plays after the full file is removed to save storage.
  const posterCmd = `curl -fsS -X PUT -H "Content-Type: image/jpeg" --data-binary @"path/to/poster.jpg" "${poster}"\n# the small preview copy (MP4, 540 px wide, up to 12 MB): ffmpeg -i video.mp4 -vf scale=540:-2 -c:v libx264 -preset slow -crf 30 -c:a aac -b:a 64k -movflags +faststart preview.mp4\ncurl -fsS -X PUT -H "Content-Type: video/mp4" --data-binary @"path/to/preview.mp4" "${preview}"`;
  if (replace) {
    const order = "Run them in this order: the new file first (it deletes the old file, poster and preview copy), then the new poster and preview.";
    if (directUploadReady(env)) {
      const put = await presignPut(env, replacementVideoKey(id, replace.currentKey), "video/mp4", 7200);
      const done = await videoStepLink(env, origin, id, "replace-complete", "replace-complete");
      return `${order} The MP4 goes straight to storage (up to 2 GB); the second command swaps it in:\n\n\`\`\`bash\ncurl -fsS -X PUT -H "Content-Type: video/mp4" -T "path/to/video.mp4" "${put}"\ncurl -fsS -X POST "${done}"\n${posterCmd}\n\`\`\`\n\nThe links work for two hours. Until the second command runs, the dashboard and the publisher keep using the old file.`;
    }
    const file = await videoStepLink(env, origin, id, "replace", "replace");
    return `${order} The video is MP4, MOV or WebM, up to 95 MB:\n\n\`\`\`bash\ncurl -fsS -X PUT -H "Content-Type: video/mp4" --data-binary @"path/to/video.mp4" "${file}"\n${posterCmd}\n\`\`\`\n\nThe links work for two hours.`;
  }
  if (directUploadReady(env)) {
    const put = await presignPut(env, directVideoKey(id), "video/mp4", 7200);
    const done = (await signLink(env, { origin: origin, purpose: "complete", id: id, minutes: 120, path: "videos" })).replace(
      `/videos/${id}?`,
      `/videos/${id}/complete?`,
    );
    return `Upload the MP4 (up to 2 GB, sent straight to storage, so keep the full-quality render), then confirm it, then the poster frame (JPG, PNG or WebP, a clear frame from the hook; set its Content-Type to match):\n\n\`\`\`bash\ncurl -fsS -X PUT -H "Content-Type: video/mp4" -T "path/to/video.mp4" "${put}"\ncurl -fsS -X POST "${done}"\n${posterCmd}\n\`\`\`\n\nThe links work for two hours. The video appears in the dashboard after the second command.`;
  }
  const file = await signLink(env, { origin: origin, purpose: "put", id: id, minutes: 120, path: "videos" });
  return `Upload the video (MP4, MOV or WebM, up to 95 MB), then a poster frame (JPG, PNG or WebP, a clear frame from the hook):\n\n\`\`\`bash\ncurl -fsS -X PUT -H "Content-Type: video/mp4" --data-binary @"path/to/video.mp4" "${file}"\n${posterCmd}\n\`\`\`\n\nThe links work for two hours. The video link takes one upload.`;
}

// Per-platform captions (shared/domain/captions.ts). Replaces all of the video's captions.
const CAPTION_ENTRY = (title: boolean) => ({
  type: "object",
  properties: {
    ...(title ? { title: { type: "string", description: "Title" } } : {}),
    text: { type: "string", description: "Description or caption, without the hashtags" },
    hashtags: { type: "array", items: { type: "string" }, description: "Hashtags without #" },
  },
});
const CAPTIONS_SCHEMA = {
  type: "object",
  description: `Title, text and hashtags for each platform, replacing the video's current captions. ${CAPTION_RULE}`,
  properties: { youtube: CAPTION_ENTRY(true), tiktok: CAPTION_ENTRY(false), instagram: CAPTION_ENTRY(false), facebook: CAPTION_ENTRY(true) },
};

export const mediaTools: Tool[] = [
  {
    name: "add_voiceover",
    description:
      "Register a finished voiceover take for a project and get the upload command for its audio. Call it for the take that goes into the video, not for every attempt. Use the project's voice and voice settings from the production brief unless a person asked for something else.",
    inputSchema: obj(
      {
        project: S("Project id or slug"),
        title: S("What it is, e.g. the video's title"),
        script: S("The exact text sent to the voice, audio tags included"),
        voice_id: S("ElevenLabs voice id used. Defaults to the project's voice."),
        voice_name: S("Name of the voice"),
        model: S("Model id used, e.g. eleven_v4. Defaults to the project's setting."),
        settings: { type: "object", description: 'Voice settings sent, e.g. {"stability": 0.4, "similarity_boost": 0.75}' },
        language: S("Language code. Defaults to the project's language."),
        duration_ms: { type: "number", description: "Length in milliseconds" },
        video: S("Video id, if the video is already registered"),
        script_id: S("Id of the approved script this take reads, from get_script_work. The script must be approved."),
        notes: S("Anything a person should know: the take number, what was fixed, known flaws"),
      },
      ["project", "title", "script"],
    ),
    run: async (env, a, actor) => {
      const row = await registerVoiceover(
        env,
        {
          project: (await findProject(env, a.project)).id,
          title: a.title,
          script: a.script,
          voiceId: a.voice_id,
          voiceName: a.voice_name,
          model: a.model,
          settings: a.settings,
          language: a.language,
          durationMs: a.duration_ms,
          video: a.video,
          scriptId: a.script_id,
          notes: a.notes,
        },
        actor,
      );
      const url = await signLink(env, { origin: actor.origin ?? "", purpose: "put", id: row.id, minutes: 120, path: "voiceovers" });
      return `Registered voiceover \`${row.id}\` for ${row.project_name}. Upload the audio (MP3, WAV, OGG, M4A, AAC or FLAC, up to 40 MB):\n\n\`\`\`bash\ncurl -fsS -X PUT -H "Content-Type: audio/mpeg" --data-binary @"path/to/voiceover.mp3" "${url}"\n\`\`\`\n\nPass \`${row.id}\` as \`voiceover\` when you call add_video.${row.script_id ? " The script is linked to this take." : ""}`;
    },
  },
  {
    name: "list_voiceovers",
    description: "List the voiceovers already made, newest first, for one project or all of them: title, voice, model, length and the script's opening.",
    inputSchema: obj({
      project: S("Project id or slug. Leave out for every project."),
      limit: { type: "number", description: "How many, 1 to 100. Default 20." },
    }),
    run: async (env, a) => {
      const projectId = a.project ? (await findProject(env, a.project)).id : undefined;
      const all = (await listVoiceovers(env, projectId)).map(voiceoverView).filter((v) => v.hasFile);
      const n = Math.min(Math.max(typeof a.limit === "number" ? Math.round(a.limit) : 20, 1), 100);
      if (!all.length) return "No voiceovers have been registered yet.";
      return `${all.length} voiceover${all.length === 1 ? "" : "s"}${all.length > n ? `, showing the newest ${n}` : ""}.\n\n${all
        .slice(0, n)
        .map(
          (v) =>
            `- \`${v.id}\` **${v.title}** (${v.projectName}, ${lengthAsClock(v.durationMs)}, voice ${v.voiceName || v.voiceId || "not recorded"}${v.model ? `, ${v.model}` : ""}, ${v.createdAt.slice(0, 10)}): ${v.script.replace(/\s+/g, " ").slice(0, 160)}${v.script.length > 160 ? "…" : ""}`,
        )
        .join("\n")}`;
    },
  },
  {
    name: "add_video",
    description:
      'Register a finished video for a project and get the upload commands for the MP4 and its poster frame. The video appears in the dashboard under Videos once the file is uploaded, with status "review" unless you say otherwise.',
    inputSchema: obj(
      {
        project: S("Project id or slug"),
        title: S("The video's title"),
        description: S("One or two sentences on what the video is about"),
        script: S("The spoken script, clean, without audio tags"),
        duration_ms: { type: "number", description: "Length in milliseconds" },
        width: { type: "number", description: "Frame width in pixels, e.g. 1080" },
        height: { type: "number", description: "Frame height in pixels, e.g. 1920" },
        fps: { type: "number", description: "Frames per second, e.g. 30. Every platform accepts 23-60" },
        voiceover: S("Id of the voiceover from add_voiceover"),
        script_id: S("Id of the approved script the video was made from. Marks the script produced. Taken from the voiceover when left out."),
        sounds: { type: "array", items: { type: "string" }, description: "Slugs of the library sounds and music used" },
        images: { type: "array", items: { type: "string" }, description: "Slugs of the library images (photographs and textures) used" },
        source: S("Id of the saved source package from save_video_source (src_…). Needed for status review."),
        captions: CAPTIONS_SCHEMA,
        status: {
          type: "string",
          enum: ["draft", "review"],
          description: "draft for a work in progress, review when it is ready for a person. Default review.",
        },
        notes: S("What a person should check, known flaws, what the next version would change"),
      },
      ["project", "title"],
    ),
    run: async (env, a, actor) => {
      const project = await findProject(env, a.project);
      const input = {
        title: a.title,
        description: a.description,
        script: a.script,
        durationMs: a.duration_ms,
        width: a.width,
        height: a.height,
        fps: a.fps,
        voiceover: a.voiceover,
        scriptId: a.script_id,
        sounds: a.sounds,
        images: a.images,
        captions: a.captions,
        status: a.status,
        notes: a.notes,
      };
      const { row, link } = await registerVideo(env, { projectId: project.id, fields: input, source: text(a.source, 60) }, actor);
      return `Registered video \`${row.id}\` for ${row.project_name}${link ? `, linked to source \`${link.sourceId}\` v${link.version}` : ""}. ${await videoUploadCommands(env, row.id, actor.origin ?? "")}`;
    },
  },
  {
    name: "get_video_upload_links",
    description: "Fresh upload commands for a registered video that has no file yet: use it when the links from add_video expired or the upload failed.",
    inputSchema: obj({ video: S("Video id, from add_video or list_videos") }, ["video"]),
    run: async (env, a, actor) => {
      const row = await getVideoRow(env, text(a.video, 40));
      if (row.file_key) return `Video \`${row.id}\` already has its file. To overwrite it with a new render, call replace_video_file.`;
      return `Upload commands for \`${row.id}\` (${row.title}). ${await videoUploadCommands(env, row.id, actor.origin ?? "")}`;
    },
  },
  {
    name: "replace_video_file",
    description:
      "Overwrite the file of a video that is already registered with a new render, keeping its id: use it when a video is fixed after review instead of registering a new video. Returns the upload commands for the new MP4, poster and preview copy; once the MP4 lands, the old MP4, poster and preview are deleted from storage (old versions are not kept) and the platform checks run again. In the same call, update what changed with the render: duration_ms, fps, width, height, source (the new version: save_video_source first), voiceover, script, notes and captions; anything else goes through update_video. The video keeps its status (review stays review, approved stays approved). Each replace is logged in the video's history with your `reason`. Refused when the video is published or posted on any platform (by the publisher or recorded by hand), because a post cannot be changed from here: register the fix as a new video with add_video. Refused while a publication is uploading. Allowed with queued or scheduled publications: the publisher reads the file when it posts, so they post the new file (a post that runs before the new file is confirmed sends the old one).",
    inputSchema: obj(
      {
        video: S("Video id, from add_video or list_videos"),
        reason: S("One line on why the file is replaced, e.g. 'voiceover re-recorded: the hook was too slow'. Goes in the video's history."),
        duration_ms: { type: "number", description: "Length of the new render in milliseconds" },
        fps: { type: "number", description: "Frames per second of the new render" },
        width: { type: "number", description: "Frame width in pixels, when it changed" },
        height: { type: "number", description: "Frame height in pixels, when it changed" },
        source: S("Source id (src_…) of the new render, linked at its current version: save the new version with save_video_source first"),
        voiceover: S("Id of the voiceover the new render uses, from add_voiceover"),
        script: S("The spoken script of the new render, clean, without audio tags"),
        notes: S("New notes. Replaces the current notes."),
        captions: CAPTIONS_SCHEMA,
      },
      ["video", "reason"],
    ),
    run: async (env, a, actor) => {
      const fields: Record<string, unknown> = {};
      for (const [from, to] of Object.entries({ script: "script", notes: "notes", captions: "captions", duration_ms: "durationMs", fps: "fps" }))
        if (a[from] !== undefined) fields[to] = a[from];
      const { row, link } = await prepareVideoReplace(
        env,
        { id: text(a.video, 40), reason: a.reason, fields, render: { voiceover: a.voiceover, width: a.width, height: a.height }, source: text(a.source, 60) },
        actor,
      );
      return `Ready to replace the file of \`${row.id}\` (${row.title}, ${row.status})${link ? `, now linked to source \`${link.sourceId}\` v${link.version}` : ""}. ${await videoUploadCommands(env, row.id, actor.origin ?? "", { currentKey: row.file_key })}`;
    },
  },
  {
    name: "update_video",
    description:
      "Change a registered video's title, description, script, notes, sounds list, captions or status. A session may set draft or review; approving is a person's decision, and published follows the platforms (set once the video is posted).",
    inputSchema: obj(
      {
        video: S("Video id"),
        title: S("New title"),
        description: S("New description"),
        script: S("New script"),
        notes: S("New notes. Replaces the current notes."),
        sounds: { type: "array", items: { type: "string" } },
        images: { type: "array", items: { type: "string" } },
        duration_ms: { type: "number" },
        fps: { type: "number", description: "Frames per second" },
        source: S("Source id (src_…) to link the video to, at the source's current version. Use it to attach a source saved after the video was registered."),
        captions: CAPTIONS_SCHEMA,
        status: { type: "string", enum: ["draft", "review"] },
      },
      ["video"],
    ),
    run: async (env, a, actor) => {
      const input: Record<string, unknown> = {};
      for (const [from, to] of Object.entries({
        title: "title",
        description: "description",
        script: "script",
        notes: "notes",
        sounds: "sounds",
        images: "images",
        captions: "captions",
        duration_ms: "durationMs",
        fps: "fps",
        status: "status",
      }))
        if (a[from] !== undefined) input[to] = a[from];
      const { row, link } = await reviseVideo(env, { id: text(a.video, 40), fields: input, source: text(a.source, 60) }, actor);
      return `Saved \`${row.id}\`: ${row.title} (${row.status})${link ? `, source \`${link.sourceId}\` v${link.version}` : ""}.`;
    },
  },
  {
    name: "list_videos",
    description:
      "List the videos already made, newest first, for one project or all of them, with status, where each is posted (per platform), length and description. Read it before proposing a topic so a channel does not repeat itself.",
    inputSchema: obj({
      project: S("Project id or slug. Leave out for every project."),
      status: { type: "string", enum: ["draft", "review", "approved", "published"] },
      limit: { type: "number", description: "How many, 1 to 200. Default 30." },
    }),
    run: async (env, a) => {
      const projectId = a.project ? (await findProject(env, a.project)).id : undefined;
      const n = Math.min(Math.max(typeof a.limit === "number" ? Math.round(a.limit) : 30, 1), 200);
      const newest = await listNewestVideosWithState(env, { projectId, status: text(a.status, 20) || undefined, n });
      const { total } = newest;
      const videos = newest.videos.map(videoWithStateView);
      if (!total) return "No videos have been registered yet.";
      return `${total} video${total === 1 ? "" : "s"}${total > n ? `, showing the newest ${n}` : ""}.\n\n${videos
        .map(
          (v) =>
            `- \`${v.id}\` **${v.title}** (${v.projectName}, ${v.status}${v.status === "approved" || v.status === "published" ? `, ${publishSummary(v.platforms, PLATFORM_LABELS)}` : ""}, ${lengthAsClock(v.durationMs)}, ${v.createdAt.slice(0, 10)}${v.hasFile ? "" : v.fileRemovedAt ? (v.fileRemovedReason === "auto-cleanup" ? ", MP4 removed after publishing" : ", MP4 removed to save space") : ", file not uploaded"}${v.sourceId ? `, source \`${v.sourceId}\` v${v.sourceVersion}` : ", no saved source"}): ${v.description || "no description"}${v.notes ? ` Notes: ${v.notes}` : ""}`,
        )
        .join("\n")}`;
    },
  },
];

export const getVideoTool: Tool = {
  name: "get_video",
  description:
    "One registered video in full: its description, whole script, status, where it is posted on each platform (with links), the voiceover and sounds it used, notes, and a link to download the file.",
  inputSchema: obj({ video: S("Video id, from list_videos") }, ["video"]),
  run: async (env, a, actor) => {
    const v = videoWithStateView(await getVideoWithState(env, text(a.video, 60)));
    const { platforms } = v;
    const posts = platforms.map((p) => {
      const live = p.channels
        .filter((c) => c.state !== "none")
        .map(
          (c) =>
            `${c.accountName}: ${POST_STATE_LABEL[c.state].toLowerCase()}${c.at ? ` ${c.at.slice(0, 10)}` : ""}${c.url ? ` ${c.url}` : ""}${c.error ? ` (${c.error})` : ""}`,
        );
      return `- ${PLATFORM_LABELS[p.platform]}: ${POST_STATE_LABEL[p.state]}${live.length ? ` (${live.join("; ")})` : ""}`;
    });
    const url = v.hasFile && actor.origin ? await signLink(env, { origin: actor.origin, purpose: "get", id: v.id, minutes: 120, path: "videos" }) : null;
    return [
      `# ${v.title}`,
      [
        `- Video id: \`${v.id}\``,
        `- Project: ${v.projectName} (\`${v.projectId}\`)`,
        `- Status: ${v.status}`,
        `- Length: ${lengthAsClock(v.durationMs)}${v.width && v.height ? `, ${v.width} x ${v.height}` : ""}`,
        v.styleName ? `- Style: ${v.styleName} v${v.styleVersion}` : "",
        v.voiceoverId ? `- Voiceover: \`${v.voiceoverId}\`` : "",
        v.sounds.length ? `- Sounds: ${v.sounds.map((s) => `\`${s}\``).join(", ")}` : "",
        v.images.length ? `- Images: ${v.images.map((s) => `\`${s}\``).join(", ")}` : "",
        `- Made ${v.createdAt.slice(0, 10)} by ${v.createdByName ?? "unknown"}`,
        v.sourceId ? `- Source: \`${v.sourceId}\` v${v.sourceVersion} (open it with get_video_source)` : "- Source: not saved",
        url
          ? `- File (link works for two hours): ${url}`
          : v.fileRemovedAt
            ? v.fileRemovedReason === "auto-cleanup"
              ? `- File: removed ${v.fileRemovedAt.slice(0, 10)} after the video was posted on every platform; the published links are below. To post it again, render it from the source and upload it with replace_video_file.`
              : `- File: removed ${v.fileRemovedAt.slice(0, 10)} to save space. Render it again from the source if it is needed.`
            : "- File: not uploaded",
      ]
        .filter(Boolean)
        .join("\n"),
      `## Where it is posted\n\n${posts.join("\n")}`,
      v.description ? `## Description\n\n${v.description}` : "",
      v.script ? `## Script\n\n${v.script}` : "",
      v.notes ? `## Notes\n\n${v.notes}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");
  },
};
