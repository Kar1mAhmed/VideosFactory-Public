// What the voices API sends and receives: ElevenLabs voices found for a project, the local voice
// models (Modal) and the body that starts a voiceover on them. Pure types and constants.
// The voiceover itself is a VoiceoverView (shared/contracts/media.ts).

export const VOICE_SOURCES = ["account", "library"] as const;
/** account: voices in our ElevenLabs account. library: the public voice library. */
export type VoiceSource = (typeof VOICE_SOURCES)[number];

/** One ElevenLabs voice, with a link to listen to it. */
export interface VoiceView {
  id: string;
  name: string;
  description: string;
  gender: string;
  age: string;
  accent: string;
  language: string;
  useCase: string;
  category: string;
  previewUrl: string | null;
  source: VoiceSource;
}

/** GET /api/voices. With no ElevenLabs key: configured false, keyName null and no voices. */
export interface VoiceListResponse {
  configured: boolean;
  keyName: string | null;
  voices: VoiceView[];
  hasMore: boolean;
  /** Pass back as `page` for the next page: a page number (library) or a token (account). */
  nextPage: string | null;
}

/** GET /api/voices/:id. With no ElevenLabs key: configured false and voice null. */
export interface VoiceResponse {
  configured: boolean;
  voice: VoiceView | null;
}

/** A voice of the local voice models (shared/tts-voices.json). */
export interface LocalVoiceView {
  id: string;
  language: string;
  label: string;
  engine: string;
  ref: string;
  tags: string[];
  styleNotes: boolean;
}

/** GET /api/voiceovers/voices: the local voices and the default voice per language. */
export interface LocalVoicesResponse {
  voices: LocalVoiceView[];
  defaults: Record<string, string>;
}

/** One piece of a voiceover on the local models: what to say, a delivery note, the pause after (0-3 s). */
export interface SegmentInput {
  text: string;
  style?: string;
  pause?: number;
}

/** Body of POST /api/voiceovers/generate. `text` (one segment per line) or `segments`. */
export interface GenerateVoiceoverInput {
  project: string;
  title: string;
  text?: string;
  segments?: (SegmentInput | string)[];
  /** A local voice id; defaults to the project's local voice, else the language's default. */
  voice?: string;
  language?: string;
  scriptId?: string;
  video?: string;
  notes?: string;
}

/** PUT /api/dl/voiceovers/:id/words (the Modal job's upload). */
export interface WordsUploadResponse {
  ok: true;
  words: number;
}
