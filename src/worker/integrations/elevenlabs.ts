// Voice discovery through the ElevenLabs API, so a person can pick a project's
// voice in the dashboard by listening instead of pasting an id. Uses the
// project's ElevenLabs key (features/settings); with no key at all, a person types an id.

import type { VoiceView } from "../../../shared/contracts/voice";
import { fail } from "../platform/errors";

const API = "https://api.elevenlabs.io";

/** A voice as the dashboard shows it (shared/contracts/voice.ts). */
export type Voice = VoiceView;

async function eleven<T>(key: string, path: string, params: Record<string, string | number | undefined> = {}): Promise<T> {
  if (!key) throw fail(503, "No ElevenLabs key: add one under Settings, Configuration.");
  const url = new URL(API + path);
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
  let res: Response;
  try {
    res = await fetch(url, { headers: { "xi-api-key": key, accept: "application/json" } });
  } catch {
    throw fail(502, "Could not reach ElevenLabs. Try again in a moment.");
  }
  if (res.status === 401 || res.status === 403)
    throw fail(502, "ElevenLabs refused the API key. Check the key under Settings, Configuration, and what the key is allowed to read.");
  if (res.status === 404) throw fail(404, "ElevenLabs has no voice with that id on this account.");
  if (!res.ok) throw fail(502, `ElevenLabs answered with an error (${res.status}).`);
  return (await res.json()) as T;
}

const str = (v: unknown) => (typeof v === "string" ? v : "");

function fromAccount(v: Record<string, unknown>): Voice {
  const labels = (v.labels && typeof v.labels === "object" ? v.labels : {}) as Record<string, unknown>;
  return {
    id: str(v.voice_id),
    name: str(v.name),
    description: str(v.description) || str(labels.descriptive) || str(labels.description),
    gender: str(labels.gender),
    age: str(labels.age),
    accent: str(labels.accent),
    language: str(labels.language),
    useCase: str(labels.use_case),
    category: str(v.category),
    previewUrl: str(v.preview_url) || null,
    source: "account",
  };
}

function fromLibrary(v: Record<string, unknown>): Voice {
  return {
    id: str(v.voice_id),
    name: str(v.name),
    description: str(v.description) || str(v.descriptive),
    gender: str(v.gender),
    age: str(v.age),
    accent: str(v.accent),
    language: str(v.language),
    useCase: str(v.use_case),
    category: str(v.category),
    previewUrl: str(v.preview_url) || null,
    source: "library",
  };
}

export async function listVoices(
  key: string,
  o: { source: "account" | "library"; search?: string; language?: string; gender?: string; page?: number; pageToken?: string },
): Promise<{ voices: Voice[]; hasMore: boolean; nextPage: string | null }> {
  if (o.source === "library") {
    const page = Math.max(0, Math.floor(o.page ?? 0));
    const data = await eleven<{ voices?: Record<string, unknown>[]; has_more?: boolean }>(key, "/v1/shared-voices", {
      page_size: 30,
      page,
      search: o.search,
      language: o.language,
      gender: o.gender,
      sort: "trending",
    });
    return { voices: (data.voices ?? []).map(fromLibrary), hasMore: Boolean(data.has_more), nextPage: data.has_more ? String(page + 1) : null };
  }
  const data = await eleven<{ voices?: Record<string, unknown>[]; has_more?: boolean; next_page_token?: string | null }>(key, "/v2/voices", {
    page_size: 50,
    search: o.search,
    gender: o.gender,
    next_page_token: o.pageToken,
    include_total_count: "false",
  });
  let voices = (data.voices ?? []).map(fromAccount);
  // Account voices carry the language as a free label, so it is filtered here.
  const language = o.language?.toLowerCase();
  if (language) voices = voices.filter((v) => !v.language || v.language.toLowerCase().startsWith(language));
  return { voices, hasMore: Boolean(data.has_more), nextPage: data.has_more ? (data.next_page_token ?? null) : null };
}

export async function getVoice(key: string, id: string): Promise<Voice> {
  if (!/^[A-Za-z0-9]{10,40}$/.test(id)) throw fail(400, "That does not look like an ElevenLabs voice id.");
  return fromAccount(await eleven<Record<string, unknown>>(key, `/v1/voices/${id}`));
}

/** An account's credits as ElevenLabs reports them (GET /v1/user/subscription). */
export interface Subscription {
  plan: string;
  status: string;
  used: number;
  quota: number;
  /** When the used count goes back to 0 (ISO). */
  resetsAt: string | null;
  /** Next payment, paid plans only (ISO). */
  renewsAt: string | null;
}

const isoFromUnix = (v: unknown): string | null => (typeof v === "number" && v > 0 ? new Date(v * 1000).toISOString() : null);

/**
 * The key's account credits, or `{ error }` saying in a person's words why ElevenLabs would not
 * tell (refused key, a restricted key without the User read permission, service down). Never throws.
 */
export async function getSubscription(key: string): Promise<Subscription | { error: string }> {
  let res: Response;
  try {
    res = await fetch(`${API}/v1/user/subscription`, { headers: { "xi-api-key": key, accept: "application/json" } });
  } catch {
    return { error: "Could not reach ElevenLabs." };
  }
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    if (/missing_permissions|user_read/i.test(body)) return { error: "The key may not read the account (give it the User read permission on ElevenLabs)." };
    if (res.status === 401 || res.status === 403) return { error: "ElevenLabs refused the key." };
    return { error: `ElevenLabs answered with an error (${res.status}).` };
  }
  const d = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0);
  const invoice = d.next_invoice && typeof d.next_invoice === "object" ? (d.next_invoice as Record<string, unknown>) : null;
  return {
    plan: str(d.tier),
    status: str(d.status),
    used: num(d.character_count),
    quota: num(d.character_limit),
    resetsAt: isoFromUnix(d.next_character_count_reset_unix),
    renewsAt: isoFromUnix(invoice?.next_payment_attempt_unix),
  };
}
