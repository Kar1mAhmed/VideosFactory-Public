// Expenses: what the team spends, so nothing is forgotten. Totals per currency (EGP, EUR, USD,
// never converted) for the month picked in the URL or all time, a form to add one, and the list.
import { EXPENSE_CURRENCIES, type ExpenseView } from "../../../../../shared/contracts/expenses";
import { useAction, useUrlFields } from "../../../lib/hooks";
import { teamInputValue } from "../../../lib/format";
import { invalidate, useQuery } from "../../../lib/query";
import { Button, EmptyState, PageHead, QueryState, Select, SkeletonRows, Table, Toolbar, useConfirm, type Column } from "../../../ui";
import { EXPENSES_KEY, deleteExpense, expensesKey, listExpenses } from "../api";
import { ExpenseForm } from "../components/ExpenseForm";
import { expenseDate, money, monthLabel, recentMonths } from "../money";

function DeleteExpense({ expense }: { expense: ExpenseView }) {
  const confirm = useConfirm();
  const remove = useAction(() => deleteExpense(expense.id), { success: "Expense deleted", onSuccess: () => void invalidate(EXPENSES_KEY) });
  const ask = async () => {
    if (await confirm("Delete expense", `${expense.item} (${money(expense.amount, expense.currency)}) is removed for everyone.`, true)) void remove.run();
  };
  return (
    <Button size="sm" variant="ghost" onClick={ask} pending={remove.pending} aria-label={`Delete ${expense.item}`}>
      Delete
    </Button>
  );
}

const COLUMNS: Column<ExpenseView>[] = [
  {
    id: "item",
    header: "What for",
    main: true,
    sortValue: (e) => e.item,
    cell: (e) => (
      <div className="stack tight">
        <strong>{e.item}</strong>
        {e.note ? <span className="small muted">{e.note}</span> : null}
      </div>
    ),
  },
  { id: "amount", header: "Amount", numeric: true, sortValue: (e) => e.amount, cell: (e) => money(e.amount, e.currency) },
  { id: "date", header: "Date", sortValue: (e) => e.spentOn, cell: (e) => expenseDate(e.spentOn) },
  { id: "by", header: "Added by", sortValue: (e) => e.addedBy.name, cell: (e) => e.addedBy.name },
  { id: "actions", header: "", label: " ", cell: (e) => (e.canDelete ? <DeleteExpense expense={e} /> : null) },
];

export function ExpensesPage() {
  const today = teamInputValue(new Date()).slice(0, 10);
  const thisMonth = today.slice(0, 7);
  const [url, setUrl] = useUrlFields({ month: thisMonth });
  const key = expensesKey(url.month);
  const list = useQuery(key, () => listExpenses(key), { keepPreviousData: true });
  const period = url.month === "all" ? "All time" : monthLabel(url.month);

  return (
    <div className="page">
      <PageHead
        title="Expenses"
        lead="Everything the team spends, so nothing is forgotten. Record each payment in EGP, EUR or USD; totals are kept per currency."
      />
      <ExpenseForm today={today} />
      <Toolbar>
        <Select
          size="sm"
          aria-label="Month"
          value={url.month}
          onChange={(e) => setUrl({ month: e.target.value })}
          options={[...recentMonths(thisMonth).map((m) => ({ value: m, label: monthLabel(m) })), { value: "all", label: "All time" }]}
        />
      </Toolbar>
      <QueryState query={list} skeleton={<SkeletonRows rows={4} />}>
        {(data) => (
          <div className="stack">
            <div className="expense-totals" aria-label={`Totals, ${period}`}>
              {EXPENSE_CURRENCIES.map((c) => {
                const t = data.totals.find((x) => x.currency === c);
                return (
                  <div key={c} className="expense-total">
                    <span className="expense-total-label">
                      {c} · {period}
                    </span>
                    <span className="expense-total-value">{money(t?.amount ?? 0, c)}</span>
                    <span className="expense-total-note">{t ? `${t.count} ${t.count === 1 ? "payment" : "payments"}` : "Nothing yet"}</span>
                  </div>
                );
              })}
            </div>
            <Table
              caption={`Expenses, ${period}`}
              rows={data.expenses}
              columns={COLUMNS}
              rowKey={(e) => e.id}
              empty={<EmptyState title="No expenses">Nothing recorded for {url.month === "all" ? "any month" : period} yet. Add one above.</EmptyState>}
            />
          </div>
        )}
      </QueryState>
    </div>
  );
}
