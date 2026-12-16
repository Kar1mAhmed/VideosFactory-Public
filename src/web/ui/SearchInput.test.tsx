/// <reference types="@testing-library/jest-dom/vitest" />
// The search box: reports after a pause, at once when cleared.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SearchInput } from "./SearchInput";

describe("SearchInput", () => {
  afterEach(() => vi.useRealTimers());

  it("reports the value once typing pauses, and at once when cleared", () => {
    // The clock is held, so a slow machine cannot make a pause between two keys look like the end of typing.
    vi.useFakeTimers();
    const onChange = vi.fn();
    render(<SearchInput label="Search sounds" value="" onChange={onChange} delay={50} />);
    const box = screen.getByRole("searchbox", { name: "Search sounds" });
    for (const typed of ["r", "ra", "rai", "rain"]) {
      fireEvent.change(box, { target: { value: typed } });
      act(() => void vi.advanceTimersByTime(30));
    }
    expect(onChange).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(20));
    expect(onChange).toHaveBeenCalledWith("rain");
    expect(onChange).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(onChange).toHaveBeenLastCalledWith("");
    expect(box).toHaveValue("");
  });
});
