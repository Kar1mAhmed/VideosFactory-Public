/// <reference types="@testing-library/jest-dom/vitest" />
// The prompt box: the prompt under its label, Copy prompt or another action.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PromptBox } from "./PromptBox";

describe("PromptBox", () => {
  it("shows the prompt under its label and copies it", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<PromptBox prompt="Call get_started.">Paste it into Claude.</PromptBox>);
    expect(screen.getByRole("region", { name: "Prompt for Claude" })).toHaveTextContent("Call get_started.");
    expect(screen.getByText("Paste it into Claude.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Copy prompt" }));
    expect(writeText).toHaveBeenCalledWith("Call get_started.");
  });

  it("takes another action in place of the copy button", () => {
    render(<PromptBox prompt="x" action={<button type="button">Save request</button>} />);
    expect(screen.getByRole("button", { name: "Save request" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Copy prompt" })).not.toBeInTheDocument();
  });
});
