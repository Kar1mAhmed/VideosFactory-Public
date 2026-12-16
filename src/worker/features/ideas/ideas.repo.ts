// SQL of the ideas board: ideas, idea_images and idea_notes, plus the token-owner lookup that
// lets Claude act for the person who made its token. Rows in, rows out.
import type { IdeaStatus } from "../../../../shared/contracts/ideas";
import { all, first, run } from "../../platform/db";
import type { Actor } from "../../platform/env";

export interface IdeaRow {
  id: string;
  number: number;
  title: string;
  description: string;
  url: string;
  platform: string;
  tags_json: string;
  status: IdeaStatus;
  cover_id: string | null;
  assignee_id: string | null;
  assignee_name: string | null;
  claimed_at: string | null;
  result: string;
  drop_reason: string;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  image_count: number;
  note_count: number;
}

export interface IdeaImageRow {
  id: string;
  idea_id: string;
  file_key: string;
  content_type: string;
  size: number;
  width: number | null;
  height: number | null;
  caption: string;
  position: number;
  created_at: string;
}

export interface IdeaNoteRow {
  id: string;
  body: string;
  kind: "note" | "event";
  author_kind: string;
  author_name: string;
  created_at: string;
}

// A name for a users.id or an api_tokens.id.
const nameOf = (u: string, t: string) =>
  `COALESCE(${u}.name, CASE WHEN ${t}.id IS NOT NULL THEN COALESCE((SELECT name FROM users WHERE id = ${t}.owner_id), 'Claude (' || ${t}.name || ')') END)`;
const SELECT = `SELECT i.*, ${nameOf("cu", "ct")} AS created_by_name, ${nameOf("au", "at")} AS assignee_name,
    (SELECT COUNT(*) FROM idea_images m WHERE m.idea_id = i.id) AS image_count,
    (SELECT COUNT(*) FROM idea_notes n WHERE n.idea_id = i.id AND n.kind = 'note') AS note_count
  FROM ideas i
  LEFT JOIN users cu ON cu.id = i.created_by LEFT JOIN api_tokens ct ON ct.id = i.created_by
  LEFT JOIN users au ON au.id = i.assignee_id LEFT JOIN api_tokens at ON at.id = i.assignee_id`;

/** Active ideas, newest number first, optionally of one status and one assignee. */
export function listActiveIdeas(db: D1Database, f: { status?: string; assignee?: string }): Promise<IdeaRow[]> {
  const where = ["i.archived_at IS NULL"];
  const binds: string[] = [];
  if (f.status) {
    where.push("i.status = ?");
    binds.push(f.status);
  }
  if (f.assignee) {
    where.push("i.assignee_id = ?");
    binds.push(f.assignee);
  }
  return all<IdeaRow>(db, `${SELECT} WHERE ${where.join(" AND ")} ORDER BY i.number DESC`, ...binds);
}

export const findIdeaByNumber = (db: D1Database, n: number) => first<IdeaRow>(db, `${SELECT} WHERE i.archived_at IS NULL AND i.number = ?`, n);

export const findIdeaById = (db: D1Database, id: string) => first<IdeaRow>(db, `${SELECT} WHERE i.archived_at IS NULL AND i.id = ?`, id);

export const listIdeaImages = (db: D1Database, ideaId: string) =>
  all<IdeaImageRow>(db, "SELECT * FROM idea_images WHERE idea_id = ? ORDER BY position, created_at", ideaId);

export const listIdeaNotes = (db: D1Database, ideaId: string) => all<IdeaNoteRow>(db, "SELECT * FROM idea_notes WHERE idea_id = ? ORDER BY created_at", ideaId);

/** A new idea; its number is the next free one, taken in the same statement. Throws on a UNIQUE clash (two at once). */
export const insertIdea = (
  db: D1Database,
  i: { id: string; title: string; description: string; url: string; platform: string; tagsJson: string; createdBy: string | null; at: string },
) =>
  run(
    db,
    `INSERT INTO ideas (id, number, title, description, url, platform, tags_json, created_by, created_at, updated_at)
         VALUES (?, (SELECT COALESCE(MAX(number), 0) + 1 FROM ideas), ?, ?, ?, ?, ?, ?, ?, ?)`,
    i.id,
    i.title,
    i.description,
    i.url,
    i.platform,
    i.tagsJson,
    i.createdBy,
    i.at,
    i.at,
  );

export const updateIdeaFields = (
  db: D1Database,
  id: string,
  f: { title: string; description: string; url: string; platform: string; tagsJson: string; result: string; coverId: string | null; at: string },
) =>
  run(
    db,
    "UPDATE ideas SET title = ?, description = ?, url = ?, platform = ?, tags_json = ?, result = ?, cover_id = ?, updated_at = ? WHERE id = ?",
    f.title,
    f.description,
    f.url,
    f.platform,
    f.tagsJson,
    f.result,
    f.coverId,
    f.at,
    id,
  );

/**
 * Move an idea to a new status only from the state that was read (status and assignee), so two
 * people acting at once cannot both win. Returns how many rows changed: 0 means someone was first.
 */
export async function updateIdeaStatus(
  db: D1Database,
  id: string,
  from: { status: IdeaStatus; assigneeId: string | null },
  to: { status: IdeaStatus; assigneeId: string | null; claimedAt: string | null; result: string; dropReason: string; closedAt: string | null; at: string },
): Promise<number> {
  const res = await run(
    db,
    `UPDATE ideas SET status = ?, assignee_id = ?, claimed_at = ?, result = ?, drop_reason = ?, closed_at = ?, updated_at = ?
       WHERE id = ? AND status = ? AND assignee_id IS ?`,
    to.status,
    to.assigneeId,
    to.claimedAt,
    to.result,
    to.dropReason,
    to.closedAt,
    to.at,
    id,
    from.status,
    from.assigneeId,
  );
  return res.meta.changes;
}

export const setIdeaCover = (db: D1Database, id: string, coverId: string | null, at: string) =>
  run(db, "UPDATE ideas SET cover_id = ?, updated_at = ? WHERE id = ?", coverId, at, id);

export const touchIdea = (db: D1Database, id: string, at: string) => run(db, "UPDATE ideas SET updated_at = ? WHERE id = ?", at, id);

export const archiveIdeaRow = (db: D1Database, id: string, at: string) => run(db, "UPDATE ideas SET archived_at = ? WHERE id = ?", at, id);

// ---- notes ----

export const insertIdeaNote = (db: D1Database, n: { id: string; ideaId: string; body: string; kind: "note" | "event"; at: string }, actor: Actor) =>
  run(
    db,
    "INSERT INTO idea_notes (id, idea_id, body, kind, author_kind, author_id, author_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    n.id,
    n.ideaId,
    n.body,
    n.kind,
    actor.kind,
    actor.id,
    actor.name,
    n.at,
  );

// ---- pictures ----

/** How many pictures an idea has and the last position taken (-1 when none). */
export const countIdeaImages = async (db: D1Database, ideaId: string): Promise<{ n: number; last: number }> =>
  (await first<{ n: number; last: number }>(db, "SELECT COUNT(*) AS n, COALESCE(MAX(position), -1) AS last FROM idea_images WHERE idea_id = ?", ideaId)) ?? {
    n: 0,
    last: -1,
  };

export const insertIdeaImage = (
  db: D1Database,
  m: {
    id: string;
    ideaId: string;
    key: string;
    contentType: string;
    size: number;
    width: number | null;
    height: number | null;
    caption: string;
    position: number;
    createdBy: string | null;
    at: string;
  },
) =>
  run(
    db,
    "INSERT INTO idea_images (id, idea_id, file_key, content_type, size, width, height, caption, position, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    m.id,
    m.ideaId,
    m.key,
    m.contentType,
    m.size,
    m.width,
    m.height,
    m.caption,
    m.position,
    m.createdBy,
    m.at,
  );

export const ideaImageBelongs = async (db: D1Database, imageId: string, ideaId: string): Promise<boolean> =>
  Boolean(await first(db, "SELECT 1 FROM idea_images WHERE id = ? AND idea_id = ?", imageId, ideaId));

/** Delete one picture of an idea; returns how many rows went (0 when it was not the idea's). */
export const deleteIdeaImage = async (db: D1Database, imageId: string, ideaId: string): Promise<number> =>
  (await run(db, "DELETE FROM idea_images WHERE id = ? AND idea_id = ?", imageId, ideaId)).meta.changes;

export const findFirstIdeaImageId = async (db: D1Database, ideaId: string): Promise<string | null> =>
  (await first<{ id: string }>(db, "SELECT id FROM idea_images WHERE idea_id = ? ORDER BY position LIMIT 1", ideaId))?.id ?? null;

/** A picture of an idea that is not archived. */
export const findActiveIdeaImage = (db: D1Database, imageId: string) =>
  first<IdeaImageRow>(db, "SELECT m.* FROM idea_images m JOIN ideas i ON i.id = m.idea_id WHERE m.id = ? AND i.archived_at IS NULL", imageId);
