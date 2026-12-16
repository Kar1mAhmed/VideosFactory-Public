// SQL of the rules registry: the platform_rules table (migration 0033). One active row per rule id
// at most; proposals sit beside it until a person approves or rejects them.
import { all, batch, first } from "../../platform/db";

export interface RuleRow {
  uid: string;
  id: string;
  platform: string;
  kind: string;
  level: string;
  title: string;
  params_json: string;
  message: string;
  source_url: string;
  source_quote: string;
  reason: string;
  retire: number;
  verified_at: string | null;
  status: string;
  created_by: string;
  created_at: string;
  updated_by: string;
  updated_at: string;
}

/** Every row, rules grouped by platform and id, newest first within a rule. */
export const listRuleRows = (db: D1Database) => all<RuleRow>(db, "SELECT * FROM platform_rules ORDER BY platform, id, created_at DESC");

/** What the gate reads: the active rows and the retired ones (a rule whose rows are all retired is off). */
export const listRuleSettings = (db: D1Database) =>
  all<Pick<RuleRow, "id" | "status" | "level" | "params_json" | "message" | "source_url">>(
    db,
    "SELECT id, status, level, params_json, message, source_url FROM platform_rules WHERE status IN ('active', 'retired')",
  );

export const findRuleRow = (db: D1Database, uid: string) => first<RuleRow>(db, "SELECT * FROM platform_rules WHERE uid = ?", uid);

export const findActiveRule = (db: D1Database, id: string) => first<RuleRow>(db, "SELECT * FROM platform_rules WHERE id = ? AND status = 'active'", id);

/** The newest row of a rule, whatever its status: what a proposal copies the fields it leaves out from. */
export const findLatestRule = (db: D1Database, id: string) =>
  first<RuleRow>(db, "SELECT * FROM platform_rules WHERE id = ? AND status <> 'proposed' ORDER BY updated_at DESC LIMIT 1", id);

const insertSql = `INSERT INTO platform_rules (uid, id, platform, kind, level, title, params_json, message, source_url, source_quote, reason, retire, verified_at, status, created_by, created_at, updated_by, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

export const insertRule = (db: D1Database, r: RuleRow) =>
  batch(db, [
    db
      .prepare(insertSql)
      .bind(
        r.uid,
        r.id,
        r.platform,
        r.kind,
        r.level,
        r.title,
        r.params_json,
        r.message,
        r.source_url,
        r.source_quote,
        r.reason,
        r.retire,
        r.verified_at,
        r.status,
        r.created_by,
        r.created_at,
        r.updated_by,
        r.updated_at,
      ),
  ]);

/** A person's edit of a row in place: the fields the Rules page changes. */
export const updateRule = (
  db: D1Database,
  r: Pick<
    RuleRow,
    "uid" | "level" | "title" | "params_json" | "message" | "source_url" | "source_quote" | "verified_at" | "status" | "updated_by" | "updated_at"
  >,
) =>
  batch(db, [
    db
      .prepare(
        `UPDATE platform_rules SET level = ?, title = ?, params_json = ?, message = ?, source_url = ?, source_quote = ?, verified_at = ?, status = ?, updated_by = ?, updated_at = ?
          WHERE uid = ?`,
      )
      .bind(r.level, r.title, r.params_json, r.message, r.source_url, r.source_quote, r.verified_at, r.status, r.updated_by, r.updated_at, r.uid),
  ]);

/**
 * Approves a proposal in one batch: the rule's active row (if any) is retired, then the proposal
 * becomes active, or retired too when it asked to switch the rule off.
 */
export const approveProposal = (db: D1Database, proposal: { uid: string; id: string; retire: boolean }, by: string, at: string) =>
  batch(db, [
    db.prepare("UPDATE platform_rules SET status = 'retired', updated_by = ?, updated_at = ? WHERE id = ? AND status = 'active'").bind(by, at, proposal.id),
    db
      .prepare("UPDATE platform_rules SET status = ?, updated_by = ?, updated_at = ? WHERE uid = ?")
      .bind(proposal.retire ? "retired" : "active", by, at, proposal.uid),
  ]);

export const setRuleStatus = (db: D1Database, uid: string, status: string, by: string, at: string) =>
  batch(db, [db.prepare("UPDATE platform_rules SET status = ?, updated_by = ?, updated_at = ? WHERE uid = ?").bind(status, by, at, uid)]);

/** Marks active rules as confirmed today. Answers how many rows changed. */
export async function markRulesVerified(db: D1Database, ids: string[], by: string, at: string): Promise<number> {
  if (!ids.length) return 0;
  const res = await batch(
    db,
    ids.map((id) =>
      db.prepare("UPDATE platform_rules SET verified_at = ?, updated_by = ?, updated_at = ? WHERE id = ? AND status = 'active'").bind(at, by, at, id),
    ),
  );
  return res.reduce((n, r) => n + (r.meta.changes ?? 0), 0);
}
