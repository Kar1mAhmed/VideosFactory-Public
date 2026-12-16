// SQL of the community (community owns community_posts): writing a post, one post, a page of
// threads (indexes idx_community_threads and idx_community_project_threads, migration 0032),
// their replies (idx_community_replies) and removing a thread or a reply. The author's name and
// photo, the project's name and the linked video's or script's title are joined read-only.
import type { CommunityAuthorKind, CommunityLinkKind } from "../../../../shared/contracts/community";
import { all, first, run } from "../../platform/db";

export interface PostRow {
  id: string;
  author_kind: CommunityAuthorKind;
  author_id: string;
  body: string;
  project_id: string | null;
  link_kind: CommunityLinkKind | null;
  link_id: string | null;
  reply_to: string | null;
  created_at: string;
  /** The person's name; for Claude, the person its token works for, else "Claude (token name)". */
  author_name: string;
  author_user_id: string | null;
  author_avatar_key: string | null;
  token_name: string | null;
  project_name: string | null;
  link_title: string | null;
}

const SELECT = `SELECT c.*,
  CASE WHEN c.author_kind = 'user' THEN COALESCE(u.name, 'Former member')
       ELSE COALESCE(o.name, 'Claude (' || COALESCE(t.name, 'removed token') || ')') END AS author_name,
  CASE WHEN c.author_kind = 'user' THEN u.id ELSE o.id END AS author_user_id,
  CASE WHEN c.author_kind = 'user' THEN u.avatar_key ELSE o.avatar_key END AS author_avatar_key,
  t.name AS token_name,
  p.name AS project_name,
  COALESCE(v.title, s.title) AS link_title
FROM community_posts c
LEFT JOIN users u ON c.author_kind = 'user' AND u.id = c.author_id
LEFT JOIN api_tokens t ON c.author_kind = 'claude' AND t.id = c.author_id
LEFT JOIN users o ON o.id = t.owner_id
LEFT JOIN projects p ON p.id = c.project_id
LEFT JOIN videos v ON c.link_kind = 'video' AND v.id = c.link_id
LEFT JOIN scripts s ON c.link_kind = 'script' AND s.id = c.link_id`;

export const insertPost = (
  db: D1Database,
  p: {
    id: string;
    authorKind: CommunityAuthorKind;
    authorId: string;
    body: string;
    projectId: string | null;
    linkKind: CommunityLinkKind | null;
    linkId: string | null;
    replyTo: string | null;
    at: string;
  },
) =>
  run(
    db,
    "INSERT INTO community_posts (id, author_kind, author_id, body, project_id, link_kind, link_id, reply_to, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    p.id,
    p.authorKind,
    p.authorId,
    p.body,
    p.projectId,
    p.linkKind,
    p.linkId,
    p.replyTo,
    p.at,
  );

export const findPostRow = (db: D1Database, id: string) => first<PostRow>(db, `${SELECT} WHERE c.id = ?`, id);

/** The newest first posts older than `before`, of one project when given. */
export function listThreadRows(db: D1Database, filter: { projectId: string | null; before: string | null; limit: number }): Promise<PostRow[]> {
  const where = ["c.reply_to IS NULL"];
  const binds: unknown[] = [];
  if (filter.projectId) {
    where.push("c.project_id = ?");
    binds.push(filter.projectId);
  }
  if (filter.before) {
    where.push("c.created_at < ?");
    binds.push(filter.before);
  }
  return all<PostRow>(db, `${SELECT} WHERE ${where.join(" AND ")} ORDER BY c.created_at DESC LIMIT ?`, ...binds, filter.limit);
}

/** The replies of the given threads, oldest first. At most COMMUNITY_PAGE_MAX ids. */
export const listReplyRows = (db: D1Database, threadIds: string[]): Promise<PostRow[]> =>
  threadIds.length
    ? all<PostRow>(db, `${SELECT} WHERE c.reply_to IN (${threadIds.map(() => "?").join(", ")}) ORDER BY c.created_at`, ...threadIds)
    : Promise.resolve([]);

/** Removes a post and, for a first post, its replies. */
export const deletePostRows = (db: D1Database, id: string) => run(db, "DELETE FROM community_posts WHERE id = ? OR reply_to = ?", id, id);
