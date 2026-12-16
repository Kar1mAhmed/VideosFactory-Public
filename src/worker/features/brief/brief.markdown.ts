// The production brief as the document a session reads, from what brief.service.ts gathered.
import { CAPTION_RULE } from "../../../../shared/domain/captions";
import { PLATFORM_LABELS } from "../../../../shared/domain/platforms";
import { visualsBrief } from "../../../../shared/domain/visuals";
import { voiceProviderOf } from "../../../../shared/domain/voice";
import { OUTPUT_RULE } from "../media";
import { type ProjectRow, type ProjectSettings, brandingOf, overridesSection } from "../projects";
import { SCRIPT_RULE } from "../scripts";
import { styleMarkdown } from "../styles";
import { TTS_DEFAULTS, TTS_VOICES, ttsLanguage } from "../voice";
import type { BriefData } from "./brief.service";

// The voice lines of the brief. The project's Voice tab picks the service: English and German
// choose between the team's voice models (Modal) and ElevenLabs; every other language uses ElevenLabs.
function voiceLines(project: ProjectRow, settings: ProjectSettings): string[] {
  const local = voiceProviderOf(project.language, settings) === "modal" ? ttsLanguage(project.language) : null;
  if (local) {
    const localVoice = TTS_VOICES.find((v) => v.id === settings.localVoice && v.language === local) ?? TTS_VOICES.find((v) => v.id === TTS_DEFAULTS[local]);
    return [
      `- Voice: ${localVoice?.label ?? local} (local voice model \`${localVoice?.id ?? ""}\`). Make voiceovers with \`generate_voiceover\`, then fetch the MP3 and its word timings with \`get_voiceover\`. Do not use ElevenLabs for this project's voiceovers.`,
      "- Voice style: a steady narrator throughout; at most one or two lines with a stronger emotion.",
      settings.voiceDirection ? `- Voice direction: ${settings.voiceDirection}` : "",
    ];
  }
  return [
    settings.voiceId
      ? `- Voice: ${settings.voiceName ? `${settings.voiceName}, ` : ""}ElevenLabs voice id \`${settings.voiceId}\`, model \`${settings.voiceModel}\`, stability ${settings.voiceStability}, similarity_boost ${settings.voiceSimilarity}. Use exactly this voice and these settings.${ttsLanguage(project.language) ? " This project is set to ElevenLabs: do not use `generate_voiceover`." : ""}`
      : "- Voice: not chosen yet. Ask a person to pick one in the project's Voice tab before generating a voiceover.",
    settings.voiceDirection ? `- Voice direction: ${settings.voiceDirection}` : "",
  ];
}

// The facts at the top of the brief: ids, status, language, length, how the pictures are made, voice, key, audience, tone.
function factsSection(b: BriefData): string {
  const { project, settings, key } = b;
  return [
    `- Project id: \`${project.id}\` (slug \`${project.slug}\`)`,
    `- Status: ${project.status}`,
    `- Language: ${project.language}`,
    `- Target length: ${settings.videoLengthSec} seconds`,
    `- Videos per day: ${settings.postsPerDay}`,
    visualsBrief(settings.visuals, b.style?.style.name ?? null),
    ...voiceLines(project, settings),
    key
      ? `- ElevenLabs key: **${key.name}** (${key.why}). Get its value with \`get_api_key\` for this project and use only that key for this project's voiceovers and sounds.${b.keyCredit ? ` Credit at the last check: ${b.keyCredit}; \`get_api_key\` checks it again and names another key when this one cannot cover the job.` : ""}`
      : "- ElevenLabs key: none added. Ask a person to add one under Settings, Configuration.",
    settings.audience ? `- Audience: ${settings.audience}` : "",
    settings.pillars.length ? `- Recurring topics: ${settings.pillars.join("; ")}` : "",
    settings.tone ? `- Tone: ${settings.tone}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

// The channel name viewers see, its handles and brand colours; null when no channel name is set.
function channelIdentitySection(project: ProjectRow): string | null {
  const brand = brandingOf(project);
  if (!brand.channelName) return null;
  const handles = Object.entries(brand.handles)
    .filter(([, h]) => h)
    .map(([p, h]) => `${p} @${h}`);
  return [
    "## Channel identity",
    `The channel is called **${brand.channelName}** on social media${handles.length ? ` (${handles.join(", ")})` : ""}. Wherever a video shows or says the channel's name, use this name, never the project name. Add a logo, watermark or end card only when the project instructions or the style ask for one.`,
    brand.colors.length
      ? `Brand colours: ${brand.colors.map((c) => `${c.name ? c.name + " " : ""}${c.hex}`).join(", ")}. The style decides a video's palette; these matter for thumbnails, covers and anything that carries the logo.`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

// Which platforms this project posts to, so the session writes exactly those captions.
function captionsSection(platforms: BriefData["platforms"]): string {
  const labels = platforms.map((p) => PLATFORM_LABELS[p]);
  const where = labels.length
    ? `This project posts to: **${labels.join(", ")}**. Write a caption for each of them.`
    : "This project has no platform account yet: write captions for all four (YouTube, TikTok, Instagram, Facebook).";
  return `## Captions for each platform\n\n${where}\n\n${CAPTION_RULE}`;
}

function skillsSections(skills: NonNullable<BriefData["skills"]>): string[] {
  return [
    "## Global skills",
    "The defaults for every project. Where the project (settings, instructions, style) disagrees with a skill, the project wins: see Which source wins and Project overrides at the top of this brief.",
    ...skills.map((s) => `### Skill: ${s.name} (\`${s.slug}\`, version ${s.current_version})\n\n${s.body.trim()}`),
  ];
}

/** Everything a session needs to make a video for one project, in one document. */
export function briefMarkdown(b: BriefData): string {
  const { project, settings } = b;
  const out: string[] = [];
  out.push(`# Production brief: ${project.name}`);
  out.push(factsSection(b));
  out.push(overridesSection(b.overrides));
  if (project.description) out.push(project.description);
  if (settings.concept) out.push(`## Channel concept\n\n${settings.concept}`);
  const identity = channelIdentitySection(project);
  if (identity) out.push(identity);

  out.push("## Project instructions");
  out.push(project.custom_instructions.trim() || "None written yet.");

  if (b.style) out.push(styleMarkdown(b.style));
  else out.push("## Style\n\nThis project has no style yet. Stop and ask for one to be chosen in the dashboard.");

  out.push(captionsSection(b.platforms));
  out.push(b.performance);
  out.push(b.components);
  out.push(b.sounds);
  out.push(b.images);
  out.push(`## Scripts come first\n\n${SCRIPT_RULE}`);
  out.push(`## Recording the work\n\n${OUTPUT_RULE}`);

  if (b.skills) out.push(...skillsSections(b.skills));
  return out.join("\n\n");
}
