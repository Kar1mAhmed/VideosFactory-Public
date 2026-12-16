/// <reference types="@testing-library/jest-dom/vitest" />
// The Claude page's instructions: the revalidated text replaces the cached copy while nothing is
// unsaved, so Save stays "Saved" and cannot write the old copy over it (S1).
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { stubApi } from "../../../../../tests/ui/fetch-stub";
import { clearQueryCache } from "../../../lib/query";
import { ToastProvider } from "../../../ui";
import { InstructionsSection } from "./InstructionsSection";

afterEach(() => {
  clearQueryCache();
  vi.restoreAllMocks();
});

const renderWith = (saved: string) => (
  <ToastProvider>
    <InstructionsSection saved={saved} defaultText="Default." />
  </ToastProvider>
);

describe("InstructionsSection", () => {
  it("shows the fresh text after the cached copy, and Save stays disabled", async () => {
    stubApi({});
    const view = render(renderWith("Cached copy."));
    const user = userEvent.setup();
    await user.click(screen.getByRole("tab", { name: "Edit" }));
    view.rerender(renderWith("Fresh text from the server."));
    expect(screen.getByRole("textbox", { name: "Instructions for Claude, markdown" })).toHaveValue("Fresh text from the server.");
    expect(screen.getByRole("button", { name: "Saved" })).toBeDisabled();
  });

  it("keeps edits made before the fresh text arrives and saves them", async () => {
    const api = stubApi({ "PUT /claude/instructions": { ok: true } });
    const view = render(renderWith("Cached copy."));
    const user = userEvent.setup();
    await user.click(screen.getByRole("tab", { name: "Edit" }));
    const box = screen.getByRole("textbox", { name: "Instructions for Claude, markdown" });
    await user.type(box, " Mine.");
    view.rerender(renderWith("Fresh text from the server."));
    expect(box).toHaveValue("Cached copy. Mine.");
    expect(screen.getByText(/changed meanwhile/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Instructions saved")).toBeInTheDocument();
    expect(api.writes().map((c) => c.body)).toEqual([{ instructions: "Cached copy. Mine." }]);
  });
});
