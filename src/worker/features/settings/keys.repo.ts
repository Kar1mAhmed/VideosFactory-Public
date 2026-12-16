// SQL of API keys (the api_keys table). A removed key keeps its row with archived_at set.
import type { KeyProvider } from "../../../../shared/contracts/settings";
import { all, batch, first, run } from "../../platform/db";

export interface KeyRow {
  id: string;
  provider: KeyProvider;
  name: string;
  value: string;
  is_default: number;
  notes: string;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  /** A reported problem (credits.rules.ts KeyFlagState); "" when none. */
  flag: string;
  flag_note: string;
  flag_by_name: string;
  flag_left: number | null;
  flagged_at: string | null;
}

/** Live keys, by service, the default first, then oldest first. */
export const listKeyRows = (db: D1Database) =>
  all<KeyRow>(db, "SELECT * FROM api_keys WHERE archived_at IS NULL ORDER BY provider, is_default DESC, created_at ASC");

/** Live keys of one service, the default first, then oldest first. */
export const listKeyRowsOf = (db: D1Database, provider: KeyProvider) =>
  all<KeyRow>(db, "SELECT * FROM api_keys WHERE archived_at IS NULL AND provider = ? ORDER BY provider, is_default DESC, created_at ASC", provider);

export const findKeyRow = (db: D1Database, id: string) => first<KeyRow>(db, "SELECT * FROM api_keys WHERE archived_at IS NULL AND id = ?", id);

const clearDefault = (db: D1Database, provider: KeyProvider) => db.prepare("UPDATE api_keys SET is_default = 0 WHERE provider = ?").bind(provider);

/** Adds a key; when it becomes the default, the service's other keys stop being default in the same transaction. */
export function insertKey(
  db: D1Database,
  k: { id: string; provider: KeyProvider; name: string; value: string; isDefault: boolean; notes: string; createdByName: string; at: string },
) {
  const statements = k.isDefault ? [clearDefault(db, k.provider)] : [];
  statements.push(
    db
      .prepare(
        "INSERT INTO api_keys (id, provider, name, value, is_default, notes, created_by_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(k.id, k.provider, k.name, k.value, k.isDefault ? 1 : 0, k.notes, k.createdByName, k.at, k.at),
  );
  return batch(db, statements);
}

/** Saves a key; `clearOthers` makes it the only default of its service, in the same transaction. */
export function updateKeyRow(
  db: D1Database,
  k: { id: string; provider: KeyProvider; name: string; value: string; notes: string; isDefault: number; clearOthers: boolean; at: string },
) {
  const statements = k.clearOthers ? [clearDefault(db, k.provider)] : [];
  statements.push(
    db
      .prepare("UPDATE api_keys SET name = ?, value = ?, notes = ?, is_default = ?, updated_at = ? WHERE id = ?")
      .bind(k.name, k.value, k.notes, k.isDefault, k.at, k.id),
  );
  return batch(db, statements);
}

export const archiveKeyRow = (db: D1Database, id: string, at: string) => run(db, "UPDATE api_keys SET archived_at = ?, is_default = 0 WHERE id = ?", at, id);

export const makeDefaultKey = (db: D1Database, id: string) => run(db, "UPDATE api_keys SET is_default = 1 WHERE id = ?", id);
