-- Voiceovers made by the server on the local voice models (Modal), English and German.
-- A job row is created at once; the Modal job uploads words.json and the MP3 through
-- signed links when it is done, or reports a failure.
--   provider        '' (made by a session and uploaded, as before) | 'modal'
--   job_status      NULL for uploaded takes | queued | running | ready | failed
--   job_id          Modal call id
--   job_account     name of the Modal key (account) the job ran on
--   job_error       why it failed
--   job_started_at  when the job was handed to Modal
--   words_key       R2 key of the word timings: {"words": [[text, start, end], ...]}
ALTER TABLE voiceovers ADD COLUMN provider       TEXT NOT NULL DEFAULT '';
ALTER TABLE voiceovers ADD COLUMN job_status     TEXT;
ALTER TABLE voiceovers ADD COLUMN job_id         TEXT;
ALTER TABLE voiceovers ADD COLUMN job_account    TEXT;
ALTER TABLE voiceovers ADD COLUMN job_error      TEXT NOT NULL DEFAULT '';
ALTER TABLE voiceovers ADD COLUMN job_started_at TEXT;
ALTER TABLE voiceovers ADD COLUMN words_key      TEXT;
CREATE INDEX idx_voiceovers_jobs ON voiceovers (provider, created_at) WHERE provider <> '';
