-- What the factory produces: every voiceover take and every rendered video,
-- registered by the Claude session that made it. Files live in R2 under
-- voiceovers/ and videos/. A row without a file was announced but not uploaded.
CREATE TABLE videos (
  id            TEXT PRIMARY KEY,
  project_id    TEXT NOT NULL REFERENCES projects(id),
  title         TEXT NOT NULL,
  description   TEXT NOT NULL DEFAULT '',
  script        TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'review' CHECK (status IN ('draft', 'review', 'approved', 'published')),
  duration_ms   INTEGER,
  width         INTEGER,
  height        INTEGER,
  file_key      TEXT,
  content_type  TEXT,
  size          INTEGER NOT NULL DEFAULT 0,
  poster_key    TEXT,
  voiceover_id  TEXT,
  style_name    TEXT NOT NULL DEFAULT '',
  style_version INTEGER,
  sounds_json   TEXT NOT NULL DEFAULT '[]',
  notes         TEXT NOT NULL DEFAULT '',
  created_by    TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  archived_at   TEXT
);
CREATE INDEX idx_videos_project ON videos (project_id, archived_at, created_at);

CREATE TABLE voiceovers (
  id            TEXT PRIMARY KEY,
  project_id    TEXT NOT NULL REFERENCES projects(id),
  video_id      TEXT,
  title         TEXT NOT NULL,
  script        TEXT NOT NULL DEFAULT '',
  language      TEXT NOT NULL DEFAULT '',
  voice_id      TEXT NOT NULL DEFAULT '',
  voice_name    TEXT NOT NULL DEFAULT '',
  model         TEXT NOT NULL DEFAULT '',
  settings_json TEXT NOT NULL DEFAULT '{}',
  duration_ms   INTEGER,
  file_key      TEXT,
  content_type  TEXT,
  size          INTEGER NOT NULL DEFAULT 0,
  notes         TEXT NOT NULL DEFAULT '',
  created_by    TEXT,
  created_at    TEXT NOT NULL,
  archived_at   TEXT
);
CREATE INDEX idx_voiceovers_project ON voiceovers (project_id, archived_at, created_at);
