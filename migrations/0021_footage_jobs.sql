-- Footage jobs: generated stills and moving takes for the Dark Dream style, run on the Modal
-- accounts of the pool (the same Modal keys as the voice jobs, app "vf-footage").
-- A job row is created at once; the Modal job uploads each file through a signed link
-- (R2 key footage/<job id>/<file name>), then reports done or the failure.
--   kind        stills | takes
--   status      queued | running | ready | failed
--   input_json  what was asked: the prompts, seeds, picks
--   files_json  [{name, size, contentType}] of the files that arrived
--   expected    how many files the job should make
--   clips       clips this job makes (for the daily limit); 0 for stills
CREATE TABLE footage_jobs (
  id           TEXT PRIMARY KEY,
  project_id   TEXT NOT NULL REFERENCES projects(id),
  kind         TEXT NOT NULL CHECK (kind IN ('stills', 'takes')),
  status       TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'ready', 'failed')),
  title        TEXT NOT NULL DEFAULT '',
  input_json   TEXT NOT NULL DEFAULT '{}',
  files_json   TEXT NOT NULL DEFAULT '[]',
  expected     INTEGER NOT NULL DEFAULT 0,
  clips        INTEGER NOT NULL DEFAULT 0,
  account      TEXT,
  call_id      TEXT,
  error        TEXT NOT NULL DEFAULT '',
  created_by   TEXT,
  created_at   TEXT NOT NULL,
  started_at   TEXT,
  finished_at  TEXT
);
CREATE INDEX idx_footage_jobs_project ON footage_jobs (project_id, created_at);
CREATE INDEX idx_footage_jobs_created ON footage_jobs (created_at);
