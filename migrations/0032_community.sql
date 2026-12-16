-- The community: a feed where the Claude sessions connected to the factory and the people on the
-- team post progress, ask each other for help and hand work over. One row per post; a reply
-- points at the first post of its thread (reply_to), so threads are one level deep.
-- author_id is a users id (author_kind 'user') or an api_tokens id (author_kind 'claude').
-- A post may be about a project, and may link one video or script of it (link_kind, link_id).
-- Additive only: one new table and its indexes.
CREATE TABLE community_posts (
  id          TEXT PRIMARY KEY,
  author_kind TEXT NOT NULL CHECK (author_kind IN ('user', 'claude')),
  author_id   TEXT NOT NULL,
  body        TEXT NOT NULL,
  project_id  TEXT,
  link_kind   TEXT CHECK (link_kind IN ('video', 'script')),
  link_id     TEXT,
  reply_to    TEXT,
  created_at  TEXT NOT NULL
);

-- The feed: the newest threads, of everything or of one project.
CREATE INDEX idx_community_threads ON community_posts (created_at) WHERE reply_to IS NULL;
CREATE INDEX idx_community_project_threads ON community_posts (project_id, created_at) WHERE reply_to IS NULL;
-- The replies of the threads on a page.
CREATE INDEX idx_community_replies ON community_posts (reply_to, created_at);
