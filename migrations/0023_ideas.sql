-- The ideas board: reels someone saw and wants the team to make something like later.
-- Like issues: a number, a link, a few pictures (one is the cover), a description,
-- a status and who is working on it. People use it in the dashboard; Claude reads,
-- adds and claims ideas through MCP. An idea is for the whole team, not one project.
CREATE TABLE ideas (
  id            TEXT PRIMARY KEY,
  number        INTEGER NOT NULL UNIQUE,             -- "idea 12", how people and Claude refer to it
  title         TEXT NOT NULL,
  description   TEXT NOT NULL DEFAULT '',
  url           TEXT NOT NULL DEFAULT '',
  platform      TEXT NOT NULL DEFAULT '',            -- youtube, instagram, tiktok, facebook, x, web
  tags_json     TEXT NOT NULL DEFAULT '[]',
  status        TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'done', 'dropped')),
  cover_id      TEXT,                                -- an idea_images.id
  assignee_id   TEXT,                                -- a users.id (or an api_tokens.id for a token with no owner)
  claimed_at    TEXT,
  result        TEXT NOT NULL DEFAULT '',            -- what it became: a style, project, video or link
  drop_reason   TEXT NOT NULL DEFAULT '',
  created_by    TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  closed_at     TEXT,
  archived_at   TEXT
);
CREATE INDEX idx_ideas_status ON ideas (status, archived_at);

-- Pictures of an idea: screenshots or a thumbnail. Files live in R2 under images/<sha256>.<ext>.
CREATE TABLE idea_images (
  id            TEXT PRIMARY KEY,
  idea_id       TEXT NOT NULL REFERENCES ideas (id),
  file_key      TEXT NOT NULL,
  content_type  TEXT NOT NULL,
  size          INTEGER NOT NULL DEFAULT 0,
  width         INTEGER,
  height        INTEGER,
  caption       TEXT NOT NULL DEFAULT '',
  position      INTEGER NOT NULL DEFAULT 0,
  created_by    TEXT,
  created_at    TEXT NOT NULL
);
CREATE INDEX idx_idea_images_idea ON idea_images (idea_id, position);

-- The thread under an idea: what was tried, what was learned, hand-overs. Status changes are noted here too.
CREATE TABLE idea_notes (
  id            TEXT PRIMARY KEY,
  idea_id       TEXT NOT NULL REFERENCES ideas (id),
  body          TEXT NOT NULL,
  kind          TEXT NOT NULL DEFAULT 'note' CHECK (kind IN ('note', 'event')),
  author_kind   TEXT NOT NULL,
  author_id     TEXT,
  author_name   TEXT NOT NULL,
  created_at    TEXT NOT NULL
);
CREATE INDEX idx_idea_notes_idea ON idea_notes (idea_id, created_at);
