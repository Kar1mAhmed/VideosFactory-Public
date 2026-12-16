-- Source packages: the code and documents a video was built from, kept so the
-- video can be edited, translated, remixed or rendered again after its MP4 is
-- removed. Every file is stored once in R2 under its content hash
-- (sources/blobs/<sha256>); a version is a list of path -> hash.
CREATE TABLE sources (
  id              TEXT PRIMARY KEY,
  project_id      TEXT NOT NULL REFERENCES projects(id),
  title           TEXT NOT NULL,
  summary         TEXT NOT NULL DEFAULT '',
  language        TEXT NOT NULL DEFAULT '',
  current_version INTEGER NOT NULL DEFAULT 0,
  parent_id       TEXT,
  parent_version  INTEGER,
  relation        TEXT NOT NULL DEFAULT '' CHECK (relation IN ('', 'edit', 'translation', 'remix')),
  created_by      TEXT,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  archived_at     TEXT
);
CREATE INDEX idx_sources_project ON sources (project_id, archived_at, updated_at);
CREATE INDEX idx_sources_parent ON sources (parent_id);

CREATE TABLE source_versions (
  source_id   TEXT NOT NULL REFERENCES sources(id),
  version     INTEGER NOT NULL,
  note        TEXT NOT NULL DEFAULT '',
  docs_md     TEXT NOT NULL DEFAULT '',
  meta_json   TEXT NOT NULL DEFAULT '{}',
  files_json  TEXT NOT NULL DEFAULT '[]',
  file_count  INTEGER NOT NULL DEFAULT 0,
  size        INTEGER NOT NULL DEFAULT 0,
  created_by  TEXT,
  created_at  TEXT NOT NULL,
  PRIMARY KEY (source_id, version)
);

-- What is in sources/blobs/, so a save can ask "which files are new?" without listing R2.
CREATE TABLE source_blobs (
  sha256     TEXT PRIMARY KEY,
  size       INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

ALTER TABLE videos ADD COLUMN source_id TEXT;
ALTER TABLE videos ADD COLUMN source_version INTEGER;
-- Set when a person removed the MP4 to save space; the source package remains.
ALTER TABLE videos ADD COLUMN file_removed_at TEXT;
-- A small copy of the video kept for playback after the full file is removed.
ALTER TABLE videos ADD COLUMN preview_key TEXT;
CREATE INDEX idx_videos_source ON videos (source_id);
