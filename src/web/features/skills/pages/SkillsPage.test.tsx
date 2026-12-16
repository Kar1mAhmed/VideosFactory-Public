/// <reference types="@testing-library/jest-dom/vitest" />
// The skills list switch: off at once, back on with a message when the server refuses.
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SkillListItem } from "../../../../../shared/contracts/skills";
import { clearQueryCache } from "../../../lib/query";
import { ConfirmProvider, ToastProvider } from "../../../ui";
import { SkillsPage } from "./SkillsPage";

const skill = (over: Partial<SkillListItem>): SkillListItem => ({
  id: "sk1",
  slug: "motion",
  name: "Motion craft",
  description: "Pacing and easing",
  isEnabled: true,
  sortOrder: 1,
  version: 2,
  updatedAt: "2026-12-01T10:00:00Z",
  words: 1200,
  ...over,
});
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

afterEach(() => {
  clearQueryCache();
  vi.unstubAllGlobals();
});

function setup(save: () => Promise<Response>) {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init?: RequestInit) => (init?.method === "PUT" ? save() : Promise.resolve(json(200, { skills: [skill({})] })))),
  );
  render(
    <MemoryRouter>
      <ToastProvider>
        <ConfirmProvider>
          <SkillsPage />
        </ConfirmProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
  return userEvent.setup();
}

describe("Skills list switch", () => {
  it("switches off at once and switches back on with a message when the server refuses", async () => {
    let refuse: (r: Response) => void = () => {};
    const user = setup(() => new Promise<Response>((r) => (refuse = r)));
    const toggle = await screen.findByRole("switch", { name: "Use Motion craft" });
    expect(toggle).toBeChecked();
    await user.click(toggle);
    // Off before the server has answered.
    expect(toggle).not.toBeChecked();
    await act(async () => refuse(json(403, { error: "Only an admin can change skills." })));
    expect(toggle).toBeChecked();
    expect(screen.getByRole("alert")).toHaveTextContent("Only an admin can change skills.");
  });

  it("keeps the new state and says so when the save works", async () => {
    const user = setup(async () => json(200, { skill: { ...skill({ isEnabled: false }), currentVersion: 2, body: "", versions: [] } }));
    const toggle = await screen.findByRole("switch", { name: "Use Motion craft" });
    await user.click(toggle);
    expect(await screen.findByText("Motion craft switched off")).toBeInTheDocument();
    expect(toggle).not.toBeChecked();
  });
});
