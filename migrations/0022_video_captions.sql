-- Per-platform captions for a video: title, text and hashtags per platform, as JSON
-- (shape in shared/captions.ts). Written by Claude with add_video / update_video and
-- edited in the review screen. '{}' = none written: platforms fall back to the video's
-- title and description.
ALTER TABLE videos ADD COLUMN captions_json TEXT NOT NULL DEFAULT '{}';
