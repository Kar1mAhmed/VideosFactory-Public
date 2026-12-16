-- Credit tracking for API keys (ElevenLabs). The server asks ElevenLabs how much of each key's
-- account is used, how big the quota is and when it resets: every 6 hours, when a person presses
-- Refresh, and when a Claude session reads a key. Each answer is one row here (the latest is the
-- current state; older rows are the usage history, kept 90 days).
CREATE TABLE key_credit_checks (
  id          TEXT PRIMARY KEY,
  key_id      TEXT NOT NULL,
  checked_at  TEXT NOT NULL,
  source      TEXT NOT NULL,                 -- schedule, person, session
  ok          INTEGER NOT NULL,              -- 1 when the service answered
  plan        TEXT NOT NULL DEFAULT '',      -- free, starter, creator, ...
  status      TEXT NOT NULL DEFAULT '',      -- active, free, past_due, ...
  used        INTEGER,                       -- credits used this period
  quota       INTEGER,                       -- credits in the period
  resets_at   TEXT,                          -- when the used count goes back to 0
  renews_at   TEXT,                          -- next payment, paid plans only
  error       TEXT NOT NULL DEFAULT ''
);
CREATE INDEX idx_key_credit_checks_key ON key_credit_checks (key_id, checked_at);

-- A problem a Claude session (or a person) reported with a key: out of credits, blocked by the
-- service, refused. It stays until a person clears it, or until a check shows the credits came back.
ALTER TABLE api_keys ADD COLUMN flag TEXT NOT NULL DEFAULT '';
ALTER TABLE api_keys ADD COLUMN flag_note TEXT NOT NULL DEFAULT '';
ALTER TABLE api_keys ADD COLUMN flag_by_name TEXT NOT NULL DEFAULT '';
ALTER TABLE api_keys ADD COLUMN flag_left INTEGER;
ALTER TABLE api_keys ADD COLUMN flagged_at TEXT;
