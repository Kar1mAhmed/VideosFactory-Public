// Pure rules of API keys: the outside services a key can be added for (what each is used for,
// how its value is written, whether Claude may read it, the Worker secret used before any key
// is added), the shape a value must have, and the key a project chose.
import type { KeyProvider } from "../../../../shared/contracts/settings";
import type { Env } from "../../platform/env";
import { fail } from "../../platform/errors";

interface ProviderInfo {
  label: string;
  use: string;
  /** Worker secret used when no key has been added. */
  envFallback?: "ELEVENLABS_API_KEY";
  /** Used only by the server itself: never handed to Claude over MCP. */
  serverOnly?: boolean;
  /** How to write the value, shown when it is pasted wrong. */
  format?: string;
}

export const PROVIDERS = {
  elevenlabs: { label: "ElevenLabs", use: "Voiceovers, voice search and sound effects", envFallback: "ELEVENLABS_API_KEY" },
  gdrive: {
    label: "Google Drive",
    use: "Sound library files kept in Google Drive. The server streams them; Claude never sees this key",
    serverOnly: true,
    format: "client_id|client_secret|refresh_token, as written by `soundlib drive-auth` to gdrive-key.txt",
  },
  modal: {
    label: "Modal (voice models)",
    use: "English and German voiceovers on the local voice models. Add one key per Modal account; each job picks one at random. Claude never sees these keys",
    serverOnly: true,
    format: "https://<workspace>--vf-tts-web.<region>.modal.run#<token id>.<token secret>, as printed by services/tts/deploy.py",
  },
} as const satisfies Record<KeyProvider, ProviderInfo>;

export type Provider = KeyProvider;

// Own keys only: "toString" and other names inherited from Object.prototype are not services.
export const isProvider = (v: unknown): v is Provider => typeof v === "string" && Object.hasOwn(PROVIDERS, v);

const providerInfo = (p: Provider): ProviderInfo => PROVIDERS[p];

/** Services whose keys Claude may read over MCP. */
export const CLAUDE_PROVIDERS = (Object.keys(PROVIDERS) as Provider[]).filter((p) => !providerInfo(p).serverOnly);

/** The service Claude asks a key for: one it may read, else ElevenLabs. */
export const claudeProviderOf = (v: unknown): Provider => (isProvider(v) && CLAUDE_PROVIDERS.includes(v) ? v : "elevenlabs");

/** The Worker secret a service falls back to, when it has one and it is set. */
export const envFallbackOf = (env: Env, p: Provider): string | undefined => {
  const name = providerInfo(p).envFallback;
  return name ? env[name] : undefined;
};

/** A pasted value trimmed, or a 400 naming the format the service expects. */
export const cleanValue = (v: unknown, provider: Provider) => {
  const s = typeof v === "string" ? v.trim() : "";
  const format = providerInfo(provider).format;
  if (s.length < 8 || s.length > 1200 || /\s/.test(s)) throw fail(400, `Paste the whole key: one line, no spaces.${format ? ` Format: ${format}.` : ""}`);
  if (provider === "gdrive" && s.split("|").length !== 3) throw fail(400, `A Google Drive key has three parts: ${format}.`);
  if (provider === "modal" && !/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)?\.modal\.run\/?#[^.#]+\.[^.#]+$/i.test(s))
    throw fail(400, `A Modal key looks like ${format}.`);
  return s;
};

/** The key a project chose (settings.voiceKeyId), or "" when none or the JSON is unreadable. */
export function chosenKeyId(settingsJson: string | undefined): string {
  try {
    return String(JSON.parse(settingsJson || "{}").voiceKeyId ?? "");
  } catch {
    return "";
  }
}

/** "a Google Drive", "an ElevenLabs": the article a service name takes, by its first letter. */
export const withArticle = (name: string): string => `${/^[aeiou]/i.test(name) ? "an" : "a"} ${name}`;
