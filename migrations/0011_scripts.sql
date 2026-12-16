-- Scripts are written and reviewed before anything is recorded. A Claude session
-- writes them, a person reads, comments, approves or rejects them in the
-- dashboard, and only approved scripts go on to a voiceover and a video.

CREATE TABLE scripts (
  id            TEXT PRIMARY KEY,
  project_id    TEXT NOT NULL REFERENCES projects(id),
  title         TEXT NOT NULL,
  body          TEXT NOT NULL DEFAULT '',            -- the spoken script, clean, no audio tags
  notes         TEXT NOT NULL DEFAULT '',            -- from the writer: angle, sources, what to check
  -- review: waiting for a person · changes: a person asked for changes · approved: ready to produce
  -- produced: a video was made from it · rejected: dropped
  status        TEXT NOT NULL DEFAULT 'review' CHECK (status IN ('review', 'changes', 'approved', 'produced', 'rejected')),
  version       INTEGER NOT NULL DEFAULT 1,
  request_id    TEXT,                                -- the request it was written for, if any
  voiceover_id  TEXT,
  video_id      TEXT,
  decided_by    TEXT NOT NULL DEFAULT '',            -- who approved or rejected it, by name
  decided_at    TEXT,
  created_by    TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  archived_at   TEXT
);
CREATE INDEX idx_scripts_project ON scripts (project_id, archived_at, status, created_at);

-- Every saved text of a script, so a person can see what a revision changed.
CREATE TABLE script_versions (
  id          TEXT PRIMARY KEY,
  script_id   TEXT NOT NULL REFERENCES scripts(id),
  version     INTEGER NOT NULL,
  title       TEXT NOT NULL,
  body        TEXT NOT NULL,
  note        TEXT NOT NULL DEFAULT '',
  actor_kind  TEXT NOT NULL,
  actor_name  TEXT NOT NULL,
  created_at  TEXT NOT NULL
);
CREATE UNIQUE INDEX idx_script_versions ON script_versions (script_id, version);

-- Feedback. A comment is on one script, or (script_id NULL, scope 'project') on how
-- this project's scripts are written in general. Claude answers and resolves it.
CREATE TABLE script_comments (
  id           TEXT PRIMARY KEY,
  project_id   TEXT NOT NULL REFERENCES projects(id),
  script_id    TEXT,
  scope        TEXT NOT NULL DEFAULT 'script' CHECK (scope IN ('script', 'project')),
  quote        TEXT NOT NULL DEFAULT '',             -- the words of the script it points at, if any
  body         TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  reply        TEXT NOT NULL DEFAULT '',             -- what was done about it
  applied_to_project INTEGER NOT NULL DEFAULT 0,     -- the lesson was written into the project's rules
  author_kind  TEXT NOT NULL,
  author_name  TEXT NOT NULL,
  resolved_by  TEXT NOT NULL DEFAULT '',
  created_at   TEXT NOT NULL,
  resolved_at  TEXT
);
CREATE INDEX idx_script_comments_project ON script_comments (project_id, status, created_at);
CREATE INDEX idx_script_comments_script ON script_comments (script_id, created_at);

-- Work a person queues for Claude from the dashboard: "write ten scripts",
-- or "write five and make the videos without asking me".
CREATE TABLE script_requests (
  id           TEXT PRIMARY KEY,
  project_id   TEXT NOT NULL REFERENCES projects(id),
  kind         TEXT NOT NULL CHECK (kind IN ('write', 'full')),
  count        INTEGER NOT NULL DEFAULT 1,
  brief        TEXT NOT NULL DEFAULT '',
  status       TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done', 'cancelled')),
  result       TEXT NOT NULL DEFAULT '',
  created_by_name TEXT NOT NULL,
  created_at   TEXT NOT NULL,
  closed_at    TEXT
);
CREATE INDEX idx_script_requests_project ON script_requests (project_id, status, created_at);

ALTER TABLE voiceovers ADD COLUMN script_id TEXT;
ALTER TABLE videos ADD COLUMN script_id TEXT;
