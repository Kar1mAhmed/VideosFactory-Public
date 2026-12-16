-- Every change to a project keeps the state it replaced, so a person can undo
-- an edit made by anyone, a Claude session included.
CREATE TABLE project_history (
  id            TEXT PRIMARY KEY,
  project_id    TEXT NOT NULL REFERENCES projects(id),
  snapshot_json TEXT NOT NULL,            -- the project as it was before the change
  changed       TEXT NOT NULL DEFAULT '', -- comma-separated list of what the change touched
  note          TEXT NOT NULL DEFAULT '',
  actor_kind    TEXT NOT NULL,            -- user | claude | system
  actor_name    TEXT NOT NULL,
  created_at    TEXT NOT NULL
);
CREATE INDEX project_history_recent ON project_history(project_id, created_at DESC);
