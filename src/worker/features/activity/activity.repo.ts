// SQL of the activity feed: writing a line, and the newest lines, for everything (index
// activity_recent) or for one project (idx_activity_project, migration 0027).
import type { ActivityView } from "../../../../shared/contracts/activity";
import { all, run } from "../../platform/db";

export const insertActivity = (
  db: D1Database,
  a: {
    id: string;
    actorKind: string;
    actorName: string;
    action: string;
    entityType: string;
    entityId: string | null;
    projectId: string | null;
    summary: string;
    at: string;
  },
) =>
  run(
    db,
    "INSERT INTO activity (id, actor_kind, actor_name, action, entity_type, entity_id, project_id, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    a.id,
    a.actorKind,
    a.actorName,
    a.action,
    a.entityType,
    a.entityId,
    a.projectId,
    a.summary,
    a.at,
  );

/** A line of the feed, as stored (the table's columns, in order). */
export type ActivityRow = ActivityView;

/** The few columns Claude reads in get_activity. */
export interface ActivityLineRow {
  actor_name: string;
  summary: string;
  created_at: string;
}

export const listRecentActivity = (db: D1Database) => all<ActivityRow>(db, "SELECT * FROM activity ORDER BY created_at DESC LIMIT 30");

export const listRecentProjectActivity = (db: D1Database, projectId: string) =>
  all<ActivityRow>(db, "SELECT * FROM activity WHERE project_id = ? ORDER BY created_at DESC LIMIT 30", projectId);

export const listActivityLines = (db: D1Database, limit: number) =>
  all<ActivityLineRow>(db, "SELECT actor_name, summary, created_at FROM activity ORDER BY created_at DESC LIMIT ?", limit);

export const listProjectActivityLines = (db: D1Database, projectId: string, limit: number) =>
  all<ActivityLineRow>(db, "SELECT actor_name, summary, created_at FROM activity WHERE project_id = ? ORDER BY created_at DESC LIMIT ?", projectId, limit);
