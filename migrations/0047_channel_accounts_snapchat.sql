-- Channel accounts: allow 'snapchat' as a platform. Snapchat is one of the five platforms every channel
-- set has an account on (the Feasibility Study), and the register could not hold one: the CHECK on
-- channel_accounts.platform listed youtube, tiktok, instagram, facebook, x, google and other only.
-- SQLite cannot change a CHECK in place, so the table is rebuilt: a new table with the wider CHECK,
-- every row copied with every column (ids, sealed passwords, timestamps and archived_at unchanged),
-- the old table dropped, the new one renamed, the index re-created. Nothing else references the table
-- (channel_account_audit holds an account id as plain text, with no foreign key), and no row's
-- platform changes. Additive for the data; the old CHECK values stay valid.
CREATE TABLE channel_accounts_new (
  id                  TEXT PRIMARY KEY,
  platform            TEXT NOT NULL DEFAULT 'other' CHECK (platform IN ('youtube', 'tiktok', 'instagram', 'facebook', 'x', 'snapchat', 'google', 'other')),
  channel             TEXT NOT NULL DEFAULT '',
  email               TEXT NOT NULL DEFAULT '',
  username            TEXT NOT NULL DEFAULT '',
  phone               TEXT NOT NULL DEFAULT '',
  notes               TEXT NOT NULL DEFAULT '',
  password_enc        TEXT,
  password_changed_at TEXT,
  project_id          TEXT,
  social_account_id   TEXT,
  created_by          TEXT NOT NULL,
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL,
  archived_at         TEXT
);

INSERT INTO channel_accounts_new (
  id, platform, channel, email, username, phone, notes, password_enc, password_changed_at,
  project_id, social_account_id, created_by, created_at, updated_at, archived_at
)
SELECT
  id, platform, channel, email, username, phone, notes, password_enc, password_changed_at,
  project_id, social_account_id, created_by, created_at, updated_at, archived_at
FROM channel_accounts;

DROP TABLE channel_accounts;
ALTER TABLE channel_accounts_new RENAME TO channel_accounts;

-- A project's Accounts tab.
CREATE INDEX idx_channel_accounts_project ON channel_accounts (project_id);
