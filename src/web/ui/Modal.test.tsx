/// <reference types="@testing-library/jest-dom/vitest" />
// The dialog as a person uses it: labelled, focus kept inside and given back, Escape and backdrop.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Modal } from "./Modal";

describe("Modal", () => {
  it("is a labelled dialog that takes the focus", () => {
    render(
      <Modal title="Rename" onClose={() => {}}>
        <p>Body</p>
      </Modal>,
    );
    const dialog = screen.getByRole("dialog", { name: "Rename" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    // Named by its visible heading, not by a second copy of the title.
    expect(dialog).not.toHaveAttribute("aria-label");
    expect(dialog.getAttribute("aria-labelledby")).toBe(screen.getByRole("heading", { name: "Rename" }).id);
    expect(dialog).toHaveFocus();
  });

  it("keeps the page behind still until the last dialog closes", () => {
    const one = render(
      <Modal title="One" onClose={() => {}}>
        <p>Body</p>
      </Modal>,
    );
    const two = render(
      <Modal title="Two" onClose={() => {}}>
        <p>Body</p>
      </Modal>,
    );
    expect(document.documentElement).toHaveClass("modal-open");
    two.unmount();
    expect(document.documentElement).toHaveClass("modal-open");
    one.unmount();
    expect(document.documentElement).not.toHaveClass("modal-open");
  });

  it("closes on Escape, on the close button and on the backdrop, not on a click inside", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <Modal title="Rename" onClose={onClose}>
        <p>Body</p>
      </Modal>,
    );
    await user.click(screen.getByText("Body"));
    expect(onClose).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Close" }));
    await user.pointer({ keys: "[MouseLeft]", target: screen.getByRole("dialog").parentElement as HTMLElement });
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("keeps Tab inside the dialog, both ways", async () => {
    const user = userEvent.setup();
    render(
      <>
        <button>Outside</button>
        <Modal title="Rename" onClose={() => {}}>
          <input aria-label="Name" />
          <button>Save</button>
        </Modal>
      </>,
    );
    expect(screen.getByRole("dialog", { name: "Rename" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Close" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Save" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Close" })).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole("button", { name: "Save" })).toHaveFocus();
  });

  it("gives the focus back to the button that opened it", async () => {
    const user = userEvent.setup();
    function Opener() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>Open</button>
          {open ? (
            <Modal title="Details" onClose={() => setOpen(false)}>
              <p>Body</p>
            </Modal>
          ) : null}
        </>
      );
    }
    render(<Opener />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    expect(screen.getByRole("dialog")).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: "Open" })).toHaveFocus();
  });

  it("closes only the top dialog on Escape when two are open", async () => {
    const user = userEvent.setup();
    const closeBack = vi.fn();
    const closeTop = vi.fn();
    render(
      <>
        <Modal title="Form" onClose={closeBack}>
          <p>Form</p>
        </Modal>
        <Modal title="Confirm" onClose={closeTop}>
          <p>Sure?</p>
        </Modal>
      </>,
    );
    await user.keyboard("{Escape}");
    expect(closeTop).toHaveBeenCalledOnce();
    expect(closeBack).not.toHaveBeenCalled();
  });

  it("lets a field marked autoFocus keep the focus", () => {
    render(
      <Modal title="Rename" onClose={() => {}}>
        <input aria-label="Name" autoFocus />
      </Modal>,
    );
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveFocus();
  });
});
