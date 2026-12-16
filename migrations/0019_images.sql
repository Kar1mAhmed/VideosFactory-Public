-- The image library: real photographs of the things videos talk about, the logos
-- of the companies and brands they mention, and the textures styles use to blend
-- them in. Every project may use them. The library keeps the original file, never
-- a styled version: each style treats it at render time.
-- The file lives in R2 under images/<sha256>.<ext>. A row without a file is one
-- Claude has announced and not uploaded yet.
CREATE TABLE images (
  id            TEXT PRIMARY KEY,
  slug          TEXT NOT NULL UNIQUE,
  kind          TEXT NOT NULL CHECK (kind IN ('photo', 'logo', 'texture')),
  name          TEXT NOT NULL,
  subject       TEXT NOT NULL DEFAULT '',   -- the real thing a photo shows or the company a logo belongs to
  description   TEXT NOT NULL DEFAULT '',
  tags_json     TEXT NOT NULL DEFAULT '[]',
  file_key      TEXT,
  content_type  TEXT,
  size          INTEGER NOT NULL DEFAULT 0,
  width         INTEGER,
  height        INTEGER,
  source        TEXT NOT NULL DEFAULT '',   -- e.g. "Wikimedia Commons"
  source_url    TEXT NOT NULL DEFAULT '',
  author        TEXT NOT NULL DEFAULT '',
  license       TEXT NOT NULL DEFAULT '',
  credit        TEXT NOT NULL DEFAULT '',   -- the line to show or write in the description
  rights        TEXT NOT NULL DEFAULT 'unclear' CHECK (rights IN ('free', 'press', 'trademark', 'own', 'unclear')),
  notes         TEXT NOT NULL DEFAULT '',
  use_count     INTEGER NOT NULL DEFAULT 0,
  last_used_at  TEXT,
  created_by    TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  archived_at   TEXT
);
CREATE INDEX idx_images_kind ON images (kind, archived_at);

-- Which library images a video used, by slug (like sounds_json).
ALTER TABLE videos ADD COLUMN images_json TEXT NOT NULL DEFAULT '[]';
