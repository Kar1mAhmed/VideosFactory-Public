-- When a stats read last found a posted video gone from the platform (deleted or made private
-- by the channel). Null while the platform still returns it. The Analytics page tags these
-- videos instead of showing a warning on every read; a video that comes back is cleared.
-- Additive only.
ALTER TABLE publications ADD COLUMN missing_since TEXT;
