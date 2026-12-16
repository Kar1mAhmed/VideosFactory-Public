// How an amount is shown: grouped digits, two decimals, then the currency code ("1,250.00 EGP").
import type { ExpenseCurrency } from "../../../../shared/contracts/expenses";

export const money = (amount: number, currency: ExpenseCurrency) =>
  `${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;

/** The last `count` months as YYYY-MM, newest first, from `month`. */
export function recentMonths(month: string, count = 12): string[] {
  const [y, m] = month.split("-").map(Number);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

export const monthLabel = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
};

/** A day (YYYY-MM-DD) as "12 Dec 2026". */
export const expenseDate = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
