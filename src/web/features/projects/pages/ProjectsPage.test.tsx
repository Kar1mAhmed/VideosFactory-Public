/// <reference types="@testing-library/jest-dom/vitest" />
// The projects list: status filter and search in the URL, "Mine only" remembered for the tab.
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ProjectListItem } from "../../../../../shared/contracts/projects";
import type * as Api from "../api";
import { clearQueryCache } from "../../../lib/query";
import { ProjectsPage } from "./ProjectsPage";

vi.mock("../../auth", () => ({ useAuth: () => ({ user: { id: "u1", name: "Ada", email: "a@x", role: "admin" } }) }));

const project = (id: string, name: string, status: ProjectListItem["status"]): ProjectListItem =>
  ({
    id,
    slug: id,
    name,
    description: "",
    language: "en",
    status,
    color: "lilac",
    ownerId: id === "p2" ? "u1" : null,
    ownerName: null,
    styleName: null,
    styleTokens: null,
    styleCover: null,
    settings: { videoLengthSec: 60, postsPerDay: 1 },
    updatedAt: "2026-01-01T00:00:00Z",
  }) as ProjectListItem;

vi.mock("../api", async (orig) => ({
  ...(await orig<typeof Api>()),
  listProjects: vi.fn(async () => [project("p1", "Ants", "active"), project("p2", "Bees", "draft"), project("p3", "Cats", "paused")]),
}));

function Where() {
  const loc = useLocation();
  return <output aria-label="URL">{loc.search}</output>;
}

const renderAt = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <ProjectsPage />
      <Where />
    </MemoryRouter>,
  );

const names = () =>
  within(screen.getByRole("table"))
    .getAllByRole("link")
    .map((a) => a.textContent);

afterEach(() => {
  clearQueryCache();
  sessionStorage.clear();
});

describe("ProjectsPage", () => {
  it("reads the status filter from the URL", async () => {
    renderAt("/?status=draft");
    expect(await screen.findByRole("link", { name: "Bees" })).toBeInTheDocument();
    expect(names()).toEqual(["Bees"]);
    expect(screen.getByRole("tab", { name: /Draft/ })).toHaveAttribute("aria-selected", "true");
  });

  it("writes the filter and the search into the URL", async () => {
    const user = userEvent.setup();
    renderAt("/");
    await screen.findByRole("link", { name: "Ants" });
    await user.click(screen.getByRole("tab", { name: /Paused/ }));
    expect(screen.getByLabelText("URL")).toHaveTextContent("status=paused");
    expect(names()).toEqual(["Cats"]);
    await user.click(screen.getByRole("tab", { name: /All/ }));
    await user.type(screen.getByRole("searchbox", { name: "Search projects" }), "bee");
    expect(await screen.findByText("q=bee", { exact: false })).toBeInTheDocument();
    expect(names()).toEqual(["Bees"]);
  });

  it("Mine only stays on every time the page opens until it is turned off", async () => {
    const user = userEvent.setup();
    const first = renderAt("/");
    await screen.findByRole("link", { name: "Ants" });
    await user.click(screen.getByRole("switch", { name: "Mine only" }));
    expect(names()).toEqual(["Bees"]);
    first.unmount();

    const second = renderAt("/");
    await screen.findByRole("link", { name: "Bees" });
    expect(screen.getByLabelText("URL")).toHaveTextContent("mine=1");
    expect(names()).toEqual(["Bees"]);
    await user.click(screen.getByRole("switch", { name: "Mine only" }));
    second.unmount();

    renderAt("/");
    await screen.findByRole("link", { name: "Ants" });
    expect(names()).toEqual(["Ants", "Bees", "Cats"]);
  });

  it("Clear removes the search, the status and Mine only together, and keeps the sort", async () => {
    const user = userEvent.setup();
    renderAt("/?q=zzz&status=paused&mine=1&sort=name");
    await user.click(await screen.findByRole("button", { name: "Clear search and filters" }));
    expect(screen.getByLabelText("URL")).toHaveTextContent(/^\?sort=name$/);
    expect(names()).toEqual(["Ants", "Bees", "Cats"]);
  });
});
