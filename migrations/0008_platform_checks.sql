-- The Compatibility & Monetization Gate: when a video enters review, the
-- worker runs it against each platform's rules and stores the verdict here.
-- One row per video per platform, replaced on every re-run. Acknowledgement
-- records that a person saw a WARN and chose to publish anyway.
ALTER TABLE videos ADD COLUMN fps INTEGER;
CREATE TABLE video_checks (
  video_id        TEXT NOT NULL REFERENCES videos(id),
  platform        TEXT NOT NULL CHECK (platform IN ('youtube', 'tiktok', 'instagram', 'facebook')),
  verdict         TEXT NOT NULL CHECK (verdict IN ('pass', 'warn', 'fail')),
  findings_json   TEXT NOT NULL DEFAULT '[]',
  acknowledged_by TEXT,
  acknowledged_at TEXT,
  checked_at      TEXT NOT NULL,
  PRIMARY KEY (video_id, platform)
);
