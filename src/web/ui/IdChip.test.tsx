/// <reference types="@testing-library/jest-dom/vitest" />
// The id chip: shows the id and copies it, quietly when the clipboard refuses.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { IdChip } from "./IdChip";

describe("IdChip", () => {
  it("shows the id with its label and copies it on click", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<IdChip label="Project ID" value="curious-science" />);
    const chip = screen.getByRole("button", { name: /Project ID curious-science/ });
    expect(chip).toHaveTextContent("curious-science");
    await user.click(chip);
    expect(writeText).toHaveBeenCalledWith("curious-science");
    expect(await screen.findByText("Copied")).toBeInTheDocument();
  });

  it("stays quiet when the clipboard refuses", async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn().mockRejectedValue(new Error("no")) }, configurable: true });
    render(<IdChip value="abc" />);
    await user.click(screen.getByRole("button"));
    expect(screen.queryByText("Copied")).not.toBeInTheDocument();
  });
});
