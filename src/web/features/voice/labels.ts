// Which voice service a project uses, and the words shown for a voice. English and German projects
// pick Modal or ElevenLabs on their Voice tab; other languages use ElevenLabs (shared/domain/voice.ts).
import type { VoiceView } from "../../../../shared/contracts/voice";
import { voiceProviderOf } from "../../../../shared/domain/voice";

/** True when this project's voiceovers are made on the team's voice models (Modal). */
export const usesLocalVoice = (project: { language: string; settings?: { voiceProvider?: string } | null }) =>
  voiceProviderOf(project.language, project.settings) === "modal";

/** "female, young, british, en, narration". */
export const voiceFacts = (v: VoiceView) => [v.gender, v.age, v.accent, v.language, v.useCase].filter(Boolean).map((t) => t.replace(/_/g, " "));

export const ELEVEN_MODELS = [
  { value: "eleven_v4", label: "Eleven v4 (default, supports audio tags)" },
  { value: "eleven_v3", label: "Eleven v3" },
  { value: "eleven_multilingual_v2", label: "Multilingual v2" },
  { value: "eleven_flash_v2_5", label: "Flash v2.5 (fast, cheaper)" },
];

/** The ElevenLabs search language for a project language. */
export const SEARCH_LANGUAGE: Record<string, string> = { en: "en", "ar-EG": "ar", ar: "ar" };
