-- Named API keys for outside services (ElevenLabs first). People add them on the
-- Configuration page; each project picks which key it uses for each service, or
-- falls back to the service's default key. Claude reads them through MCP.
CREATE TABLE api_keys (
  id              TEXT PRIMARY KEY,
  provider        TEXT NOT NULL,                 -- elevenlabs, ...
  name            TEXT NOT NULL,
  value           TEXT NOT NULL,
  is_default      INTEGER NOT NULL DEFAULT 0,
  notes           TEXT NOT NULL DEFAULT '',
  created_by_name TEXT NOT NULL,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  archived_at     TEXT
);
CREATE INDEX idx_api_keys_provider ON api_keys (provider, archived_at, created_at);
