-- Creators: people outside the team who sign in to make their own videos. A creator sees only
-- their own projects (projects.owner_id), the styles they made and what lives in those projects
-- (docs/ARCHITECTURE.md, "Creators"). Additive only.
-- users.kind: 'team' for everyone who exists today, 'creator' for a creator an admin adds.
ALTER TABLE users ADD COLUMN kind TEXT NOT NULL DEFAULT 'team' CHECK (kind IN ('team', 'creator'));
-- styles.owner_id: the creator a library style belongs to; NULL for the team's library.
ALTER TABLE styles ADD COLUMN owner_id TEXT;
CREATE INDEX idx_styles_owner ON styles (owner_id);
