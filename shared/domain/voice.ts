// Which service makes a project's voiceovers. Used by the Worker and by the
// dashboard, so both agree.
//
// English and German projects pick one on their Voice tab: the team's own voice
// models (run on Modal) or ElevenLabs. Every other language uses ElevenLabs,
// because the local models speak only English and German.

export type VoiceProvider = "modal" | "elevenlabs";

export const VOICE_PROVIDER_LABEL: Record<VoiceProvider, string> = {
  modal: "Our voice models (Modal)",
  elevenlabs: "ElevenLabs",
};

/** Language code of a project as the local voice models know it, or null if they do not speak it. */
export const localVoiceLanguage = (lang: string): "en" | "de" | null => {
  const l = lang.toLowerCase();
  return l.startsWith("en") ? "en" : l.startsWith("de") ? "de" : null;
};

/** The service this project's voiceovers are made with. */
export const voiceProviderOf = (language: string, settings: { voiceProvider?: string } | null | undefined): VoiceProvider =>
  localVoiceLanguage(language) && settings?.voiceProvider !== "elevenlabs" ? "modal" : "elevenlabs";
