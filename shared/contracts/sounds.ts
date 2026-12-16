// What the sound library API sends and receives: the sound as the dashboard sees it, the list,
// search and import replies, and the bodies it accepts. Pure types and constants.

export const SOUND_KINDS = ["sfx", "music"] as const;
export type SoundKind = (typeof SOUND_KINDS)[number];

/** How safe a sound is to publish: brand or unclear-rights sounds are "risky". */
export const SOUND_RISKS = ["safe", "attribution", "risky"] as const;
export type SoundRisk = (typeof SOUND_RISKS)[number];

/** Orders of GET /api/sounds (the browse list). */
export const SOUND_LIST_SORTS = ["group", "name", "used", "new", "length"] as const;
export type SoundListSort = (typeof SOUND_LIST_SORTS)[number];

/** Orders of the ranked search (GET /api/sounds/search, search_sounds). */
export const SOUND_SEARCH_SORTS = ["relevance", "name", "shortest", "longest", "newest", "most_used"] as const;
export type SoundSearchSort = (typeof SOUND_SEARCH_SORTS)[number];

export interface SoundView {
  id: string;
  slug: string;
  kind: SoundKind;
  name: string;
  description: string;
  category: string;
  tags: string[];
  hasFile: boolean;
  contentType: string | null;
  size: number;
  durationMs: number | null;
  loudnessLufs: number | null;
  isLoop: boolean;
  source: string;
  sourceUrl: string;
  license: string;
  credit: string;
  notes: string;
  useCount: number;
  lastUsedAt: string | null;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
  useFor: string;
  aliases: string[];
  library: string;
  peakOffsetMs: number | null;
  onsetMs: number | null;
  energyLowShare: number | null;
  bpm: number | null;
  risk: SoundRisk;
  riskNote: string;
  contentId: string;
  licenseUrl: string;
  licenseVersion: string;
  downloadDate: string;
  creditRequired: boolean;
  redistributable: boolean;
  aiTrainingOk: boolean;
}

/** Library counts shown above the list: sounds per kind, and per category and in total for one kind. */
export interface SoundStats {
  counts: Record<SoundKind, number>;
  categories: [string, number][];
  ready: { count: number; durationMs: number; size: number };
}

/** GET /api/sounds */
export interface SoundListResponse extends SoundStats {
  sounds: SoundView[];
  total: number;
}

/** One search result: the sound, its score and which query words it answered. */
export interface SoundHit {
  sound: SoundView;
  score: number;
  matched: string[];
}

/** GET /api/sounds/search */
export interface SoundSearchResponse {
  hits: SoundHit[];
  total: number;
}

/** POST /api/sounds/upload: the stored file, to pass as `fileKey` when the sound is created. */
export interface StoredAudio {
  key: string;
  contentType: string;
  size: number;
}

/** POST /api/sounds and PATCH /api/sounds/:id. On PATCH only the fields sent change. */
export interface SoundInput {
  kind?: SoundKind;
  name?: string;
  description?: string;
  category?: string;
  tags?: string[];
  fileKey?: string;
  durationMs?: number | null;
  loudnessLufs?: number | null;
  isLoop?: boolean;
  source?: string;
  sourceUrl?: string;
  license?: string;
  credit?: string;
  notes?: string;
}

/** One row of the library index sent to POST /api/sounds/import (`soundlib publish`). */
export interface SoundImportInput {
  id: string;
  kind: SoundKind;
  name: string;
  fileKey: string;
  slug?: string;
  description?: string;
  category?: string;
  tags?: string[];
  aliases?: string[];
  useFor?: string;
  library?: string;
  size?: number;
  durationMs?: number;
  loudnessLufs?: number;
  isLoop?: boolean | number;
  source?: string;
  sourceUrl?: string;
  license?: string;
  credit?: string;
  peakOffsetMs?: number;
  onsetMs?: number;
  energyLowShare?: number;
  bpm?: number;
  risk?: SoundRisk;
  riskNote?: string;
  contentId?: string;
  licenseUrl?: string;
  licenseVersion?: string;
  downloadDate?: string;
  creditRequired?: boolean | number;
  redistributable?: boolean | number;
  aiTrainingOk?: boolean | number;
}

/** POST /api/sounds/import */
export interface SoundImportResponse {
  upserted: number;
  rowsWritten: number;
  skipped: { id: string; reason: string }[];
}

/** POST /api/sounds/reindex */
export interface SoundReindexResponse {
  sounds: number;
}

/** PUT /api/dl/sounds/:id (the signed upload link) */
export interface SoundUploadResponse {
  ok: true;
  sound: string;
  size: number;
}

/** GET /api/sounds/:id, POST /api/sounds and PATCH /api/sounds/:id */
export interface SoundResponse {
  sound: SoundView;
}

// ---- the team's audio folder in Google Drive ----

/** One entry of a folder: a subfolder or a file. */
export interface AudioFolderItem {
  id: string;
  name: string;
  mimeType: string;
  size: number | null;
  modifiedTime: string;
  folder: boolean;
}

/** GET /api/audio-folder: one page of one folder, subfolders first. */
export interface AudioFolderListing {
  folder: { id: string; path: string };
  items: AudioFolderItem[];
  nextPageToken: string | null;
}

/** POST /api/audio-folder/upload and PUT /api/dl/audio-folder/upload/:folder */
export interface AudioFolderUploadResponse {
  ok: true;
  id: string;
  name: string;
  size: number;
  folder: string;
}
