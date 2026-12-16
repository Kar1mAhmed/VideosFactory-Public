// SQL of key credits: the checks of each key's credit (key_credit_checks) and the problem
// reported on a key (the flag columns of api_keys, which keys.repo.ts reads with the key).
import { all, run } from "../../platform/db";
import type { CreditCheck } from "./credits.rules";

export interface CreditCheckRow extends CreditCheck {
  key_id: string;
}

export function insertCreditCheck(
  db: D1Database,
  c: {
    id: string;
    keyId: string;
    at: string;
    source: "schedule" | "person" | "session";
    ok: boolean;
    plan: string;
    status: string;
    used: number | null;
    quota: number | null;
    resetsAt: string | null;
    renewsAt: string | null;
    error: string;
  },
) {
  return run(
    db,
    "INSERT INTO key_credit_checks (id, key_id, checked_at, source, ok, plan, status, used, quota, resets_at, renews_at, error) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    c.id,
    c.keyId,
    c.at,
    c.source,
    c.ok ? 1 : 0,
    c.plan,
    c.status,
    c.used,
    c.quota,
    c.resetsAt,
    c.renewsAt,
    c.error,
  );
}

/** The newest check of every key that has one. */
export const latestCreditChecks = (db: D1Database) =>
  all<CreditCheckRow>(
    db,
    `SELECT c.key_id, c.checked_at, c.ok, c.plan, c.status, c.used, c.quota, c.resets_at, c.renews_at, c.error
       FROM key_credit_checks c
       JOIN (SELECT key_id, MAX(checked_at) AS at FROM key_credit_checks GROUP BY key_id) m ON m.key_id = c.key_id AND m.at = c.checked_at`,
  );

export const setKeyFlag = (db: D1Database, f: { id: string; flag: string; note: string; byName: string; left: number | null; at: string }) =>
  run(
    db,
    "UPDATE api_keys SET flag = ?, flag_note = ?, flag_by_name = ?, flag_left = ?, flagged_at = ? WHERE id = ?",
    f.flag,
    f.note,
    f.byName,
    f.left,
    f.at,
    f.id,
  );

export const clearKeyFlag = (db: D1Database, id: string) =>
  run(db, "UPDATE api_keys SET flag = '', flag_note = '', flag_by_name = '', flag_left = NULL, flagged_at = NULL WHERE id = ?", id);

/** Drops checks older than `before`, keeping each key's newest one. */
export const pruneCreditChecks = (db: D1Database, before: string) =>
  run(
    db,
    "DELETE FROM key_credit_checks WHERE checked_at < ? AND id NOT IN (SELECT id FROM key_credit_checks c WHERE checked_at = (SELECT MAX(checked_at) FROM key_credit_checks WHERE key_id = c.key_id))",
    before,
  );
