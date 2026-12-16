/// <reference types="@testing-library/jest-dom/vitest" />
// Toasts: polite messages that leave; failures as alerts (a separate region, not nested) that stay
// until dismissed or 10 s unattended, paused while pointed at.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider, useToast } from "./Toast";

function Buttons() {
  const toast = useToast();
  return (
    <>
      <button onClick={() => toast("Saved")}>Good</button>
      <button onClick={() => toast("Could not save.", { tone: "danger" })}>Bad</button>
    </>
  );
}

const setup = () =>
  render(
    <ToastProvider>
      <Buttons />
    </ToastProvider>,
  );

afterEach(() => vi.useRealTimers());

describe("Toast", () => {
  it("announces a message politely and removes it after a few seconds", () => {
    vi.useFakeTimers();
    setup();
    act(() => screen.getByRole("button", { name: "Good" }).click());
    expect(screen.getByRole("status")).toHaveTextContent("Saved");
    act(() => vi.advanceTimersByTime(3300));
    expect(screen.queryByText("Saved")).toBeNull();
  });

  it("puts a failure in its own alert region, not inside the polite one", () => {
    vi.useFakeTimers();
    setup();
    act(() => screen.getByRole("button", { name: "Bad" }).click());
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Could not save.");
    expect(alert.closest('[aria-live="polite"]')).toBeNull();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("keeps a failure while it is pointed at, and lets it be dismissed", () => {
    vi.useFakeTimers();
    setup();
    act(() => screen.getByRole("button", { name: "Bad" }).click());
    fireEvent.mouseEnter(screen.getByText("Could not save.").parentElement as HTMLElement);
    act(() => vi.advanceTimersByTime(20_000));
    expect(screen.getByText("Could not save.")).toBeInTheDocument();
    act(() => screen.getByRole("button", { name: "Dismiss" }).click());
    expect(screen.queryByText("Could not save.")).toBeNull();
  });

  it("removes an unattended failure after 10 s", () => {
    vi.useFakeTimers();
    setup();
    act(() => screen.getByRole("button", { name: "Bad" }).click());
    act(() => vi.advanceTimersByTime(6500));
    expect(screen.getByText("Could not save.")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(4000));
    expect(screen.queryByText("Could not save.")).toBeNull();
  });
});
