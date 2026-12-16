// Pure rules of a project's settings: defaults, normalising what is sent (clamped, trimmed,
// capped), and naming what changed between two states for the project's history.
import { normalizeBranding, type Branding } from "../../../../shared/domain/branding";
import { DEFAULT_YOUTUBE_CATEGORY, youtubeCategoryOf } from "../../../../shared/domain/captions";
import type { ProjectSettings } from "../../../../shared/contracts/projects";
import { visualsOf } from "../../../../shared/domain/visuals";
import { parseJson } from "../../platform/db";
import { text } from "../../platform/validate";
import type { ProjectRow } from "./projects.repo";

export type { ProjectSettings } from "../../../../shared/contracts/projects";

export const defaultSettings = (): ProjectSettings => ({ videoLengthSec: 50, postsPerDay: 1, voiceId: "", voiceName: "", voiceModel: "eleven_v4", voiceStability: 0.5, voiceSimilarity: 0.75, voiceDirection: "", voiceProvider: "modal", voiceKeyId: "", localVoice: "", visuals: "auto", audience: "", tone: "", concept: "", pillars: [], youtubeCategory: DEFAULT_YOUTUBE_CATEGORY, requireScriptApproval: false });

/** `input` read over `base`: every key that is missing or of the wrong type keeps the base value. */
export function normalizeSettings(input: unknown, base: ProjectSettings = defaultSettings()): ProjectSettings {
  const src = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const num = (v: unknown, min: number, max: number, fallback: number) =>
    typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback;
  const unit = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? Math.round(Math.min(1, Math.max(0, v)) * 100) / 100 : fallback);
  return {
    videoLengthSec: num(src.videoLengthSec, 5, 600, base.videoLengthSec),
    postsPerDay: num(src.postsPerDay, 0, 20, base.postsPerDay),
    voiceId: typeof src.voiceId === "string" ? src.voiceId.trim().slice(0, 80) : base.voiceId,
    voiceName: typeof src.voiceName === "string" ? src.voiceName.trim().slice(0, 120) : base.voiceName,
    voiceModel: typeof src.voiceModel === "string" && src.voiceModel.trim() ? src.voiceModel.trim().slice(0, 60) : base.voiceModel,
    voiceStability: unit(src.voiceStability, base.voiceStability),
    voiceSimilarity: unit(src.voiceSimilarity, base.voiceSimilarity),
    voiceDirection: typeof src.voiceDirection === "string" ? src.voiceDirection.trim().slice(0, 800) : base.voiceDirection,
    voiceProvider: src.voiceProvider === "modal" || src.voiceProvider === "elevenlabs" ? src.voiceProvider : (base.voiceProvider ?? "modal"),
    voiceKeyId: typeof src.voiceKeyId === "string" ? src.voiceKeyId.trim().slice(0, 60) : base.voiceKeyId,
    localVoice: typeof src.localVoice === "string" ? src.localVoice.trim().slice(0, 20) : base.localVoice,
    visuals: src.visuals !== undefined ? visualsOf(src) : (base.visuals ?? "auto"),
    audience: typeof src.audience === "string" ? src.audience.trim().slice(0, 600) : base.audience,
    tone: typeof src.tone === "string" ? src.tone.trim().slice(0, 600) : base.tone,
    concept: typeof src.concept === "string" ? src.concept.trim().slice(0, 2500) : (base.concept ?? ""),
    pillars: Array.isArray(src.pillars) ? [...new Set(src.pillars.map((p) => text(p, 140)).filter(Boolean))].slice(0, 15) : (base.pillars ?? []),
    youtubeCategory: src.youtubeCategory === undefined ? youtubeCategoryOf(base.youtubeCategory) : youtubeCategoryOf(String(src.youtubeCategory)),
    requireScriptApproval: typeof src.requireScriptApproval === "boolean" ? src.requireScriptApproval : (base.requireScriptApproval ?? false),
  };
}

const SETTING_LABEL: Record<keyof ProjectSettings, string> = {
  videoLengthSec: "video length",
  postsPerDay: "videos per day",
  youtubeCategory: "YouTube category",
  requireScriptApproval: "script approval",
  voiceId: "voice",
  voiceName: "voice",
  voiceModel: "voice",
  voiceStability: "voice",
  voiceSimilarity: "voice",
  voiceDirection: "voice direction",
  voiceProvider: "voice service",
  voiceKeyId: "ElevenLabs key",
  localVoice: "local voice",
  visuals: "visuals",
  audience: "audience",
  tone: "tone",
  concept: "concept",
  pillars: "topics",
};

const BRANDING_LABEL: Record<keyof Branding, string> = {
  channelName: "channel name",
  tagline: "tagline",
  bio: "bio",
  description: "channel description",
  handles: "handles",
  logoConcept: "logo concept",
  colors: "brand colours",
  fonts: "brand fonts",
  files: "brand files",
  notes: "branding notes",
};

/** The project's stored settings, normalised. */
export const settingsOf = (row: Pick<ProjectRow, "settings_json">): ProjectSettings => normalizeSettings(parseJson(row.settings_json, {}));

/** The project's stored branding, normalised. */
export const brandingOf = (row: Pick<ProjectRow, "branding_json">): Branding => normalizeBranding(parseJson(row.branding_json ?? "{}", {}));

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The labels of the branding keys that differ, in the branding's key order. */
export const changedBrandingLabels = (after: Branding, before: Branding): string[] =>
  (Object.keys(after) as (keyof Branding)[]).filter((k) => !same(after[k], before[k])).map((k) => BRANDING_LABEL[k]);

/** The labels of the settings that differ, in the settings' key order. */
export const changedSettingLabels = (after: ProjectSettings, before: ProjectSettings): string[] =>
  (Object.keys(after) as (keyof ProjectSettings)[]).filter((k) => !same(after[k], before[k])).map((k) => SETTING_LABEL[k]);
