-- The sound library at scale: tens of thousands of effects and tracks imported from licensed
-- bulk sources (Sonniss GDC bundles, Kenney, BigSoundBank) plus generated ones.
--
-- New facts per sound:
--   use_for           one line: the moment this sound is for (what a cue planner searches for)
--   aliases_json      other names it is known by, e.g. a meme name ["vine boom"]
--   library           vendor / pack it came from
--   peak_offset_ms    where the loudest point is, from the file start: place it so the peak lands on the event
--   onset_ms          where the sound starts to be audible
--   energy_low_share  share of energy below 200 Hz (phones barely play it; high = weak on a phone speaker)
--   bpm               music only
--   risk              safe | attribution | risky   (risky = brand/trademark sound or unclear rights)
--   risk_note         why
--   content_id        what is known about Content ID registration
--   license_url, license_version, download_date: proof of the licence that applied when it was downloaded
--   credit_required, redistributable, ai_training_ok: licence flags (0/1)
--
-- The FTS5 search index over these fields is in 0017_sounds_fts.sql.

ALTER TABLE sounds ADD COLUMN use_for          TEXT NOT NULL DEFAULT '';
ALTER TABLE sounds ADD COLUMN aliases_json     TEXT NOT NULL DEFAULT '[]';
ALTER TABLE sounds ADD COLUMN library          TEXT NOT NULL DEFAULT '';
ALTER TABLE sounds ADD COLUMN peak_offset_ms   INTEGER;
ALTER TABLE sounds ADD COLUMN onset_ms         INTEGER;
ALTER TABLE sounds ADD COLUMN energy_low_share REAL;
ALTER TABLE sounds ADD COLUMN bpm              REAL;
ALTER TABLE sounds ADD COLUMN risk             TEXT NOT NULL DEFAULT 'safe' CHECK (risk IN ('safe', 'attribution', 'risky'));
ALTER TABLE sounds ADD COLUMN risk_note        TEXT NOT NULL DEFAULT '';
ALTER TABLE sounds ADD COLUMN content_id       TEXT NOT NULL DEFAULT '';
ALTER TABLE sounds ADD COLUMN license_url      TEXT NOT NULL DEFAULT '';
ALTER TABLE sounds ADD COLUMN license_version  TEXT NOT NULL DEFAULT '';
ALTER TABLE sounds ADD COLUMN download_date    TEXT NOT NULL DEFAULT '';
ALTER TABLE sounds ADD COLUMN credit_required  INTEGER NOT NULL DEFAULT 0;
ALTER TABLE sounds ADD COLUMN redistributable  INTEGER NOT NULL DEFAULT 0;
ALTER TABLE sounds ADD COLUMN ai_training_ok   INTEGER NOT NULL DEFAULT 0;

-- Sounds that already need a credit line are marked so a search can leave them out.
UPDATE sounds SET credit_required = 1, risk = 'attribution' WHERE credit <> '';

CREATE INDEX idx_sounds_category ON sounds (kind, category) WHERE archived_at IS NULL;
CREATE INDEX idx_sounds_source ON sounds (source);
