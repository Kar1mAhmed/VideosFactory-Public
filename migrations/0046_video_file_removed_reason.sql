-- Why a video's file is gone from R2 (file_removed_at, migration 0013, says when).
--   'manual'        a person removed the MP4 to save space (Remove file).
--   'auto-cleanup'  the storage cleanup cron removed it after the video was posted everywhere
--                   (src/worker/features/publishing/storage-cleanup.service.ts).
--   NULL            removed before this column existed (treated as manual), or the file is there.
-- Cleared together with file_removed_at when a new file is uploaded. Additive only.
ALTER TABLE videos ADD COLUMN file_removed_reason TEXT;
