// What the expenses (/api/expenses) send and take: what the team spends, in EGP, EUR or USD.
// Pure types and constants, shared by the Worker and the web.

export const EXPENSE_CURRENCIES = ["EGP", "EUR", "USD"] as const;
export type ExpenseCurrency = (typeof EXPENSE_CURRENCIES)[number];

/** The longest item name and note, in characters. */
export const EXPENSE_ITEM_MAX = 200;
export const EXPENSE_NOTE_MAX = 1000;

/** The largest single expense, in whole units of its currency. */
export const EXPENSE_AMOUNT_MAX = 100_000_000;

export interface ExpenseView {
  id: string;
  /** The day it was spent, YYYY-MM-DD. */
  spentOn: string;
  item: string;
  /** In whole units with up to two decimals: 12.5 is 12.50. */
  amount: number;
  currency: ExpenseCurrency;
  note: string;
  addedBy: { id: string; name: string };
  createdAt: string;
  /** The reader added it, or is an admin. */
  canDelete: boolean;
}

/** One currency's sum; currencies are never converted into each other. */
export interface ExpenseTotalView {
  currency: ExpenseCurrency;
  amount: number;
  count: number;
}

/** GET /api/expenses?month=YYYY-MM (or no month for all time): newest first, with the totals. */
export interface ExpensesView {
  month: string | null;
  expenses: ExpenseView[];
  totals: ExpenseTotalView[];
}

export interface NewExpenseInput {
  spentOn: string;
  item: string;
  amount: number;
  currency: ExpenseCurrency;
  note?: string;
}

export interface ExpenseResultView {
  expense: ExpenseView;
}
