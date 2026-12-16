-- The image library stops storing files. Each image keeps where to get it again:
--   file_url      the direct link to the file (source_url stays the page that states the licence)
--   search_terms  the words that found it, to find the same picture or a similar one when the link dies
-- Files already in R2 (file_key) stay where they are as a fallback; no new file is stored.
ALTER TABLE images ADD COLUMN file_url TEXT NOT NULL DEFAULT '';
ALTER TABLE images ADD COLUMN search_terms TEXT NOT NULL DEFAULT '';

-- Wikimedia Commons file pages give their file at Special:FilePath; ?width scales it down on Commons' side.
UPDATE images
SET file_url = 'https://commons.wikimedia.org/wiki/Special:FilePath/' || substr(source_url, length('https://commons.wikimedia.org/wiki/File:') + 1) || '?width=2560'
WHERE source_url LIKE 'https://commons.wikimedia.org/wiki/File:%';

-- Search terms from what each image already says about itself: its subject, its name and its tags.
UPDATE images
SET search_terms = trim(
  subject || CASE WHEN subject <> '' THEN '; ' ELSE '' END || name ||
  CASE WHEN tags_json NOT IN ('', '[]') THEN '; ' || replace(replace(replace(replace(tags_json, '[', ''), ']', ''), '"', ''), ',', ', ') ELSE '' END
);
