// What the projects API sends and receives: projects, their settings and branding, the setup
// checklist and the history of changes. Pure types and constants; the Worker builds these in
// features/projects/projects.view.ts.
import type { Branding } from "../domain/branding";
import type { Visuals } from "../domain/visuals";
import type { VoiceProvider } from "../domain/voice";

export const PROJECT_STATUSES = ["draft", "active", "paused"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

/** The tile colour of a project card; new projects take the next one in turn. */
export const PROJECT_COLORS = ["lilac", "mint", "sun", "coral", "sky"] as const;
export type ProjectColor = (typeof PROJECT_COLORS)[number];

/** A project's settings, always complete: the Worker fills every missing value with its default. */
export interface ProjectSettings {
  videoLengthSec: number;
  postsPerDay: number;
  voiceId: string;
  voiceName: string;
  voiceModel: string;
  voiceStability: number;
  voiceSimilarity: number;
  voiceDirection: string;
  /** English/German: "modal" (the team's voice models) or "elevenlabs". Other languages always use ElevenLabs. */
  voiceProvider: VoiceProvider;
  /** Which ElevenLabs key (api_keys.id); empty means the default key. */
  voiceKeyId: string;
  /** English/German: which local voice model voice (shared/tts-voices.json); empty means the language default. */
  localVoice: string;
  /** How pictures are made: code, generated (Modal), mixed, or auto (Claude decides from the style); shared/domain/visuals.ts. */
  visuals: Visuals;
  audience: string;
  tone: string;
  concept: string;
  pillars: string[];
  /** YouTube category id for uploads (shared/domain/captions.ts YOUTUBE_CATEGORIES); default 22, People & Blogs. */
  youtubeCategory: string;
  /** When true, a person approves each script before it is produced. Off by default: scripts Claude writes arrive approved. */
  requireScriptApproval: boolean;
}

export interface ProjectView {
  id: string;
  slug: string;
  name: string;
  description: string;
  language: string;
  status: ProjectStatus;
  color: ProjectColor;
  styleId: string | null;
  customInstructions: string;
  settings: ProjectSettings;
  branding: Branding;
  ownerId: string | null;
  ownerName: string | null;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
}

/** One project in GET /api/projects: the project with its style's name, version, tokens and cover frame. */
export interface ProjectListItem extends ProjectView {
  styleName: string | null;
  styleVersion: number | null;
  /** The style's tokens as stored (shared/domain/style.ts StyleTokens), or null. */
  styleTokens: unknown;
  /** R2 key of the style's first example frame, or null. */
  styleCover: string | null;
}

export interface ProjectSetupItem {
  key: string;
  label: string;
  done: boolean;
  hint: string;
}

/** What is still empty on a project, in the order worth filling it. */
export interface ProjectSetup {
  done: number;
  total: number;
  items: ProjectSetupItem[];
}

/** The project's own style copy, and the library style it came from. */
export interface ProjectStyleView {
  id: string;
  name: string;
  version: number;
  originVersion: number | null;
  /** Keys are the database's, as sent today. */
  origin: { id: string; name: string; current_version: number } | null;
}

/** GET /api/projects/:id */
export interface ProjectDetailView {
  setup: ProjectSetup;
  scriptsToReview: number;
  project: ProjectView;
  style: ProjectStyleView | null;
}

/** PATCH /api/projects/:id and POST /api/projects/:id/restore */
export interface ProjectSavedView {
  project: ProjectView;
  setup: ProjectSetup;
}

/** One recorded change, newest first (GET /api/projects/:id/history). */
export interface ProjectHistoryEntry {
  id: string;
  changed: string;
  note: string;
  byKind: string;
  byName: string;
  at: string;
}

/** POST /api/projects. `styleId` is a library style; the project gets its own copy. */
export interface ProjectCreateInput {
  name: string;
  styleId: string;
  description?: string;
  language?: string;
  customInstructions?: string;
  settings?: Partial<ProjectSettings>;
  ownerId?: string;
}

/** PATCH /api/projects/:id. Only what is sent changes; settings and branding merge. `ownerId` null or "" unassigns. */
export interface ProjectUpdateInput {
  name?: string;
  description?: string;
  language?: string;
  status?: ProjectStatus;
  color?: ProjectColor;
  customInstructions?: string;
  settings?: Partial<ProjectSettings>;
  branding?: Partial<Branding>;
  ownerId?: string | null;
}

/** POST /api/projects/:id/restore */
export interface ProjectRestoreInput {
  historyId: string;
}

/** POST /api/projects/:id/style: move the project onto a fresh copy of a library style. */
export interface ProjectStyleInput {
  styleId: string;
}

/** GET /api/projects */
export interface ProjectListResponse {
  projects: ProjectListItem[];
}

/** POST /api/projects and POST /api/projects/:id/style */
export interface ProjectResponse {
  project: ProjectView;
}

/** GET /api/projects/:id/history */
export interface ProjectHistoryResponse {
  history: ProjectHistoryEntry[];
}

/** PUT /api/dl/branding/:id (the signed upload link of a branding file): where the file was stored. */
export interface BrandFileUploadResponse {
  ok: true;
  project: string;
  file: string;
  key: string;
  contentType: string;
  size: number;
}
