-- The audio library: sound effects and music every project may use.
-- The file itself lives in R2 under audio/<sha256>.<ext>. A row without a file
-- is one Claude has announced and not uploaded yet.
CREATE TABLE sounds (
  id            TEXT PRIMARY KEY,
  slug          TEXT NOT NULL UNIQUE,
  kind          TEXT NOT NULL CHECK (kind IN ('sfx', 'music')),
  name          TEXT NOT NULL,
  description   TEXT NOT NULL DEFAULT '',
  category      TEXT NOT NULL DEFAULT '',
  tags_json     TEXT NOT NULL DEFAULT '[]',
  file_key      TEXT,
  content_type  TEXT,
  size          INTEGER NOT NULL DEFAULT 0,
  duration_ms   INTEGER,
  loudness_lufs REAL,
  is_loop       INTEGER NOT NULL DEFAULT 0,
  source        TEXT NOT NULL DEFAULT '',
  source_url    TEXT NOT NULL DEFAULT '',
  license       TEXT NOT NULL DEFAULT '',
  credit        TEXT NOT NULL DEFAULT '',
  notes         TEXT NOT NULL DEFAULT '',
  use_count     INTEGER NOT NULL DEFAULT 0,
  last_used_at  TEXT,
  created_by    TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  archived_at   TEXT
);
CREATE INDEX idx_sounds_kind ON sounds (kind, archived_at);
