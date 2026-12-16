-- Stage 4: how each posted video performs.
-- One row per publication per day (UTC). The stats job runs several times a day and
-- overwrites today's row, so each day keeps its last reading: lifetime totals at that
-- day, from which daily growth is the difference between two days.
CREATE TABLE publication_stats (
  publication_id      TEXT NOT NULL REFERENCES publications(id),
  day                 TEXT NOT NULL,     -- YYYY-MM-DD, UTC
  -- YouTube Data API (live, lifetime totals)
  views               INTEGER,
  likes               INTEGER,
  comments            INTEGER,
  -- YouTube Analytics API (lags 2-3 days, lifetime totals); NULL when not available yet
  shares              INTEGER,
  minutes_watched     REAL,
  avg_view_duration   REAL,               -- seconds
  avg_view_percentage REAL,               -- 0-100+
  subscribers_gained  INTEGER,
  fetched_at          TEXT NOT NULL,
  PRIMARY KEY (publication_id, day)
);
CREATE INDEX idx_publication_stats_day ON publication_stats (day);

-- Per account: when its stats were last read, and why the last read failed (if it did).
ALTER TABLE social_accounts ADD COLUMN stats_synced_at TEXT;
ALTER TABLE social_accounts ADD COLUMN stats_error TEXT NOT NULL DEFAULT '';
