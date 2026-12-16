// HTTP routes of expenses: a month's list with its totals (?month=YYYY-MM, or all), adding an
// expense, and deleting one (one's own, or any for an admin).
import { Hono } from "hono";
import type { OkResponse } from "../../../../shared/contracts/common";
import type { ExpenseResultView, ExpensesView } from "../../../../shared/contracts/expenses";
import type { AppEnv } from "../../platform/env";
import { readJson } from "../../platform/http";
import { addExpense, deleteExpense, listExpenses } from "./expenses.service";
import { expenseView, totalView } from "./expenses.view";

export const routes = new Hono<AppEnv>();

routes.get("/expenses", async (c) => {
  const user = c.get("user");
  const list = await listExpenses(c.env, c.req.query("month"));
  return c.json({ month: list.month, expenses: list.rows.map((r) => expenseView(r, user)), totals: list.totals.map(totalView) } satisfies ExpensesView);
});

routes.post("/expenses", async (c) => {
  const user = c.get("user");
  const b = await readJson(c);
  const row = await addExpense(c.env, { spentOn: b.spentOn, item: b.item, amount: b.amount, currency: b.currency, note: b.note }, user);
  return c.json({ expense: expenseView(row, user) } satisfies ExpenseResultView);
});

routes.delete("/expenses/:id", async (c) => {
  await deleteExpense(c.env, c.req.param("id"), c.get("user"));
  return c.json({ ok: true } satisfies OkResponse);
});
