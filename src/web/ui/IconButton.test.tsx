/// <reference types="@testing-library/jest-dom/vitest" />
// IconButton: named by its label, as a button or a link; a link keeps the props it is given (a
// prefetch on hover, a click handler), and pending ignores clicks.
import { fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { IconButton } from "./IconButton";

describe("IconButton", () => {
  it("as a link passes its ref and handlers", () => {
    const hover = vi.fn();
    const click = vi.fn();
    const ref = createRef<HTMLButtonElement | HTMLAnchorElement>();
    render(
      <MemoryRouter>
        <IconButton to="/projects" label="Back" ref={ref} onMouseEnter={hover} onClick={click} data-testid="back">
          ←
        </IconButton>
      </MemoryRouter>,
    );
    const link = screen.getByRole("link", { name: "Back" });
    expect(ref.current).toBe(link);
    expect(link).toHaveAttribute("data-testid", "back");
    fireEvent.mouseEnter(link);
    fireEvent.click(link);
    expect(hover).toHaveBeenCalledOnce();
    expect(click).toHaveBeenCalledOnce();
  });

  it("ignores clicks while pending", () => {
    const click = vi.fn();
    render(
      <IconButton label="Delete" pending onClick={click}>
        ×
      </IconButton>,
    );
    const button = screen.getByRole("button", { name: "Delete" });
    expect(button).toHaveAttribute("aria-busy", "true");
    fireEvent.click(button);
    expect(click).not.toHaveBeenCalled();
  });
});
