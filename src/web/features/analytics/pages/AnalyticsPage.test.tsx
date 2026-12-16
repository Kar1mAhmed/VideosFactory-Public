/// <reference types="@testing-library/jest-dom/vitest" />
// The Analytics page's "Mine only": the numbers, filters and channel problems of the person's own projects, remembered for the tab.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { StatsChannelView, StatsReport, StatsRowView } from "../../../../../shared/contracts/analytics";
import type { ProjectListItem } from "../../../../../shared/contracts/projects";
import type * as ProjectsFeature from "../../projects";
import { clearQueryCache } from "../../../lib/query";
import type * as Api from "../api";
import { AnalyticsPage } from "./AnalyticsPage";

vi.mock("../../auth", () => ({ useAuth: () => ({ user: { id: "u1", name: "Ada", email: "a@x", role: "admin" } }) }));

const project = (id: string, name: string, ownerId: string) => ({ id, slug: id, name, ownerId }) as ProjectListItem;

vi.mock("../../projects", async (orig) => ({
  ...(await orig<typeof ProjectsFeature>()),
  listProjects: vi.fn(async () => [project("p1", "Ants", "u2"), project("p2", "Bees", "u1")]),
}));

const row = (projectId: string, projectName: string, title: string, views: number) =>
  ({
    publicationId: `pub-${projectId}`,
    videoId: `v-${projectId}`,
    platform: "youtube",
    title,
    projectId,
    projectName,
    accountName: `${projectName} channel`,
    hasPoster: false,
    postedAt: "2026-01-01T00:00:00Z",
    url: null,
    privacy: "public",
    missingSince: null,
    views,
  }) as StatsRowView;

const channel = (projectId: string, projectName: string) =>
  ({ id: `c-${projectId}`, name: `${projectName} channel`, projectId, projectName, syncedAt: null, error: `${projectName} read failed` }) as StatsChannelView;

vi.mock("../api", async (orig) => ({
  ...(await orig<typeof Api>()),
  getStatsReport: vi.fn(async (): Promise<StatsReport> => ({
    days: 60,
    series: [],
    rows: [row("p1", "Ants", "Ant video", 900), row("p2", "Bees", "Bee video", 100)],
    channels: [channel("p1", "Ants"), channel("p2", "Bees")],
  })),
  refreshStats: vi.fn(async () => ({ channels: 0, skipped: 0, videos: 0, errors: [] })),
}));

function Where() {
  const loc = useLocation();
  return <output aria-label="URL">{loc.search}</output>;
}

const renderAt = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <AnalyticsPage />
      <Where />
    </MemoryRouter>,
  );

afterEach(() => {
  clearQueryCache();
  sessionStorage.clear();
});

describe("AnalyticsPage", () => {
  it("Mine only keeps the videos, projects and channel problems to the person's own, until turned off", async () => {
    const user = userEvent.setup();
    const first = renderAt("/analytics");
    expect(await screen.findAllByText("Ant video")).not.toHaveLength(0);
    expect(await screen.findByRole("option", { name: "Ants" })).toBeInTheDocument();

    await user.click(screen.getByRole("switch", { name: "Mine only" }));
    expect(screen.queryByText("Ant video")).not.toBeInTheDocument();
    expect(screen.getAllByText("Bee video")).not.toHaveLength(0);
    expect(screen.queryByRole("option", { name: "Ants" })).not.toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Ants channel" })).not.toBeInTheDocument();
    expect(screen.queryByText("Ants read failed")).not.toBeInTheDocument();
    expect(screen.getByText("Bees read failed", { exact: false })).toBeInTheDocument();
    first.unmount();

    renderAt("/analytics");
    expect(await screen.findAllByText("Bee video")).not.toHaveLength(0);
    expect(screen.getByRole("switch", { name: "Mine only" })).toBeChecked();
    expect(screen.getByLabelText("URL")).toHaveTextContent("mine=1");
    expect(screen.queryByText("Ant video")).not.toBeInTheDocument();

    await user.click(screen.getByRole("switch", { name: "Mine only" }));
    expect(screen.getAllByText("Ant video")).not.toHaveLength(0);
    expect(screen.getByLabelText("URL")).not.toHaveTextContent("mine");
  });
});
