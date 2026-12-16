// MCP tools of voice: finding ElevenLabs voices, and voiceovers made on the team's local voice models. Listed in mcp/registry.ts.
import type { VoiceView } from "../../../../shared/contracts/voice";
import { N, S, obj } from "../../mcp/schema";
import type { Tool } from "../../mcp/types";
import { lengthAsClock } from "../../platform/format";
import { text } from "../../platform/validate";
import { voiceoverView } from "../media";
import { signLink } from "../settings";
import { TTS_DEFAULTS, TTS_VOICES } from "./voice.rules";
import { startVoiceover, waitForVoiceover } from "./voice.service";
import { lookUpVoice, searchVoices, voiceKeyOfProject } from "./voices.service";

const voiceLine = (v: VoiceView) =>
  `- \`${v.id}\` **${v.name}** (${[v.gender, v.age, v.accent, v.language, v.useCase, v.category].filter(Boolean).join(", ") || "no labels"})${v.description ? `: ${v.description}` : ""}${v.previewUrl ? `\n  Listen: ${v.previewUrl}` : ""}`;

export const searchVoicesTool: Tool = {
  name: "search_voices",
  description:
    "Find ElevenLabs voices for a project: search our account's voices or the public voice library by words, language and gender. Each result has a link the person can listen to. You cannot hear them, so give the person a short list with the links and let them choose; then save the choice with `update_project` (`settings.voiceId`, `settings.voiceName`). Pass `voice_id` to look up one voice.",
  inputSchema: obj({
    project: S("Project id, slug or name: searches with that project's ElevenLabs key. Leave out to use the default key."),
    source: {
      type: "string",
      enum: ["account", "library"],
      description: "account: voices already in our ElevenLabs account (default). library: the public voice library.",
    },
    search: S("Words to look for, e.g. warm egyptian narrator"),
    language: S("Language code, e.g. ar or en"),
    gender: { type: "string", enum: ["male", "female", "neutral"] },
    page: S("The next-page value from an earlier result"),
    voice_id: S("Look up this one voice instead of searching"),
  }),
  run: async (env, a) => {
    const key = await voiceKeyOfProject(env, a.project);
    if (!key)
      return "Voice search is switched off: no ElevenLabs key has been added. A person can add one under Settings, Configuration. Until then, ask the person for the voice id from ElevenLabs and save it with update_project.";
    if (a.voice_id) return voiceLine(await lookUpVoice(key, text(a.voice_id, 60)));
    const source = a.source === "library" ? "library" : "account";
    const found = await searchVoices(key, {
      source,
      search: text(a.search, 80),
      language: text(a.language, 10),
      gender: text(a.gender, 20),
      page: text(a.page, 200),
    });
    if (!found.voices.length)
      return `No voices match in ${source === "library" ? "the public library" : "our account"}. Try fewer words${source === "account" ? ', or source "library"' : ""}.`;
    return [
      `# ${found.voices.length} voice${found.voices.length === 1 ? "" : "s"} from ${source === "library" ? "the public library" : "our account"}`,
      found.voices.map(voiceLine).join("\n"),
      source === "library" ? "A voice from the public library may have to be added to our ElevenLabs account before it can be used." : "",
      found.nextPage ? `More: call again with page "${found.nextPage}".` : "",
    ]
      .filter(Boolean)
      .join("\n\n");
  },
};

export const voiceoverJobTools: Tool[] = [
  {
    name: "generate_voiceover",
    description:
      "Make an English or German voiceover on the team's local voice models (run on Modal). Returns at once with a voiceover id; then call get_voiceover with wait_seconds 25 (repeat until it is ready, usually 1-3 minutes) to get the MP3 and the word timings. Only for projects whose voice service is our voice models (the brief says which): Arabic projects, and English or German projects set to ElevenLabs on their Voice tab, make voiceovers with ElevenLabs and register them with add_voiceover. Voice style: a steady narrator; at most one or two lines with a stronger emotion.",
    inputSchema: obj(
      {
        project: S("Project id, slug or name"),
        title: S("Short title, e.g. 'Cable video, take 1'"),
        text: S("The voiceover text. Each line becomes a segment with a short pause after it. Use this or segments."),
        segments: {
          type: "array",
          maxItems: 120,
          description: "Instead of text: the voiceover as segments, read in order.",
          items: obj(
            {
              text: S("What to say. Voice en-f understands [laugh] [chuckle] [sigh] [gasp] inside the text."),
              style: S("Optional delivery note for this segment, e.g. 'calm, curious'. Used by en-d and de-l; ignored by the others."),
              pause: N("Silence after this segment in seconds (0-3). Default 0.25."),
            },
            ["text"],
          ),
        },
        voice: {
          type: "string",
          enum: TTS_VOICES.map((v) => v.id),
          description: `Which voice. Default: the project's local voice, else ${Object.entries(TTS_DEFAULTS)
            .map(([l, v]) => `${v} for ${l}`)
            .join(", ")}. ${TTS_VOICES.map((v) => `${v.id} = ${v.label}`).join("; ")}.`,
        },
        script_id: S("The approved script this voiceover is made from, if any"),
        notes: S("Anything a person should know about this take"),
      },
      ["project", "title"],
    ),
    run: async (env, a, actor) => {
      const row = await startVoiceover(
        env,
        { project: a.project, title: a.title, text: a.text, segments: a.segments, voice: a.voice, scriptId: a.script_id, notes: a.notes },
        actor,
      );
      return `Started voiceover **${row.title}** (\`${row.id}\`) with ${row.voice_name}, on Modal account ${row.job_account ?? "?"}.\n\nNext: call \`get_voiceover\` with \`{"voiceover": "${row.id}", "wait_seconds": 25}\` until it says ready, then run the download commands it gives.`;
    },
  },
  {
    name: "get_voiceover",
    description:
      "One voiceover in full: the exact script, the voice, model and settings, notes, and links to download the audio and (for voiceovers made with generate_voiceover) its word timings. For a voiceover still being generated, pass wait_seconds to wait for it.",
    inputSchema: obj(
      {
        voiceover: S("Voiceover id, from list_voiceovers or generate_voiceover"),
        wait_seconds: N("For a job still running: wait up to this many seconds (0-25) for it to finish. Default 0."),
      },
      ["voiceover"],
    ),
    run: async (env, a, actor) => {
      const v = voiceoverView(await waitForVoiceover(env, text(a.voiceover, 60), Number(a.wait_seconds) || 0));
      const url = v.hasFile && actor.origin ? await signLink(env, { origin: actor.origin, purpose: "get", id: v.id, minutes: 120, path: "voiceovers" }) : null;
      const words =
        v.hasWords && actor.origin
          ? (await signLink(env, { origin: actor.origin, purpose: "get-words", id: v.id, minutes: 120, path: "voiceovers" })).replace(
              `/voiceovers/${v.id}?`,
              `/voiceovers/${v.id}/words?`,
            )
          : null;
      const job =
        v.provider === "modal"
          ? v.jobStatus === "ready"
            ? `- Generated on the local voice models (account ${v.jobAccount})`
            : v.jobStatus === "failed"
              ? `- **Generation failed:** ${v.jobError}`
              : `- **Still generating** on ${v.jobAccount ?? "a Modal account"}. Call get_voiceover again with wait_seconds 25.`
          : "";
      const download =
        url || words
          ? "## Download into the video\n\n```bash\n" +
            (url ? `curl -fsSL -o "vo-${v.id}.mp3" "${url}"\n` : "") +
            (words ? `curl -fsSL -o "vo-${v.id}.words.json" "${words}"\n` : "") +
            '```\n\nThe words file is {"words": [[text, start, end], ...]} in seconds, the format the Remotion timing code reads.'
          : "";
      return [
        `# ${v.title}`,
        [
          `- Voiceover id: \`${v.id}\``,
          `- Project: ${v.projectName} (\`${v.projectId}\`)`,
          v.videoId ? `- Used in video: ${v.videoTitle ?? ""} (\`${v.videoId}\`)` : "",
          `- Voice: ${v.voiceName || "unnamed"} (\`${v.voiceId}\`), model \`${v.model}\`, settings ${JSON.stringify(v.settings)}`,
          `- Length: ${lengthAsClock(v.durationMs)}`,
          `- Made ${v.createdAt.slice(0, 10)} by ${v.createdByName ?? "unknown"}`,
          job,
          url ? `- File (link works for two hours): ${url}` : "- File: not uploaded",
        ]
          .filter(Boolean)
          .join("\n"),
        download,
        `## Script as sent\n\n${v.script || "_Empty._"}`,
        v.notes ? `## Notes\n\n${v.notes}` : "",
      ]
        .filter(Boolean)
        .join("\n\n");
    },
  },
];
