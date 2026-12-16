/// <reference types="@testing-library/jest-dom/vitest" />
// The project instructions editor: newer text from the server is taken while clean (Save stays
// "Saved"), and kept out of unsaved edits with a notice (S1).
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ProjectView } from "../../../../../../shared/contracts/projects";
import { stubApi } from "../../../../../../tests/ui/fetch-stub";
import { clearQueryCache } from "../../../../lib/query";
import { ToastProvider } from "../../../../ui";
import { InstructionsTab } from "./InstructionsTab";

const project = { id: "p1", customInstructions: "Open with a question.", updatedAt: "2026-01-01T00:00:00Z" } as ProjectView;

function Harness() {
  const [p, setP] = useState(project);
  return (
    <>
      <InstructionsTab project={p} onSaved={setP} />
      {/* Stands in for a refetch bringing Claude's edit_project_instructions. */}
      <button onClick={() => setP((cur) => ({ ...cur, customInstructions: "Open with a number.", updatedAt: "2026-02-01T00:00:00Z" }))}>Claude edited</button>
    </>
  );
}

const renderTab = async () => {
  render(
    <ToastProvider>
      <Harness />
    </ToastProvider>,
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole("tab", { name: "Edit" }));
  return { user, box: () => screen.getByRole("textbox", { name: "Project instructions, markdown" }) };
};

afterEach(() => {
  clearQueryCache();
  vi.restoreAllMocks();
});

describe("InstructionsTab", () => {
  it("takes newer text while clean and stays saved", async () => {
    stubApi({});
    const { user, box } = await renderTab();
    await user.click(screen.getByRole("button", { name: "Claude edited" }));
    expect(box()).toHaveValue("Open with a number.");
    expect(screen.getByRole("button", { name: "Saved" })).toBeDisabled();
  });

  it("keeps unsaved edits when newer text arrives, says so, and saves the edits as they are", async () => {
    const api = stubApi({
      "PATCH /projects/p1": { project: { ...project, customInstructions: "Open with a question. Fast.", updatedAt: "2026-03-01T00:00:00Z" }, setup: { done: 1, total: 1, items: [] } },
    });
    const { user, box } = await renderTab();
    await user.type(box(), " Fast.");
    await user.click(screen.getByRole("button", { name: "Claude edited" }));
    expect(box()).toHaveValue("Open with a question. Fast.");
    expect(screen.getByText(/changed meanwhile/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save instructions" }));
    expect(await screen.findByText("Instructions saved")).toBeInTheDocument();
    expect(api.writes().map((c) => c.body)).toEqual([{ customInstructions: "Open with a question. Fast." }]);
    expect(screen.getByRole("button", { name: "Saved" })).toBeDisabled();
  });
});
