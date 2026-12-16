-- Posts a person made by hand, outside the factory's publisher (for example a TikTok
-- uploaded from the phone). Recording one tells every screen the video is on that
-- platform, and marks the video published. Publications stay the record of posts the
-- factory made itself.
CREATE TABLE manual_posts (
  id          TEXT PRIMARY KEY,
  video_id    TEXT NOT NULL REFERENCES videos(id),
  platform    TEXT NOT NULL CHECK (platform IN ('youtube','tiktok','instagram','facebook')),
  url         TEXT NOT NULL DEFAULT '',
  created_by  TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL
);
CREATE INDEX idx_manual_posts_video ON manual_posts (video_id);
