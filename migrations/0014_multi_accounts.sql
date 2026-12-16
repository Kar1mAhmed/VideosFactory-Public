-- Several accounts per platform.
-- Before: one account per project per platform (UNIQUE(project_id, platform)).
-- Now: any number of accounts; each belongs to one project (the channel it posts for),
-- and the same platform account (e.g. one YouTube channel id) is stored only once.
--
-- SQLite cannot drop a constraint, so social_accounts is rebuilt. publications points at it,
-- and dropping a table that is still referenced fails the foreign-key check at commit, so
-- publications is rebuilt alongside it: both new tables are filled, the old ones dropped
-- child-first, and the new ones renamed (the rename also updates publications' reference).
PRAGMA defer_foreign_keys = true;

CREATE TABLE social_accounts_new (
  id                  TEXT PRIMARY KEY,
  project_id          TEXT NOT NULL REFERENCES projects(id),
  platform            TEXT NOT NULL CHECK (platform IN ('youtube','tiktok','instagram','facebook')),
  display_name        TEXT NOT NULL DEFAULT '',
  platform_account_id TEXT NOT NULL DEFAULT '',
  access_token_enc    TEXT,
  refresh_token_enc   TEXT,
  token_expires_at    TEXT,
  scope               TEXT NOT NULL DEFAULT '',
  status              TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','connected','error','revoked')),
  error_message       TEXT NOT NULL DEFAULT '',
  connected_at        TEXT,
  connected_by        TEXT NOT NULL DEFAULT '', -- who connected it: a team member's name, or "Invite: <label>"
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL
);

INSERT INTO social_accounts_new (id, project_id, platform, display_name, platform_account_id, access_token_enc, refresh_token_enc,
  token_expires_at, scope, status, error_message, connected_at, created_at, updated_at)
SELECT id, project_id, platform, display_name, platform_account_id, access_token_enc, refresh_token_enc,
  token_expires_at, scope, status, error_message, connected_at, created_at, updated_at
FROM social_accounts;

CREATE TABLE publications_new (
  id               TEXT PRIMARY KEY,
  video_id         TEXT NOT NULL REFERENCES videos(id),
  account_id       TEXT NOT NULL REFERENCES social_accounts_new(id),
  platform         TEXT NOT NULL CHECK (platform IN ('youtube','tiktok','instagram','facebook')),
  status           TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','posting','posted','failed','skipped')),
  platform_post_id TEXT,
  platform_url     TEXT,
  scheduled_for    TEXT,
  started_at       TEXT,
  posted_at        TEXT,
  error            TEXT NOT NULL DEFAULT '',
  retry_count      INTEGER NOT NULL DEFAULT 0,
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL,
  privacy          TEXT NOT NULL DEFAULT 'unlisted' CHECK (privacy IN ('unlisted', 'public', 'private'))
);

INSERT INTO publications_new (id, video_id, account_id, platform, status, platform_post_id, platform_url, scheduled_for,
  started_at, posted_at, error, retry_count, created_at, updated_at, privacy)
SELECT id, video_id, account_id, platform, status, platform_post_id, platform_url, scheduled_for,
  started_at, posted_at, error, retry_count, created_at, updated_at, privacy
FROM publications;

DROP TABLE publications;
DROP TABLE social_accounts;
ALTER TABLE social_accounts_new RENAME TO social_accounts;
ALTER TABLE publications_new RENAME TO publications;

CREATE INDEX idx_publications_video  ON publications (video_id);
CREATE INDEX idx_publications_status ON publications (status, scheduled_for);
CREATE INDEX idx_publications_account ON publications (account_id);
CREATE INDEX idx_social_accounts_project ON social_accounts (project_id);
-- One row per real platform account (empty ids are pasted-token accounts not yet identified).
CREATE UNIQUE INDEX idx_social_accounts_platform_account ON social_accounts (platform, platform_account_id) WHERE platform_account_id <> '';

-- Connect links: an admin creates one for a project and sends it to the channel's owner,
-- who signs in with Google on a public page. No dashboard account needed.
CREATE TABLE connect_invites (
  id          TEXT PRIMARY KEY,
  token_hash  TEXT NOT NULL UNIQUE,
  project_id  TEXT NOT NULL REFERENCES projects(id),
  platform    TEXT NOT NULL DEFAULT 'youtube' CHECK (platform IN ('youtube','tiktok','instagram','facebook')),
  label       TEXT NOT NULL DEFAULT '',   -- who it is for, e.g. "Ahmed's channel"
  created_by  TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL,
  expires_at  TEXT NOT NULL,
  revoked_at  TEXT,
  use_count   INTEGER NOT NULL DEFAULT 0,
  last_used_at TEXT
);
CREATE INDEX idx_connect_invites_project ON connect_invites (project_id);
