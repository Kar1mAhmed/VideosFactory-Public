// The setup checklist of a project: what is still empty, in the order worth filling it, with a
// hint for each. Pure: it reads only the row.
import type { ProjectSetup } from "../../../../shared/contracts/projects";
import { voiceProviderOf } from "../../../../shared/domain/voice";
import { wordCount } from "../../platform/format";
import type { ProjectRow } from "./projects.repo";
import { brandingOf, settingsOf } from "./settings.rules";

export function projectSetup(row: ProjectRow): ProjectSetup {
  const s = settingsOf(row);
  const b = brandingOf(row);
  const words = wordCount(row.custom_instructions);
  const items = [
    { key: "description", label: "One-line description", done: row.description.trim().length >= 15, hint: "One sentence people here read in the projects list." },
    { key: "concept", label: "Channel concept", done: s.concept.length >= 60, hint: "The idea of the channel: what it is, why someone watches, what makes it different." },
    { key: "audience", label: "Audience", done: s.audience.length >= 10, hint: "Who watches: age, country, what they already know, where they watch." },
    { key: "tone", label: "Tone", done: s.tone.length >= 5, hint: "How it sounds: a few adjectives and one thing it never sounds like." },
    { key: "pillars", label: "Recurring topics", done: s.pillars.length >= 3, hint: "Three to eight kinds of video the channel keeps making." },
    { key: "instructions", label: "Project instructions", done: words >= 60, hint: "The rules for every video: format, hook, closing, what never to do." },
    voiceProviderOf(row.language, s) === "modal"
      ? { key: "voice", label: "Voice", done: true, hint: "This project uses the team's own voice models; pick a voice on the Voice tab or keep the default." }
      : { key: "voice", label: "Voice", done: Boolean(s.voiceId), hint: "The ElevenLabs voice every voiceover uses." },
    { key: "voiceDirection", label: "Voice direction", done: s.voiceDirection.length >= 10, hint: "How the voice should perform: pace, energy, dialect." },
    { key: "owner", label: "Owner", done: Boolean(row.owner_id), hint: "The person responsible for the channel." },
    { key: "channelName", label: "Channel name", done: b.channelName.length >= 2, hint: "The name viewers see on every platform. It can differ from the project name. Claude proposes options with the social-branding skill." },
    { key: "handles", label: "Handles and bio", done: Object.values(b.handles).some(Boolean) && b.bio.length >= 20, hint: "One handle that is free on every platform, plus a short bio that fits TikTok (80) and Instagram (150 characters)." },
    { key: "logo", label: "Logo", done: b.files.some((f) => f.key && (f.kind === "logo" || f.kind === "avatar")), hint: "A logo or profile picture file on the Branding tab." },
  ];
  return { done: items.filter((i) => i.done).length, total: items.length, items };
}
