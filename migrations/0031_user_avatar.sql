-- A profile photo for each person: the R2 key of the picture (avatars/<user id>/<sha256>.<ext>),
-- shown beside their name in the sidebar, on the Team page and in "Made" columns. NULL shows the
-- person's initials. Additive only: one nullable column.
ALTER TABLE users ADD COLUMN avatar_key TEXT;
