-- The sidebar's count of a person's open tasks (GET /api/tasks/mine), read on every page.
-- Additive only: one new index on the tasks table (migration 0039).
CREATE INDEX idx_tasks_assignee ON tasks (assignee_id, status);
