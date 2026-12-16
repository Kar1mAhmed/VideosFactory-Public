// What the activity feed (/api/activity) sends: one line per change a person would want to
// see. Pure types and constants, shared by the Worker and the web.

export const ACTOR_KINDS = ["user", "claude", "system"] as const;
export type ActorKind = (typeof ACTOR_KINDS)[number];

/** One line of the feed, as stored. */
export interface ActivityView {
  id: string;
  actor_kind: ActorKind;
  actor_name: string;
  /** What happened: created, saved, archived, note... */
  action: string;
  entity_type: string;
  entity_id: string | null;
  project_id: string | null;
  summary: string;
  created_at: string;
}

/** GET /api/activity: the 30 newest lines, of one project with ?project=. */
export interface ActivityListView {
  activity: ActivityView[];
}
