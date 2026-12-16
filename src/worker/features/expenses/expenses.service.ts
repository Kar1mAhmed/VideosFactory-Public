// Expenses: what the team spends, so nothing is forgotten. Listing a month (or all time) with its
// totals per currency, adding an expense and deleting one.
import type { UserRole } from "../../../../shared/contracts/auth";
import type { Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { newId } from "../../platform/ids";
import { now } from "../../platform/time";
import { text } from "../../platform/validate";
import { type ExpenseRow, type ExpenseTotalRow, deleteExpenseRow, expenseTotalRows, findExpenseRow, insertExpense, listExpenseRows } from "./expenses.repo";
import { expenseAmountMinor, expenseCurrency, expenseDay, expenseItem, expenseMonth, expenseNote, mayDeleteExpense } from "./expenses.rules";

export type { ExpenseRow, ExpenseTotalRow } from "./expenses.repo";

/** One month's expenses (YYYY-MM) or all of them, newest first, and their totals per currency. */
export async function listExpenses(env: Env, monthInput: unknown): Promise<{ month: string | null; rows: ExpenseRow[]; totals: ExpenseTotalRow[] }> {
  const month = expenseMonth(monthInput);
  const [rows, totals] = await Promise.all([listExpenseRows(env.DB, month), expenseTotalRows(env.DB, month)]);
  return { month, rows, totals };
}

export async function addExpense(
  env: Env,
  input: { spentOn: unknown; item: unknown; amount: unknown; currency: unknown; note?: unknown },
  by: { id: string },
): Promise<ExpenseRow> {
  const id = newId("exp");
  await insertExpense(env.DB, {
    id,
    spentOn: expenseDay(input.spentOn),
    item: expenseItem(input.item),
    amountMinor: expenseAmountMinor(input.amount),
    currency: expenseCurrency(input.currency),
    note: expenseNote(input.note),
    addedBy: by.id,
    at: now(),
  });
  const row = await findExpenseRow(env.DB, id);
  if (!row) throw fail(500, "The expense was not saved; try again.");
  return row;
}

/** Deletes an expense: one's own, or any for an admin. */
export async function deleteExpense(env: Env, idInput: unknown, by: { id: string; role: UserRole }): Promise<void> {
  const id = text(idInput, 60);
  const row = id ? await findExpenseRow(env.DB, id) : null;
  if (!row) throw fail(404, "No such expense. It may have been deleted; reload the page.");
  if (!mayDeleteExpense(by, row)) throw fail(403, "Only the person who added an expense, or an admin, can delete it.");
  await deleteExpenseRow(env.DB, row.id);
}
