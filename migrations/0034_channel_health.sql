-- Channel health (docs/platforms/FRAMEWORK.md, part 5): what a person knows about each connected
-- channel that no platform API gives us, and the last status the dashboard computed for it.
-- The numbers (pace, originality, WARN share) are computed from publications, videos and
-- video_checks each time; only the hand-entered facts and the last status are stored.
-- Additive only: two new tables.

-- One row per channel, created the first time a person sets something or a status is computed.
CREATE TABLE channel_health (
  account_id              TEXT PRIMARY KEY REFERENCES social_accounts(id),
  -- unknown, not_eligible, eligible, applied, monetized, suspended (shared/contracts/publishing.ts).
  -- Set by hand: no platform API says whether a channel is in YPP or invited to Facebook monetization.
  monetization            TEXT NOT NULL DEFAULT 'unknown'
                          CHECK (monetization IN ('unknown','not_eligible','eligible','applied','monetized','suspended')),
  monetization_note       TEXT NOT NULL DEFAULT '',
  monetization_set_by     TEXT NOT NULL DEFAULT '',
  monetization_set_at     TEXT,
  -- Uploads a day this channel may take; NULL uses the platform's default (YouTube 2).
  daily_limit             INTEGER,
  -- The status last computed (green, amber, red), why, and since when. Written only when the
  -- status changes, so a change is logged once and a plain read writes nothing.
  last_status             TEXT NOT NULL DEFAULT 'green' CHECK (last_status IN ('green','amber','red')),
  status_reason           TEXT NOT NULL DEFAULT '',
  status_since            TEXT,             -- when last_status last changed
  updated_at              TEXT NOT NULL
);

-- Strikes and policy warnings, entered by hand from the platform's own notices.
CREATE TABLE channel_incidents (
  id            TEXT PRIMARY KEY,
  account_id    TEXT NOT NULL REFERENCES social_accounts(id),
  kind          TEXT NOT NULL CHECK (kind IN ('strike','warning')),
  happened_on   TEXT NOT NULL,          -- YYYY-MM-DD, the date on the platform's notice
  note          TEXT NOT NULL DEFAULT '',
  created_by    TEXT NOT NULL DEFAULT '',
  created_at    TEXT NOT NULL,
  resolved_at   TEXT,                   -- set when it expired, was appealed or was removed
  resolved_by   TEXT
);
CREATE INDEX idx_channel_incidents_account ON channel_incidents (account_id, resolved_at);
