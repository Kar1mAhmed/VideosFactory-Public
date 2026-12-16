// What the skills API sends and receives: global skills, the versioned Markdown rules every
// project follows. Pure types; the Worker builds these in features/skills/skills.view.ts.

/** One skill in the list (GET /api/skills). `body` is only there when the Worker asks for it (the brief). */
export interface SkillListItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  isEnabled: boolean;
  sortOrder: number;
  version: number;
  updatedAt: string;
  words: number;
  body?: string;
}

/** One saved version of a skill's text, newest first. Keys are the database's, as sent today. */
export interface SkillVersionEntry {
  version: number;
  note: string;
  created_by_kind: string;
  created_by_name: string;
  created_at: string;
}

/** One skill at one version, with its version list (GET /api/skills/:id, POST and PUT replies). */
export interface SkillView {
  id: string;
  slug: string;
  name: string;
  description: string;
  isEnabled: boolean;
  sortOrder: number;
  currentVersion: number;
  version: number;
  body: string;
  versions: SkillVersionEntry[];
}

/** POST /api/skills */
export interface SkillCreateInput {
  name: string;
  description?: string;
  body?: string;
}

/** PUT /api/skills/:id. Only what is sent changes; a new body makes a new version. */
export interface SkillSaveInput {
  name?: string;
  description?: string;
  body?: string;
  isEnabled?: boolean;
  note?: string;
  baseVersion?: number;
}

/** GET /api/skills */
export interface SkillListResponse {
  skills: SkillListItem[];
}

/** GET /api/skills/:id, POST /api/skills, PUT /api/skills/:id */
export interface SkillResponse {
  skill: SkillView;
}
