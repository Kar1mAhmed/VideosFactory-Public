/// <reference types="@testing-library/jest-dom/vitest" />
// A project's settings form: saved only when changed, sending only what changed.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ProjectSavedView, ProjectView } from "../../../../../shared/contracts/projects";
import { clearQueryCache } from "../../../lib/query";
import { ToastProvider } from "../../../ui";
import type * as Team from "../../team";
import type * as Api from "../api";
import { updateProject } from "../api";
import { SettingsForm } from "./SettingsForm";

vi.mock("../api", async (orig) => ({
  ...(await orig<typeof Api>()),
  updateProject: vi.fn(),
}));
vi.mock("../../team", async (orig) => ({
  ...(await orig<typeof Team>()),
  listTeam: vi.fn(async () => ({ users: [] })),
}));

const project = {
  id: "p1",
  name: "Ants",
  description: "",
  language: "en",
  status: "active",
  color: "lilac",
  ownerId: null,
  updatedAt: "2026-01-01T00:00:00Z",
  settings: { videoLengthSec: 60, postsPerDay: 1, youtubeCategory: "22", concept: "", pillars: [], audience: "", tone: "" },
} as unknown as ProjectView;

afterEach(() => clearQueryCache());

describe("SettingsForm", () => {
  it("is saved only when changed, sends only what changed, and submits with Enter", async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    vi.mocked(updateProject).mockImplementation(async (_id, input) => ({ project: { ...project, ...input, updatedAt: "2026-01-02T00:00:00Z" }, setup: { done: 1, total: 1, items: [] } }) as ProjectSavedView);
    render(
      <ToastProvider>
        <SettingsForm project={project} onSaved={onSaved} />
      </ToastProvider>,
    );
    expect(screen.getByRole("button", { name: "Save settings" })).toBeDisabled();
    const name = screen.getByRole("textbox", { name: "Name" });
    await user.clear(name);
    await user.type(name, "Bees{Enter}");
    expect(updateProject).toHaveBeenCalledTimes(1);
    expect(updateProject).toHaveBeenCalledWith("p1", { name: "Bees" });
    expect(await screen.findByText("Settings saved")).toBeInTheDocument();
    expect(onSaved).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Save settings" })).toBeDisabled();
  });

  it("shows Visuals as Claude decides when unset, explains the choice, and sends only that setting", async () => {
    const user = userEvent.setup();
    vi.mocked(updateProject).mockReset();
    vi.mocked(updateProject).mockImplementation(async () => ({ project, setup: { done: 1, total: 1, items: [] } }) as ProjectSavedView);
    render(
      <ToastProvider>
        <SettingsForm project={project} onSaved={vi.fn()} />
      </ToastProvider>,
    );
    const visuals = screen.getByRole("combobox", { name: "Visuals" });
    expect(visuals).toHaveValue("auto");
    await user.selectOptions(visuals, "code");
    expect(screen.getByText(/Everything is drawn and animated in Remotion/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save settings" }));
    expect(updateProject).toHaveBeenCalledWith("p1", { settings: { visuals: "code" } });
  });
});
