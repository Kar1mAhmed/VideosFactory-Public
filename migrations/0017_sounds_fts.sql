-- Full-text search over the sound library (FTS5), kept in step with `sounds` by triggers.
-- Note: `wrangler d1 export` does not support virtual tables. To export, drop sounds_fts and its
-- triggers, export, then re-run this file.

CREATE VIRTUAL TABLE sounds_fts USING fts5(
  name, aliases_json, use_for, tags_json, category, description, library,
  content = 'sounds', content_rowid = 'rowid',
  tokenize = 'porter unicode61 remove_diacritics 2'
);

CREATE TRIGGER sounds_fts_ai AFTER INSERT ON sounds BEGIN
  INSERT INTO sounds_fts (rowid, name, aliases_json, use_for, tags_json, category, description, library)
  VALUES (new.rowid, new.name, new.aliases_json, new.use_for, new.tags_json, new.category, new.description, new.library);
END;
CREATE TRIGGER sounds_fts_ad AFTER DELETE ON sounds BEGIN
  INSERT INTO sounds_fts (sounds_fts, rowid, name, aliases_json, use_for, tags_json, category, description, library)
  VALUES ('delete', old.rowid, old.name, old.aliases_json, old.use_for, old.tags_json, old.category, old.description, old.library);
END;
CREATE TRIGGER sounds_fts_au AFTER UPDATE OF name, aliases_json, use_for, tags_json, category, description, library ON sounds BEGIN
  INSERT INTO sounds_fts (sounds_fts, rowid, name, aliases_json, use_for, tags_json, category, description, library)
  VALUES ('delete', old.rowid, old.name, old.aliases_json, old.use_for, old.tags_json, old.category, old.description, old.library);
  INSERT INTO sounds_fts (rowid, name, aliases_json, use_for, tags_json, category, description, library)
  VALUES (new.rowid, new.name, new.aliases_json, new.use_for, new.tags_json, new.category, new.description, new.library);
END;

INSERT INTO sounds_fts (sounds_fts) VALUES ('rebuild');
