// SQL of assets: one row per image stored in R2 under the hash of its content. The same file
// uploaded twice keeps its first row.
import { run } from "../../platform/db";

export const insertAsset = (
  db: D1Database,
  a: { key: string; contentType: string; size: number; originalName: string; uploadedBy: string | null; at: string },
) =>
  run(
    db,
    "INSERT OR IGNORE INTO assets (key, content_type, size, original_name, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    a.key,
    a.contentType,
    a.size,
    a.originalName,
    a.uploadedBy,
    a.at,
  );
