-- Publication privacy: the visibility the platform post gets.
-- 'unlisted' is the safe default for an automated factory; a person flips
-- specific publications to 'public' when the channel is trusted.
ALTER TABLE publications ADD COLUMN privacy TEXT NOT NULL DEFAULT 'unlisted' CHECK (privacy IN ('unlisted', 'public', 'private'));
