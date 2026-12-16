-- The history of a script beyond its text (its text is kept in script_versions): every status
-- change, edit made at a person's request, delete and restore, with who did it and why. A Claude
-- session changes a script's status, edits an approved script or deletes one only when a person
-- asks it to; `reason` keeps what the person asked for. Additive only: one new table and its index.
CREATE TABLE script_events (
  id           TEXT PRIMARY KEY,
  script_id    TEXT NOT NULL,
  project_id   TEXT NOT NULL,
  action       TEXT NOT NULL CHECK (action IN ('status', 'edited', 'deleted', 'restored')),
  from_status  TEXT NOT NULL DEFAULT '',
  to_status    TEXT NOT NULL DEFAULT '',
  reason       TEXT NOT NULL DEFAULT '',
  actor_kind   TEXT NOT NULL,
  actor_name   TEXT NOT NULL,
  created_at   TEXT NOT NULL
);

-- One script's history, oldest first (get_script).
CREATE INDEX idx_script_events_script ON script_events (script_id, created_at);
