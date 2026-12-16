-- Phase 3: publishing pipeline.
-- social_accounts links a project to one platform account.
-- publications tracks every publish attempt for a video on a platform.

CREATE TABLE social_accounts (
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
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL,
  UNIQUE(project_id, platform)
);
CREATE INDEX idx_social_accounts_project ON social_accounts (project_id);

CREATE TABLE publications (
  id               TEXT PRIMARY KEY,
  video_id         TEXT NOT NULL REFERENCES videos(id),
  account_id       TEXT NOT NULL REFERENCES social_accounts(id),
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
  updated_at       TEXT NOT NULL
);
CREATE INDEX idx_publications_video  ON publications (video_id);
CREATE INDEX idx_publications_status ON publications (status, scheduled_for);
