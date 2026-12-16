-- What the person chose for one post beyond when: for TikTok, who can see it, whether comments,
-- Duet and Stitch are allowed and whether it is commercial content (shared/domain/tiktok-post.ts).
-- JSON; '{}' for every other post and for posts made before this. Additive only: one new column.
ALTER TABLE publications ADD COLUMN options_json TEXT NOT NULL DEFAULT '{}';
