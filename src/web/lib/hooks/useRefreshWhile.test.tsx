/// <reference types="@testing-library/jest-dom/vitest" />
// Refreshing on an interval while something is under way, paused while the tab is hidden.
import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useRefreshWhile } from "./useRefreshWhile";

function Poller({ active, tick }: { active: boolean; tick: () => void }) {
  useRefreshWhile(active, tick, 1000);
  return null;
}

describe("useRefreshWhile", () => {
  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  });

  it("refreshes on an interval only while active and stops while the tab is hidden", () => {
    vi.useFakeTimers();
    const tick = vi.fn();
    const { rerender } = render(<Poller active={false} tick={tick} />);
    act(() => void vi.advanceTimersByTime(3000));
    expect(tick).not.toHaveBeenCalled();

    rerender(<Poller active tick={tick} />);
    act(() => void vi.advanceTimersByTime(3000));
    expect(tick).toHaveBeenCalledTimes(3);

    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    act(() => void vi.advanceTimersByTime(5000));
    expect(tick).toHaveBeenCalledTimes(3);

    // Back on the tab: one refresh at once, then the interval again.
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    expect(tick).toHaveBeenCalledTimes(4);
    act(() => void vi.advanceTimersByTime(1000));
    expect(tick).toHaveBeenCalledTimes(5);

    rerender(<Poller active={false} tick={tick} />);
    act(() => void vi.advanceTimersByTime(5000));
    expect(tick).toHaveBeenCalledTimes(5);
  });
});
