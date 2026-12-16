-- The person a Claude access token works for. Things a Claude session makes with the token show
-- that person's name ("Mos") instead of "Claude (token name)". Set by an admin on the Claude
-- page; NULL keeps the old label. Additive only: one nullable column.
ALTER TABLE api_tokens ADD COLUMN owner_id TEXT;
