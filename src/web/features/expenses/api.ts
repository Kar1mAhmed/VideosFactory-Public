// The expenses feature's calls: a month's expenses with their totals, adding one, deleting one.
import type { OkView } from "../../../../shared/contracts/auth";
import type { ExpenseResultView, ExpensesView, NewExpenseInput } from "../../../../shared/contracts/expenses";
import { request } from "../../lib/http";

export const EXPENSES_KEY = "/expenses";

/** The list's key (and path): one month (YYYY-MM), or all time. */
export const expensesKey = (month: string) => `${EXPENSES_KEY}?month=${encodeURIComponent(month || "all")}`;

export const listExpenses = (key: string) => request<ExpensesView>("GET", key);
export const createExpense = (input: NewExpenseInput) => request<ExpenseResultView>("POST", EXPENSES_KEY, input).then((r) => r.expense);
export const deleteExpense = (id: string) => request<OkView>("DELETE", `${EXPENSES_KEY}/${encodeURIComponent(id)}`);
