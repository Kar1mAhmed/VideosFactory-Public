-- Expenses: what the team spends (subscriptions, credits, freelancers...), so nothing is forgotten.
-- One row per expense, in EGP, EUR or USD, kept in minor units (piastres or cents) so sums are exact.
-- added_by is a users id. Additive only: one new table and its index.
CREATE TABLE expenses (
  id           TEXT PRIMARY KEY,
  spent_on     TEXT NOT NULL,
  item         TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  currency     TEXT NOT NULL CHECK (currency IN ('EGP', 'EUR', 'USD')),
  note         TEXT NOT NULL DEFAULT '',
  added_by     TEXT NOT NULL,
  created_at   TEXT NOT NULL
);

-- A month's expenses, newest first.
CREATE INDEX idx_expenses_spent_on ON expenses (spent_on, created_at);
