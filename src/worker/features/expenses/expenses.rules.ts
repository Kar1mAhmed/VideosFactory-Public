// Pure rules of the expenses: what an expense may hold, which month a list covers and who may
// delete an expense.
import type { UserRole } from "../../../../shared/contracts/auth";
import { EXPENSE_AMOUNT_MAX, EXPENSE_CURRENCIES, EXPENSE_ITEM_MAX, EXPENSE_NOTE_MAX, type ExpenseCurrency } from "../../../../shared/contracts/expenses";
import { fail } from "../../platform/errors";

/** A real calendar day as YYYY-MM-DD, or a 400. */
export function expenseDay(v: unknown): string {
  const s = typeof v === "string" ? v.trim() : "";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const d = m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
  if (!m || !d || d.toISOString().slice(0, 10) !== s) throw fail(400, "Give the day it was spent as YYYY-MM-DD, for example 2026-12-12.");
  return s;
}

/** The trimmed item name, or a 400. */
export function expenseItem(v: unknown): string {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s) throw fail(400, "Say what the money was spent on.");
  if (s.length > EXPENSE_ITEM_MAX) throw fail(400, `The item is at most ${EXPENSE_ITEM_MAX} characters; shorten it and put the rest in the note.`);
  return s;
}

/** The trimmed note ("" when none), or a 400. */
export function expenseNote(v: unknown): string {
  const s = typeof v === "string" ? v.trim() : "";
  if (s.length > EXPENSE_NOTE_MAX) throw fail(400, `The note is at most ${EXPENSE_NOTE_MAX.toLocaleString("en")} characters.`);
  return s;
}

/** The amount in minor units (cents, piastres), rounded to two decimals, or a 400. */
export function expenseAmountMinor(v: unknown): number {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  if (!Number.isFinite(n) || n <= 0) throw fail(400, "Give the amount as a number above 0.");
  if (n > EXPENSE_AMOUNT_MAX) throw fail(400, `An expense is at most ${EXPENSE_AMOUNT_MAX.toLocaleString("en")}.`);
  const minor = Math.round(n * 100);
  if (minor < 1) throw fail(400, "Give the amount as a number above 0.");
  return minor;
}

export function expenseCurrency(v: unknown): ExpenseCurrency {
  const s = typeof v === "string" ? v.trim().toUpperCase() : "";
  if (!(EXPENSE_CURRENCIES as readonly string[]).includes(s)) throw fail(400, `The currency is one of ${EXPENSE_CURRENCIES.join(", ")}.`);
  return s as ExpenseCurrency;
}

/** A month as YYYY-MM, null for all time (no month or "all"), or a 400. */
export function expenseMonth(v: unknown): string | null {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s || s === "all") return null;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(s)) throw fail(400, "Give the month as YYYY-MM, or all.");
  return s;
}

/** A person may delete what they added; an admin may delete any expense. */
export const mayDeleteExpense = (by: { id: string; role: UserRole }, expense: { added_by: string }): boolean =>
  by.role === "admin" || expense.added_by === by.id;
