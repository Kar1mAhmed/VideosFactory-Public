/// <reference types="@testing-library/jest-dom/vitest" />
// A project's status menu: the new status at once, the old one back when the save fails.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ProjectDetailView, ProjectSavedView, ProjectView } from "../../../../../shared/contracts/projects";
import type * as Api from "../api";
import { clearQueryCache, setQueryData, useQuery } from "../../../lib/query";
import { ToastProvider } from "../../../ui";
import { updateProject } from "../api";
import { StatusMenu } from "./StatusMenu";

vi.mock("../api", async (orig) => ({ ...(await orig<typeof Api>()), updateProject: vi.fn() }));

const KEY = "/projects/p1";
const project = { id: "p1", name: "Ants", status: "active" } as ProjectView;
const detail = { project, setup: { done: 1, total: 2, items: [] }, scriptsToReview: 0, style: null } as ProjectDetailView;

/** The menu as the project page shows it: reading the project from the cache. */
function Page() {
  const q = useQuery<ProjectDetailView>(KEY, async () => detail, { staleTime: 60_000 });
  return q.data ? <StatusMenu pageKey={KEY} project={q.data.project} /> : null;
}

afterEach(() => clearQueryCache());

describe("StatusMenu", () => {
  it("shows the new status at once and keeps it when the save works", async () => {
    const user = userEvent.setup();
    let finish: (v: ProjectSavedView) => void = () => {};
    vi.mocked(updateProject).mockImplementation(() => new Promise<ProjectSavedView>((r) => (finish = r)));
    setQueryData(KEY, detail);
    render(
      <ToastProvider>
        <Page />
      </ToastProvider>,
    );
    await user.click(screen.getByRole("button", { name: /Status: Active/ }));
    await user.click(screen.getByRole("menuitem", { name: /Paused/ }));
    expect(screen.getByRole("button", { name: /Status: Paused/ })).toBeInTheDocument();
    finish({ project: { ...project, status: "paused" }, setup: detail.setup });
    expect(await screen.findByText("Status: paused")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Status: Paused/ })).toBeInTheDocument();
  });

  it("puts the old status back, with the server's message, when the save fails", async () => {
    const user = userEvent.setup();
    vi.mocked(updateProject).mockRejectedValue(new Error("Only active members can change this."));
    setQueryData(KEY, detail);
    render(
      <ToastProvider>
        <Page />
      </ToastProvider>,
    );
    await user.click(screen.getByRole("button", { name: /Status: Active/ }));
    await user.click(screen.getByRole("menuitem", { name: /Draft/ }));
    expect(await screen.findByText("Only active members can change this.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Status: Active/ })).toBeInTheDocument();
  });
});
