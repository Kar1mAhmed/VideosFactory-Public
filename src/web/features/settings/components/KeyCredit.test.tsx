/// <reference types="@testing-library/jest-dom/vitest" />
// A Modal account's credit on the Configuration page: dollars used and left, when it was updated, and the
// badge and warning for an account that is low, out of credit, or whose usage cannot be read.
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { KeyCreditView } from "../../../../../shared/contracts/settings";
import { KeyCredit } from "./KeyCredit";

const credit = (over: Partial<KeyCreditView>): KeyCreditView => ({
  level: "ok",
  unit: "usd",
  assumed: true,
  summary: "$16.94 of $30.00 credit left",
  plan: "",
  used: 13.06,
  quota: 30,
  left: 16.94,
  resetsAt: "2099-01-01T00:00:00.000Z",
  renewsAt: null,
  runsOutAt: null,
  checkedAt: new Date().toISOString(),
  stale: false,
  error: "",
  flag: null,
  ...over,
});

describe("KeyCredit for a Modal account", () => {
  it("shows dollars used and left, when it was updated, and that the credit size is assumed", () => {
    render(<KeyCredit credit={credit({})} />);
    expect(screen.getByText("Enough credit")).toBeInTheDocument();
    expect(screen.getByText("$16.94")).toBeInTheDocument();
    expect(screen.getByText(/\$13\.06 used this month/)).toBeInTheDocument();
    expect(screen.getByText(/updated/)).toBeInTheDocument();
    expect(screen.getByText(/taken as \$30\.00/)).toBeInTheDocument();
  });

  it("flags an account that is out of credit", () => {
    render(<KeyCredit credit={credit({ level: "out", used: 29.5, left: 0.5, assumed: false })} />);
    expect(screen.getByText("Out of credit")).toBeInTheDocument();
    expect(screen.getByText(/no job goes to this account/)).toBeInTheDocument();
  });

  it("flags low credit", () => {
    render(<KeyCredit credit={credit({ level: "low", used: 26, left: 4, assumed: false })} />);
    expect(screen.getByText("Low")).toBeInTheDocument();
  });

  it("says why usage cannot be read", () => {
    render(
      <KeyCredit credit={credit({ level: "error", used: null, quota: null, left: null, assumed: false, resetsAt: null, error: "Modal refused the token." })} />,
    );
    expect(screen.getByText("Usage unreadable")).toBeInTheDocument();
    expect(screen.getByText("Modal refused the token.")).toBeInTheDocument();
    expect(screen.getByText(/Usage could not be read/)).toBeInTheDocument();
  });
});
