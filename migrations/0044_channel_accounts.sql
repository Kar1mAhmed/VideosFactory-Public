-- Channel accounts: which email, username, password and phone number each channel is signed up
-- with, so the team keeps them in one place. An account may belong to a project and may be linked
-- to a connected social account (social_accounts); both are optional, and the account stays when
-- either is archived. platform is free of the publishing platforms on purpose (an X or Google
-- account is kept here too). password_enc holds the password sealed with the Worker secret
-- TOKEN_KEY (src/worker/platform/token-cipher.ts, sealSecret), never the plain text; it is read
-- only by the admin-only reveal endpoint. Removing an account sets archived_at.
-- channel_account_audit records who revealed, set, changed or removed a password, and when.
-- Additive only: two new tables and their indexes.
CREATE TABLE channel_accounts (
  id                  TEXT PRIMARY KEY,
  platform            TEXT NOT NULL DEFAULT 'other' CHECK (platform IN ('youtube', 'tiktok', 'instagram', 'facebook', 'x', 'google', 'other')),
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

-- A project's Accounts tab.
CREATE INDEX idx_channel_accounts_project ON channel_accounts (project_id);

CREATE TABLE channel_account_audit (
  id         TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  user_id    TEXT NOT NULL,
  action     TEXT NOT NULL CHECK (action IN ('revealed', 'set', 'changed', 'removed')),
  at         TEXT NOT NULL
);

-- The newest entries first, of one account or all.
CREATE INDEX idx_channel_account_audit_at ON channel_account_audit (at);
CREATE INDEX idx_channel_account_audit_account ON channel_account_audit (account_id, at);
