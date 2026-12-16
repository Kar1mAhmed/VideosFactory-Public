/// <reference types="@testing-library/jest-dom/vitest" />
// The More menu: keyboard, disabled items, Escape back to its button, checkable items.
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Menu } from "./Menu";

function setup() {
  const rename = vi.fn();
  const archive = vi.fn();
  render(
    <>
      <Menu
        label="More"
        items={[
          { label: "Rename", onSelect: rename },
          { label: "Disabled", onSelect: () => {}, disabled: true },
          { label: "Archive", onSelect: archive, tone: "danger" },
        ]}
      />
      <button>Elsewhere</button>
    </>,
  );
  return { rename, archive, user: userEvent.setup() };
}

describe("Menu", () => {
  it("opens on click with the first item focused, and runs the chosen item", async () => {
    const { user, rename } = setup();
    const trigger = screen.getByRole("button", { name: "More" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("menuitem", { name: "Rename" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(rename).toHaveBeenCalledOnce();
    expect(screen.queryByRole("menu")).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it("moves with the arrows, reaches disabled items without running them, and closes on Escape back to the button", async () => {
    const { user, archive } = setup();
    const trigger = screen.getByRole("button", { name: "More" });
    trigger.focus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Rename" })).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    const disabled = screen.getByRole("menuitem", { name: "Disabled" });
    expect(disabled).toHaveFocus();
    expect(disabled).toHaveAttribute("aria-disabled", "true");
    await user.keyboard("{Enter}");
    expect(screen.getByRole("menu")).toBeInTheDocument();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Archive" })).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Rename" })).toHaveFocus();
    await user.keyboard("a");
    expect(screen.getByRole("menuitem", { name: "Archive" })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(trigger).toHaveFocus();
    expect(archive).not.toHaveBeenCalled();
  });

  it("draws the list outside any clipping ancestor, and closes when the page scrolls", async () => {
    const user = userEvent.setup();
    render(
      <div data-testid="clip" style={{ overflow: "hidden", height: 40 }}>
        <Menu label="More" items={[{ label: "Revoke", tone: "danger", onSelect: () => {} }]} />
      </div>,
    );
    await user.click(screen.getByRole("button", { name: "More" }));
    const menu = screen.getByRole("menu");
    expect(screen.getByTestId("clip")).not.toContainElement(menu);
    expect(menu.parentElement).toBe(document.body);
    expect(screen.getByRole("menuitem", { name: "Revoke" })).toHaveClass("danger");
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("returns to its button on Tab, so focus moves on from there", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "More" }));
    await user.tab();
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.getByRole("button", { name: "Elsewhere" })).toHaveFocus();
  });

  it("closes on a click outside", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "More" }));
    expect(screen.getByRole("menu")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Elsewhere" }));
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("shows checkable items as checkboxes and stays open after a keepOpen item", async () => {
    const user = userEvent.setup();
    const toggle = vi.fn();
    render(
      <Menu
        label="Columns"
        items={[
          { label: "Views", checked: true, keepOpen: true, onSelect: toggle },
          { label: "Likes", checked: false, keepOpen: true, onSelect: toggle },
        ]}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Columns" }));
    expect(screen.getByRole("menuitemcheckbox", { name: "Views" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("menuitemcheckbox", { name: "Likes" })).toHaveAttribute("aria-checked", "false");
    await user.click(screen.getByRole("menuitemcheckbox", { name: "Likes" }));
    expect(toggle).toHaveBeenCalledOnce();
    expect(screen.getByRole("menu")).toBeInTheDocument();
  });
});
