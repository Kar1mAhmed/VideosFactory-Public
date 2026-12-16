-- Components: reusable code pieces (a character rig, a set, a stamp, a counter)
-- kept as versioned packages in R2, so any session can fetch one. Files are
-- stored like source-package files: once, under their content hash
-- (sources/blobs/<sha256>, listed in source_blobs); a version is a list of
-- path -> hash. Media is a pointer to the sound or image library.
-- A component belongs to exactly one project: every channel has its own
-- characters and look, so nothing is shared or copied between projects.
CREATE TABLE components (
  id              TEXT PRIMARY KEY,
  slug            TEXT NOT NULL UNIQUE,        -- also its folder: remotion/src/components/<slug>/
  name            TEXT NOT NULL,
  kind            TEXT NOT NULL DEFAULT 'prop',
  project_id      TEXT NOT NULL REFERENCES projects(id),
  summary         TEXT NOT NULL DEFAULT '',
  use_when        TEXT NOT NULL DEFAULT '',
  avoid_when      TEXT NOT NULL DEFAULT '',
  -- Set by a person: every video of the project must use this piece, not rebuild it.
  always_use      INTEGER NOT NULL DEFAULT 0,
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'retired')),
  current_version INTEGER NOT NULL DEFAULT 0,
  preview_key     TEXT,
  preview_type    TEXT,
  forked_from     TEXT,
  forked_version  INTEGER,
  origin_source   TEXT,                        -- the video source it was lifted from
  created_by      TEXT,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  archived_at     TEXT
);
CREATE INDEX idx_components_project ON components (project_id, archived_at, status);

CREATE TABLE component_versions (
  component_id TEXT NOT NULL REFERENCES components(id),
  version      INTEGER NOT NULL,
  note         TEXT NOT NULL DEFAULT '',
  docs_md      TEXT NOT NULL DEFAULT '',
  meta_json    TEXT NOT NULL DEFAULT '{}',
  files_json   TEXT NOT NULL DEFAULT '[]',
  file_count   INTEGER NOT NULL DEFAULT 0,
  size         INTEGER NOT NULL DEFAULT 0,
  created_by   TEXT,
  created_at   TEXT NOT NULL,
  PRIMARY KEY (component_id, version)
);

-- Which video source used which component version. Written when a source is saved.
CREATE TABLE component_uses (
  component_id   TEXT NOT NULL,
  version        INTEGER NOT NULL,
  source_id      TEXT NOT NULL,
  source_version INTEGER NOT NULL,
  modified       INTEGER NOT NULL DEFAULT 0,   -- the video changed its copy
  created_at     TEXT NOT NULL,
  PRIMARY KEY (component_id, source_id, source_version)
);
CREATE INDEX idx_component_uses_source ON component_uses (source_id);
