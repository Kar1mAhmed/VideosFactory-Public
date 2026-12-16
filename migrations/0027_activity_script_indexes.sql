-- Two reads that scanned a whole table. Additive only: no table or column changes.
--
-- The activity feed of one project (activity.repo.ts):
--   SELECT ... FROM activity WHERE project_id = ? ORDER BY created_at DESC LIMIT ?
-- activity_recent (created_at DESC) serves the feed of everything; this one serves a project's.
CREATE INDEX IF NOT EXISTS idx_activity_project ON activity (project_id, created_at DESC);

-- How many scripts each request has (scripts.repo.ts, the `written` count of every request):
--   (SELECT COUNT(*) FROM scripts s WHERE s.request_id = r.id AND s.archived_at IS NULL)
-- The query repeats the index's condition, so SQLite can use this partial index.
CREATE INDEX IF NOT EXISTS idx_scripts_request ON scripts (request_id) WHERE archived_at IS NULL;
