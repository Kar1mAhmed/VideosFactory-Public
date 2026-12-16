/// <reference types="@testing-library/jest-dom/vitest" />
// The button as a person uses it: never submits by accident, pending blocks clicks.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { useAction } from "../lib/hooks";
import { Button } from "./Button";
import { ToastProvider } from "./Toast";

describe("Button", () => {
  it("is a plain button by default, so it never submits a form by accident", () => {
    render(<Button>Save</Button>);
    expect(screen.getByRole("button", { name: "Save" })).toHaveAttribute("type", "button");
  });

  it("while pending shows a spinner, says it is busy, keeps focus and ignores clicks", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <Button pending onClick={onClick}>
        Save
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Save" });
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button.querySelector(".spinner")).not.toBeNull();
    expect(button).not.toBeDisabled();
    button.focus();
    await user.click(button);
    expect(onClick).not.toHaveBeenCalled();
    expect(button).toHaveFocus();
  });

  it("can show a different label while pending", () => {
    render(
      <Button pending pendingLabel="Saving…">
        Save
      </Button>,
    );
    expect(screen.getByRole("button", { name: "Saving…" })).toBeInTheDocument();
  });
});

function SaveButton({ work }: { work: () => Promise<void> }) {
  const save = useAction(work);
  return (
    <Button pending={save.pending} onClick={() => void save.run()}>
      Save
    </Button>
  );
}

describe("Button with useAction", () => {
  it("runs the work once on a double click and shows pending at once", async () => {
    const user = userEvent.setup();
    let finish: () => void = () => {};
    const work = vi.fn(() => new Promise<void>((r) => (finish = r)));
    render(
      <ToastProvider>
        <SaveButton work={work} />
      </ToastProvider>,
    );
    const button = screen.getByRole("button", { name: "Save" });
    await user.dblClick(button);
    expect(work).toHaveBeenCalledTimes(1);
    expect(button).toHaveAttribute("aria-busy", "true");
    finish();
    await vi.waitFor(() => expect(button).not.toHaveAttribute("aria-busy"));
  });
});
