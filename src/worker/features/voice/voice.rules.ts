// Pure rules of voiceovers on the local voice models: the voices, which projects may use them,
// which voice a job gets, and how the text is cut into segments. Unit-tested in voice.rules.test.ts.
import VOICES from "../../../../shared/tts-voices.json";
import { localVoiceLanguage, voiceProviderOf } from "../../../../shared/domain/voice";
import { fail } from "../../platform/errors";
import { text } from "../../platform/validate";

type TtsVoice = (typeof VOICES.voices)[number];
export const TTS_VOICES: TtsVoice[] = VOICES.voices;
export const TTS_DEFAULTS: Record<string, string> = VOICES.defaults;

/** Language code of a project as the voice models know it, or null if they do not speak it. */
export const ttsLanguage = localVoiceLanguage;

interface Segment {
  text: string;
  style?: string;
  pause?: number;
}

const MAX_CHARS = 5000;
const MAX_SEGMENTS = 120;
/** A job quiet this long is asked about; one quiet this long has failed. */
export const STALE_MS = 20 * 60_000;
export const GIVE_UP_MS = 60 * 60_000;

/** Clean the segments a person or session sent: text, optional style note, pause after (seconds). */
export function cleanSegments(input: { text?: unknown; segments?: unknown }): Segment[] {
  let segs: Segment[] = [];
  if (Array.isArray(input.segments) && input.segments.length) {
    segs = input.segments.map((s) => {
      const o = (s && typeof s === "object" ? s : { text: s }) as Record<string, unknown>;
      const pause = Number(o.pause);
      return {
        text: text(o.text, 1200),
        ...(text(o.style, 200) ? { style: text(o.style, 200) } : {}),
        ...(Number.isFinite(pause) ? { pause: Math.min(Math.max(pause, 0), 3) } : {}),
      };
    });
  } else if (typeof input.text === "string") {
    // Plain text: one segment per non-empty line, a short breath between lines.
    segs = input.text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => ({ text: l.slice(0, 1200), pause: 0.25 }));
  }
  segs = segs.filter((s) => s.text);
  if (!segs.length) throw fail(400, "Send the voiceover text, or segments: [{ text, style?, pause? }].");
  if (segs.length > MAX_SEGMENTS) throw fail(413, `At most ${MAX_SEGMENTS} segments per voiceover.`);
  const chars = segs.reduce((n, s) => n + s.text.length, 0);
  if (chars > MAX_CHARS) throw fail(413, `That is ${chars} characters; one voiceover takes at most ${MAX_CHARS}. Split it.`);
  return segs;
}

/**
 * The voice a job uses: the one asked for, else the project's local voice, else the language's
 * default. Refuses a project that is not English or German, one set to ElevenLabs, an unknown
 * voice, and a voice of the other language.
 */
export function chooseLocalVoice(
  project: { name: string; language: string },
  settings: Record<string, unknown>,
  asked: { language: string; voice: string },
): { language: string; voice: TtsVoice } {
  const lang = ttsLanguage(asked.language || project.language);
  if (!lang)
    throw fail(
      400,
      `The local voice models speak English and German. "${project.name}" is ${project.language}: make its voiceover with ElevenLabs and register it with add_voiceover.`,
    );
  if (voiceProviderOf(project.language, settings) === "elevenlabs")
    throw fail(
      409,
      `"${project.name}" is set to make its voiceovers with ElevenLabs (its Voice tab). Make the voiceover with ElevenLabs and register it with add_voiceover, or switch the project to our voice models on its Voice tab.`,
    );
  const voiceId = asked.voice || (typeof settings.localVoice === "string" ? settings.localVoice : "") || TTS_DEFAULTS[lang];
  const voice = TTS_VOICES.find((v) => v.id === voiceId);
  if (!voice) throw fail(400, `No local voice "${voiceId}". Voices: ${TTS_VOICES.map((v) => v.id).join(", ")}.`);
  if (voice.language !== lang)
    throw fail(400, `${voice.label} speaks ${voice.language === "en" ? "English" : "German"}, but this voiceover is ${lang === "en" ? "English" : "German"}.`);
  return { language: lang, voice };
}

/** The verdict on a quiet job from what its Modal account says ("" when there is none yet). */
export function jobVerdict(account: string, answer: { httpStatus: number; status?: string; error?: string }): string {
  if (answer.status === "failed") return `The job failed on ${account}: ${answer.error ?? "no reason given"}`;
  if (answer.status === "done") return `The job finished on ${account}, but its files never arrived here.`;
  if (answer.httpStatus === 404) return `${account} no longer knows this job.`;
  return "";
}
