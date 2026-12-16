-- Tasks: a simple to-do list for the team. A title, an optional description, a priority
-- (high, medium, low), a status (todo, doing, done) and the person it is assigned to (or nobody).
-- assignee_id and created_by are users ids. Additive only: one new table and its index.
CREATE TABLE tasks (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  priority    TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('high', 'medium', 'low')),
  status      TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'doing', 'done')),
  assignee_id TEXT,
  created_by  TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  done_at     TEXT
);

-- The open list and the done list, each read by status.
CREATE INDEX idx_tasks_status ON tasks (status, created_at);
