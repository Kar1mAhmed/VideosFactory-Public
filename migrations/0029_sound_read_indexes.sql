-- The sound library reads that scanned the whole sounds table (11k+ rows) on every call and used up
-- most of D1's daily read allowance. Additive only: no table or column changes. Each query repeats
-- the index's WHERE and expression exactly, which is what lets SQLite use a partial or expression index.

-- A page of the library in the default "group" order (search.repo.ts, PAGE_ORDERS.group):
--   ... WHERE s.archived_at IS NULL AND s.kind = ? ORDER BY s.kind, s.category = '', s.category, s.name LIMIT ? OFFSET ?
-- With this index SQLite walks the rows already in order and stops after the page, instead of sorting all of them.
CREATE INDEX IF NOT EXISTS idx_sounds_browse ON sounds (kind, category = '', category, name) WHERE archived_at IS NULL;

-- Every index adds one row written per sound inserted (D1 bills writes too, and the bulk import
-- writes thousands of sounds), so only the reads that are called often get one.

-- Finding a library file by its content hash (source packages, sounds.repo.ts listSoundFilesByHash):
--   WHERE archived_at IS NULL AND substr(file_key, 7, 64) IN (...)
CREATE INDEX IF NOT EXISTS idx_sounds_file_hash ON sounds (substr(file_key, 7, 64)) WHERE archived_at IS NULL;

-- Finding a library file by its size (listSoundFilesBySize):
--   WHERE archived_at IS NULL AND file_key IS NOT NULL AND size IN (...)
CREATE INDEX IF NOT EXISTS idx_sounds_file_size ON sounds (size) WHERE archived_at IS NULL AND file_key IS NOT NULL;
