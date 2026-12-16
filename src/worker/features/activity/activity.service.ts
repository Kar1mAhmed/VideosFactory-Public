// The activity feed: one line per change a person would want to see in the dashboard's feed,
// written by the service that performs the change (logActivity), what the dashboard and Claude
// read, how many lines a session may ask for, and the notes a session leaves.
import type { Actor, Env } from "../../platform/env";
import { newId } from "../../platform/ids";
import { now } from "../../platform/time";
import { text } from "../../platform/validate";
import {
  type ActivityLineRow,
  type ActivityRow,
  insertActivity,
  listActivityLines,
  listProjectActivityLines,
  listRecentActivity,
  listRecentProjectActivity,
} from "./activity.repo";
import { activityLimit } from "./activity.rules";

export type { ActivityLineRow, ActivityRow } from "./activity.repo";

/** One line of the feed, as the service that made the change describes it. */
export interface ActivityEntry {
  action: string;
  entityType: string;
  entityId?: string | null;
  projectId?: string | null;
  summary: string;
}

export async function logActivity(env: Env, actor: Actor, entry: ActivityEntry): Promise<void> {
  await insertActivity(env.DB, {
    id: newId("act"),
    actorKind: actor.kind,
    actorName: actor.name,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId ?? null,
    projectId: entry.projectId ?? null,
    summary: entry.summary,
    at: now(),
  });
}

/** The 30 newest lines, of one project when an id is given. */
export const listActivity = (env: Env, projectId: string | undefined): Promise<ActivityRow[]> =>
  projectId ? listRecentProjectActivity(env.DB, projectId) : listRecentActivity(env.DB);

/** The newest lines for Claude, of one project when its id is given. */
export async function recentActivity(env: Env, input: { projectId: string | null; limit: unknown }): Promise<ActivityLineRow[]> {
  const n = activityLimit(input.limit);
  return input.projectId ? listProjectActivityLines(env.DB, input.projectId, n) : listActivityLines(env.DB, n);
}

/** A one-line note from a session, about a project when its id is given. */
export async function leaveNote(env: Env, input: { summary: unknown; projectId: string | null }, actor: Actor): Promise<void> {
  const projectId = input.projectId ?? undefined;
  await logActivity(env, actor, {
    action: "note",
    entityType: projectId ? "project" : "session",
    entityId: projectId,
    projectId,
    summary: text(input.summary, 300),
  });
}
