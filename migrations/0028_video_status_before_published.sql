-- The status a video had when it became published (draft, review or approved), so that when its
-- last post is removed it goes back to that status instead of to approved: a video nobody
-- approved must not become approved and sendable because a post recorded by hand was taken back.
-- Set by every change to published, cleared when the video leaves published or a person sets
-- its status. NULL on videos published before this column: they go back to approved, as before.
-- Additive only: one nullable column. Never sent out in an API response or an MCP reply.
ALTER TABLE videos ADD COLUMN published_from TEXT;
