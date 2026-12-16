/// <reference types="@testing-library/jest-dom/vitest" />
// Our confirm dialog: named after the action, true on its button, false on Cancel and Escape; a
// destructive question opens on Cancel; a question asked over another answers the first "no".
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { ConfirmProvider, useConfirm, type ConfirmFn } from "./Confirm";

function Archive({ danger }: { danger?: boolean }) {
  const confirm = useConfirm();
  const [answer, setAnswer] = useState("none");
  return (
    <>
      <button onClick={async () => setAnswer(String(await confirm("Archive project", "It leaves the list.", danger)))}>Archive</button>
      <p>Answer: {answer}</p>
    </>
  );
}

describe("useConfirm", () => {
  it("asks in an alert dialog named after the action and resolves true on the action's button", async () => {
    const user = userEvent.setup();
    render(
      <ConfirmProvider>
        <Archive danger={false} />
      </ConfirmProvider>,
    );
    await user.click(screen.getByRole("button", { name: "Archive" }));
    const dialog = screen.getByRole("alertdialog", { name: "Archive project?" });
    expect(dialog).toHaveAccessibleDescription("It leaves the list.");
    // Not destructive: the action's button takes the focus, so Enter confirms.
    expect(screen.getByRole("button", { name: "Archive project" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(await screen.findByText("Answer: true")).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("opens a destructive question with Cancel focused, so Enter does not destroy", async () => {
    const user = userEvent.setup();
    render(
      <ConfirmProvider>
        <Archive />
      </ConfirmProvider>,
    );
    await user.click(screen.getByRole("button", { name: "Archive" }));
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(await screen.findByText("Answer: false")).toBeInTheDocument();
    // Focus goes back to what opened the question, though Cancel took it while the dialog mounted.
    expect(screen.getByRole("button", { name: "Archive" })).toHaveFocus();
  });

  it("resolves false on Cancel and on Escape", async () => {
    const user = userEvent.setup();
    render(
      <ConfirmProvider>
        <Archive />
      </ConfirmProvider>,
    );
    await user.click(screen.getByRole("button", { name: "Archive" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(await screen.findByText("Answer: false")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Archive" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByText("Answer: false")).toBeInTheDocument();
  });

  it("answers an earlier question no when a new one replaces it", async () => {
    let confirm: ConfirmFn = async () => false;
    function Grab() {
      confirm = useConfirm();
      return null;
    }
    render(
      <ConfirmProvider>
        <Grab />
      </ConfirmProvider>,
    );
    let first: Promise<boolean> = Promise.resolve(true);
    act(() => {
      first = confirm("Remove key", "It stops working.");
    });
    act(() => {
      void confirm("Revoke token", "It stops working.");
    });
    await expect(first).resolves.toBe(false);
    expect(screen.getByRole("alertdialog", { name: "Revoke token?" })).toBeInTheDocument();
  });
});
