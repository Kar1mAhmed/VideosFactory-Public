-- Whether a creator may use Claude (their own access tokens and the MCP server). Off until an
-- admin turns it on for that creator on the Team page. The team always has Claude; this flag is
-- read only for creators.
ALTER TABLE users ADD COLUMN claude_access INTEGER NOT NULL DEFAULT 0 CHECK (claude_access IN (0, 1));
