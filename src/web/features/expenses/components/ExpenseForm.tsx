// The form to record an expense: day (today by default), what it was, amount and currency, and an
// optional note. The currency is remembered for the next one; the rest clears after a save.
import { useState, type FormEvent } from "react";
import { EXPENSE_CURRENCIES, type ExpenseCurrency } from "../../../../../shared/contracts/expenses";
import { useAction, useLocalState } from "../../../lib/hooks";
import { invalidate } from "../../../lib/query";
import { Button, Card, Field, Input, Select } from "../../../ui";
import { EXPENSES_KEY, createExpense } from "../api";

export function ExpenseForm({ today }: { today: string }) {
  const [spentOn, setSpentOn] = useState(today);
  const [item, setItem] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [currency, setCurrency] = useLocalState<ExpenseCurrency>("vf:expense-currency", "EGP");
  const save = useAction(() => createExpense({ spentOn, item, amount: Number(amount), currency, note }), {
    success: "Expense added",
    onSuccess: () => {
      setItem("");
      setAmount("");
      setNote("");
      void invalidate(EXPENSES_KEY);
    },
  });
  const ready = Boolean(spentOn && item.trim() && Number(amount) > 0);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (ready) void save.run();
  };

  return (
    <Card as="form" variant="outline" title="Add an expense" onSubmit={submit}>
      <div className="expense-form">
        <Field label="What for">
          <Input value={item} onChange={(e) => setItem(e.target.value)} placeholder="ElevenLabs subscription" maxLength={200} />
        </Field>
        <Field label="Amount">
          <Input type="number" inputMode="decimal" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />
        </Field>
        <Field label="Currency">
          <Select
            value={currency}
            onChange={(e) => setCurrency(e.target.value as ExpenseCurrency)}
            options={EXPENSE_CURRENCIES.map((c) => ({ value: c, label: c }))}
          />
        </Field>
        <Field label="Date">
          <Input type="date" value={spentOn} max={today} onChange={(e) => setSpentOn(e.target.value)} />
        </Field>
        <Field label="Note" className="expense-form-note">
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" maxLength={1000} />
        </Field>
        <div className="expense-form-submit">
          <Button type="submit" disabled={!ready} pending={save.pending}>
            Add
          </Button>
        </div>
      </div>
    </Card>
  );
}
