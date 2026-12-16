// What the expenses send out. The types are in shared/contracts/expenses.ts.
import type { UserRole } from "../../../../shared/contracts/auth";
import type { ExpenseTotalView, ExpenseView } from "../../../../shared/contracts/expenses";
import type { ExpenseRow, ExpenseTotalRow } from "./expenses.service";
import { mayDeleteExpense } from "./expenses.rules";

export const expenseView = (r: ExpenseRow, viewer: { id: string; role: UserRole }): ExpenseView => ({
  id: r.id,
  spentOn: r.spent_on,
  item: r.item,
  amount: r.amount_minor / 100,
  currency: r.currency,
  note: r.note,
  addedBy: { id: r.added_by, name: r.added_by_name },
  createdAt: r.created_at,
  canDelete: mayDeleteExpense(viewer, r),
});

export const totalView = (t: ExpenseTotalRow): ExpenseTotalView => ({ currency: t.currency, amount: t.amount_minor / 100, count: t.count });
