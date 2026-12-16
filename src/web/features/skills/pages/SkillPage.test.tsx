/// <reference types="@testing-library/jest-dom/vitest" />
// One skill's editor: a version saved elsewhere replaces the text only while nothing is unsaved; with
// edits in progress they stay, a notice says so, and Save sends the version the edits started from (B3).
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SkillResponse, SkillView } from "../../../../../shared/contracts/skills";
import { reply, stubApi } from "../../../../../tests/ui/fetch-stub";
import { clearQueryCache, setQueryData } from "../../../lib/query";
import { ConfirmProvider, ToastProvider } from "../../../ui";
import { skillKey } from "../api";
import { SkillPage } from "./SkillPage";

const skill = (over: Partial<SkillView> = {}): SkillView => ({
  id: "sk1",
  slug: "motion",
  name: "Motion craft",
  description: "Pacing and easing",
  isEnabled: true,
  sortOrder: 1,
  currentVersion: 1,
  version: 1,
  body: "Ease out.",
  versions: [],
  ...over,
});

const renderPage = () =>
  render(
    <ToastProvider>
      <ConfirmProvider>
        <MemoryRouter initialEntries={["/skills/sk1"]}>
          <Routes>
            <Route path="/skills/:id" element={<SkillPage />} />
          </Routes>
        </MemoryRouter>
      </ConfirmProvider>
    </ToastProvider>,
  );

/** Stands in for a refetch (focus, another tab) bringing version 2, saved by Claude. */
const newerArrives = () =>
  act(() => setQueryData<SkillResponse>(skillKey("sk1"), { skill: skill({ currentVersion: 2, version: 2, body: "Ease in and out." }) }));

afterEach(() => {
  clearQueryCache();
  vi.restoreAllMocks();
});

describe("SkillPage", () => {
  it("takes a newer version while nothing is unsaved", async () => {
    stubApi({ "GET /skills/sk1": { skill: skill() } });
    renderPage();
    expect(await screen.findByText("Ease out.")).toBeInTheDocument();
    newerArrives();
    expect(await screen.findByText("Ease in and out.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Saved" })).toBeDisabled();
  });

  it("keeps the edits when a newer version arrives, says so, and Save sends the version they started from", async () => {
    const api = stubApi({
      "GET /skills/sk1": { skill: skill() },
      "PUT /skills/sk1": () => reply(409, { error: "Someone saved version 2 meanwhile. Load it and apply your change again." }),
    });
    const user = userEvent.setup();
    renderPage();
    const name = await screen.findByRole("textbox", { name: "Name" });
    await user.clear(name);
    await user.type(name, "Motion");
    newerArrives();

    expect(await screen.findByText(/Version 2 was saved meanwhile/)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue("Motion");
    // The text shown is still the one the edits started from.
    expect(screen.getByText("Ease out.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/Someone saved version 2 meanwhile/)).toBeInTheDocument();
    expect(api.to("PUT /skills/sk1").map((c) => c.body)).toEqual([{ name: "Motion", note: "", baseVersion: 1 }]);
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue("Motion");

    await user.click(screen.getByRole("button", { name: "Load it and drop my edits" }));
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue("Motion craft");
    expect(screen.getByText("Ease in and out.")).toBeInTheDocument();
  });
});
