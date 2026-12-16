// The voice feature's calls: ElevenLabs voices, the local voice models (Modal) and starting a
// voiceover on them. The only place these URLs are written on the web side. Saving a project's voice
// settings and reading the API keys go through the projects and settings features.
import type { VoiceoverResponse } from "../../../../shared/contracts/media";
import type { GenerateVoiceoverInput, LocalVoicesResponse, VoiceListResponse, VoiceResponse, VoiceSource } from "../../../../shared/contracts/voice";
import { request } from "../../lib/http";

/** `key` picks the ElevenLabs key by id; empty uses the default key. */
const keyParam = (keyId: string): Record<string, string> => (keyId ? { key: keyId } : {});

export const voiceKey = (voiceId: string, keyId: string) => `/voices/${voiceId}?${new URLSearchParams(keyParam(keyId))}`;
export const getVoice = (voiceId: string, keyId: string) => request<VoiceResponse>("GET", voiceKey(voiceId, keyId));

export interface VoiceSearch {
  source: VoiceSource;
  search: string;
  language: string;
  gender: string;
  keyId: string;
  /** The `nextPage` of the previous answer; empty for the first page. */
  page?: string;
}

export const voicesKey = ({ source, search, language, gender, keyId, page }: VoiceSearch) =>
  `/voices?${new URLSearchParams({ source, search, language, gender, ...(page ? { page } : {}), ...keyParam(keyId) })}`;
export const searchVoices = (q: VoiceSearch) => request<VoiceListResponse>("GET", voicesKey(q));

export const LOCAL_VOICES_KEY = "/voiceovers/voices";
export const listLocalVoices = () => request<LocalVoicesResponse>("GET", LOCAL_VOICES_KEY);

export const generateVoiceover = (input: GenerateVoiceoverInput) => request<VoiceoverResponse>("POST", "/voiceovers/generate", input);
