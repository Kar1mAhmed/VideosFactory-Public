import { describe, expect, it } from "vitest";
import { expenseAmountMinor, expenseCurrency, expenseDay, expenseItem, expenseMonth, expenseNote, mayDeleteExpense } from "./expenses.rules";

describe("expense rules", () => {
  it("takes a real day and refuses anything else", () => {
    expect(expenseDay(" 2026-02-28 ")).toBe("2026-02-28");
    for (const bad of ["2026-02-30", "2026-2-3", "12/12/2026", "", 5]) expect(() => expenseDay(bad)).toThrow(/YYYY-MM-DD/);
  });

  it("keeps the amount in minor units, rounded to two decimals", () => {
    expect(expenseAmountMinor(12.5)).toBe(1250);
    expect(expenseAmountMinor("0.015")).toBe(2);
    expect(expenseAmountMinor(19.99)).toBe(1999);
    for (const bad of [0, -3, "abc", "", null, 0.001, 200_000_000]) expect(() => expenseAmountMinor(bad)).toThrow();
  });

  it("takes EGP, EUR and USD only", () => {
    expect(expenseCurrency("eur")).toBe("EUR");
    expect(() => expenseCurrency("GBP")).toThrow(/EGP, EUR, USD/);
  });

  it("needs an item and keeps the note optional", () => {
    expect(expenseItem("  ElevenLabs  ")).toBe("ElevenLabs");
    expect(() => expenseItem("  ")).toThrow(/spent on/);
    expect(() => expenseItem("x".repeat(201))).toThrow(/at most/);
    expect(expenseNote(undefined)).toBe("");
    expect(() => expenseNote("x".repeat(1001))).toThrow(/at most/);
  });

  it("reads a month, or all time", () => {
    expect(expenseMonth("2026-12")).toBe("2026-12");
    expect(expenseMonth("all")).toBeNull();
    expect(expenseMonth(undefined)).toBeNull();
    expect(() => expenseMonth("2026-13")).toThrow(/YYYY-MM/);
  });

  it("lets the person who added it or an admin delete", () => {
    expect(mayDeleteExpense({ id: "u1", role: "member" }, { added_by: "u1" })).toBe(true);
    expect(mayDeleteExpense({ id: "u2", role: "member" }, { added_by: "u1" })).toBe(false);
    expect(mayDeleteExpense({ id: "u2", role: "admin" }, { added_by: "u1" })).toBe(true);
  });
});
