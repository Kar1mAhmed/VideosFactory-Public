// SQL of the expenses (expenses owns the expenses table, migration 0036): adding one, one by id,
// a month's (or all) newest first, their totals per currency, and removing one. The name of the
// person who added it is joined read-only.
import type { ExpenseCurrency } from "../../../../shared/contracts/expenses";
import { all, first, run } from "../../platform/db";

export interface ExpenseRow {
  id: string;
  spent_on: string;
  item: string;
  amount_minor: number;
  currency: ExpenseCurrency;
  note: string;
  added_by: string;
  created_at: string;
  added_by_name: string;
}

export interface ExpenseTotalRow {
  currency: ExpenseCurrency;
  amount_minor: number;
  count: number;
}

const SELECT = `SELECT e.*, COALESCE(u.name, 'Former member') AS added_by_name FROM expenses e LEFT JOIN users u ON u.id = e.added_by`;

/** The WHERE of one month (spent_on starts with YYYY-MM), or of all time. */
const monthWhere = (month: string | null): { sql: string; binds: unknown[] } =>
  month ? { sql: "WHERE spent_on >= ? AND spent_on <= ?", binds: [`${month}-01`, `${month}-31`] } : { sql: "", binds: [] };

export const insertExpense = (
  db: D1Database,
  e: { id: string; spentOn: string; item: string; amountMinor: number; currency: ExpenseCurrency; note: string; addedBy: string; at: string },
) =>
  run(
    db,
    "INSERT INTO expenses (id, spent_on, item, amount_minor, currency, note, added_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    e.id,
    e.spentOn,
    e.item,
    e.amountMinor,
    e.currency,
    e.note,
    e.addedBy,
    e.at,
  );

export const findExpenseRow = (db: D1Database, id: string) => first<ExpenseRow>(db, `${SELECT} WHERE e.id = ?`, id);

export function listExpenseRows(db: D1Database, month: string | null): Promise<ExpenseRow[]> {
  const w = monthWhere(month);
  return all<ExpenseRow>(db, `${SELECT} ${w.sql.replace(/spent_on/g, "e.spent_on")} ORDER BY e.spent_on DESC, e.created_at DESC`, ...w.binds);
}

export function expenseTotalRows(db: D1Database, month: string | null): Promise<ExpenseTotalRow[]> {
  const w = monthWhere(month);
  return all<ExpenseTotalRow>(
    db,
    `SELECT currency, SUM(amount_minor) AS amount_minor, COUNT(*) AS count FROM expenses ${w.sql} GROUP BY currency ORDER BY currency`,
    ...w.binds,
  );
}

export const deleteExpenseRow = (db: D1Database, id: string) => run(db, "DELETE FROM expenses WHERE id = ?", id);
