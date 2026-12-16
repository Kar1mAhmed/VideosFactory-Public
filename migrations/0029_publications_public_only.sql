-- Every post is public now; there is no unlisted option any more. Posts still waiting
-- (queued) or that failed and may be retried go out as public. Posts already made keep the
-- privacy they were posted with, since that is what the platform shows. New rows are always
-- written with privacy 'public' by the Worker, so the column's old 'unlisted' default is unused.
-- Additive only: no schema change.
UPDATE publications SET privacy = 'public' WHERE privacy <> 'public' AND status IN ('queued', 'failed');
