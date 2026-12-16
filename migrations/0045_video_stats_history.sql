-- Stage 4, for Claude (MCP analytics): more figures per video, channel figures and comments,
-- all collected by the stats cron so a query never calls a platform. Additive only.
-- Which platform gives which figure, and with which permission: docs/platforms/analytics-data.md.

-- More per-video figures on the daily snapshot (publication_stats, migration 0015). NULL when
-- the platform does not give the figure or it was not read that day; never 0 for "unknown".
ALTER TABLE publication_stats ADD COLUMN saves INTEGER;   -- Instagram "saved"
ALTER TABLE publication_stats ADD COLUMN reach INTEGER;   -- Instagram accounts reached
-- Audience retention: JSON [[share of the video 0-1, share of viewers still watching], ...],
-- 10 points. Read about once a week per video, so most days keep NULL here.
ALTER TABLE publication_stats ADD COLUMN retention TEXT;

-- One row per connected account per day (UTC): the channel's lifetime figures at that day's
-- last reading. Growth is the difference between two days.
CREATE TABLE channel_stats (
  account_id  TEXT NOT NULL REFERENCES social_accounts(id),
  day         TEXT NOT NULL,        -- YYYY-MM-DD, UTC
  followers   INTEGER,              -- subscribers on YouTube
  views       INTEGER,              -- lifetime channel views
  videos      INTEGER,              -- public videos or media on the account
  fetched_at  TEXT NOT NULL,
  PRIMARY KEY (account_id, day)
);

-- Public comments on posted videos, as the platform returned them. Read-only: the dashboard
-- never replies to or deletes a comment. The text is written by the public.
CREATE TABLE publication_comments (
  publication_id  TEXT NOT NULL REFERENCES publications(id),
  comment_id      TEXT NOT NULL,     -- the platform's id
  author          TEXT NOT NULL DEFAULT '',
  body            TEXT NOT NULL DEFAULT '',
  likes           INTEGER,
  replies         INTEGER,
  published_at    TEXT,
  updated_at      TEXT,
  fetched_at      TEXT NOT NULL,
  PRIMARY KEY (publication_id, comment_id)
);

-- When each publication's comments were last read, and the platform's comment count then:
-- comments are read again only when the count changed (rate limits). error holds why the last
-- read failed ('' when it worked), e.g. the platform refusing the connection's permissions.
CREATE TABLE publication_comment_reads (
  publication_id  TEXT PRIMARY KEY REFERENCES publications(id),
  comment_count   INTEGER,
  read_at         TEXT NOT NULL,
  error           TEXT NOT NULL DEFAULT ''
);
