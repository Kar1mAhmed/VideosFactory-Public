-- VideosFactory dashboard: first schema.
-- Text (style tokens, guides, skills, instructions) lives here, versioned and
-- immutable per version. Binary files live in R2 and are referenced by key.

CREATE TABLE users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name          TEXT NOT NULL,
  password_hash TEXT,                       -- NULL until the invite link is used
  role          TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  is_active     INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE TABLE sessions (
  id         TEXT PRIMARY KEY,              -- SHA-256 of the cookie token
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);

-- One-time links that let a person set (or reset) their own password.
CREATE TABLE invites (
  id         TEXT PRIMARY KEY,              -- SHA-256 of the link token
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose    TEXT NOT NULL CHECK (purpose IN ('invite', 'reset')),
  expires_at TEXT NOT NULL,
  used_at    TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE login_attempts (
  email        TEXT PRIMARY KEY COLLATE NOCASE,
  failures     INTEGER NOT NULL,
  window_start TEXT NOT NULL
);

-- Tokens Claude sessions use to reach the MCP endpoint.
CREATE TABLE api_tokens (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  token_hash   TEXT NOT NULL UNIQUE,
  prefix       TEXT NOT NULL,               -- first characters, shown in the list
  created_by   TEXT,
  created_at   TEXT NOT NULL,
  last_used_at TEXT,
  revoked_at   TEXT
);

CREATE TABLE settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_by TEXT,
  updated_at TEXT NOT NULL
);

-- R2 object registry. Keys are content-addressed: assets/<sha256>.<ext>
CREATE TABLE assets (
  key           TEXT PRIMARY KEY,
  content_type  TEXT NOT NULL,
  size          INTEGER NOT NULL,
  original_name TEXT,
  uploaded_by   TEXT,
  created_at    TEXT NOT NULL
);

-- A style is either a library style (shared, anyone can pick it) or a project
-- style (a full private copy a project took from the library and may edit freely).
CREATE TABLE styles (
  id               TEXT PRIMARY KEY,
  slug             TEXT NOT NULL,
  name             TEXT NOT NULL,
  summary          TEXT NOT NULL DEFAULT '',
  scope            TEXT NOT NULL CHECK (scope IN ('library', 'project')),
  project_id       TEXT,
  origin_style_id  TEXT,                    -- the library style it was copied from
  origin_version   INTEGER,
  current_version  INTEGER NOT NULL DEFAULT 1,
  created_by       TEXT,
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL,
  archived_at      TEXT
);
CREATE UNIQUE INDEX styles_library_slug ON styles(slug) WHERE scope = 'library' AND archived_at IS NULL;
CREATE INDEX styles_project ON styles(project_id);

-- Every save is a new immutable version, so any video can be traced to the exact
-- style it was made with, and any version can be restored.
CREATE TABLE style_versions (
  id              TEXT PRIMARY KEY,
  style_id        TEXT NOT NULL REFERENCES styles(id) ON DELETE CASCADE,
  version         INTEGER NOT NULL,
  tokens_json     TEXT NOT NULL,            -- palette, fonts, drawing method, captions, motion…
  docs_json       TEXT NOT NULL,            -- markdown guides
  assets_json     TEXT NOT NULL,            -- example frames and references (R2 keys + captions)
  components_json TEXT NOT NULL,            -- reusable code pieces for this style
  note            TEXT NOT NULL DEFAULT '',
  created_by      TEXT,
  created_by_kind TEXT NOT NULL DEFAULT 'user' CHECK (created_by_kind IN ('user', 'claude', 'system')),
  created_by_name TEXT NOT NULL DEFAULT '',
  created_at      TEXT NOT NULL,
  UNIQUE (style_id, version)
);

CREATE TABLE projects (
  id                  TEXT PRIMARY KEY,
  slug                TEXT NOT NULL UNIQUE,
  name                TEXT NOT NULL,
  description         TEXT NOT NULL DEFAULT '',
  language            TEXT NOT NULL DEFAULT 'en',
  status              TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'paused')),
  color               TEXT NOT NULL DEFAULT 'lilac',
  style_id            TEXT REFERENCES styles(id),
  custom_instructions TEXT NOT NULL DEFAULT '',
  settings_json       TEXT NOT NULL DEFAULT '{}',
  created_by          TEXT,
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL,
  archived_at         TEXT
);

CREATE TABLE skills (
  id              TEXT PRIMARY KEY,
  slug            TEXT NOT NULL UNIQUE,
  name            TEXT NOT NULL,
  description     TEXT NOT NULL DEFAULT '',
  is_enabled      INTEGER NOT NULL DEFAULT 1,
  sort_order      INTEGER NOT NULL DEFAULT 100,
  current_version INTEGER NOT NULL DEFAULT 1,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  archived_at     TEXT
);

CREATE TABLE skill_versions (
  id              TEXT PRIMARY KEY,
  skill_id        TEXT NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
  version         INTEGER NOT NULL,
  body            TEXT NOT NULL,
  note            TEXT NOT NULL DEFAULT '',
  created_by      TEXT,
  created_by_kind TEXT NOT NULL DEFAULT 'user' CHECK (created_by_kind IN ('user', 'claude', 'system')),
  created_by_name TEXT NOT NULL DEFAULT '',
  created_at      TEXT NOT NULL,
  UNIQUE (skill_id, version)
);

CREATE TABLE activity (
  id          TEXT PRIMARY KEY,
  actor_kind  TEXT NOT NULL,                -- user | claude | system
  actor_name  TEXT NOT NULL,
  action      TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id   TEXT,
  project_id  TEXT,
  summary     TEXT NOT NULL,
  created_at  TEXT NOT NULL
);
CREATE INDEX activity_recent ON activity(created_at DESC);
