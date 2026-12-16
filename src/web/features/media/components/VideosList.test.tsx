/// <reference types="@testing-library/jest-dom/vitest" />
// The videos list: the status filter in the URL, "Mine only" (remembered for the tab), and a status change that shows before the server answers and rolls back when refused.
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { VideoWithPublishState } from "../../../../../shared/contracts/media";
import { clearQueryCache } from "../../../lib/query";
import { ConfirmProvider, ToastProvider } from "../../../ui";
import { reply, stubApi } from "../../../../../tests/ui/fetch-stub";
import { VideosList } from "./VideosList";

vi.mock("../../auth", () => ({ useAuth: () => ({ user: { id: "u1", name: "Ada", email: "a@x", role: "admin" } }), useIsCreator: () => false }));

const video = (id: string, patch: Partial<VideoWithPublishState>): VideoWithPublishState => ({
  id,
  projectId: "p1",
  projectName: "Curious science",
  title: `Video ${id}`,
  description: "",
  script: "",
  status: "review",
  durationMs: 30000,
  width: 1080,
  height: 1920,
  fps: 30,
  hasFile: true,
  hasPoster: false,
  size: 1000,
  voiceoverId: null,
  scriptId: null,
  styleName: "",
  styleVersion: null,
  sounds: [],
  images: [],
  captions: {},
  notes: "",
  sourceId: "src_1",
  sourceVersion: 1,
  fileRemovedAt: null,
  fileRemovedReason: null,
  hasPreview: false,
  createdByName: null,
  createdByAvatarUrl: null,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
  platforms: [],
  publications: [],
  ...patch,
});

const VIDEOS = [video("a", { title: "Cable cars" }), video("b", { title: "Night trains", status: "approved" })];

function Where() {
  const loc = useLocation();
  return <output data-testid="where">{loc.search}</output>;
}

const renderAt = (url: string) =>
  render(
    <ToastProvider>
      <ConfirmProvider>
        <MemoryRouter initialEntries={[url]}>
          <VideosList />
          <Where />
        </MemoryRouter>
      </ConfirmProvider>
    </ToastProvider>,
  );

describe("VideosList", () => {
  afterEach(() => {
    clearQueryCache();
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it("filters by status through the URL", async () => {
    stubApi({ "GET /videos": { videos: VIDEOS } });
    const user = userEvent.setup();
    renderAt("/videos");
    await screen.findByText("Cable cars");
    await user.click(screen.getByRole("tab", { name: /Approved/ }));
    expect(screen.getByTestId("where")).toHaveTextContent("?status=approved");
    expect(screen.queryByText("Cable cars")).toBeNull();
    expect(screen.getByText("Night trains")).toBeInTheDocument();
  });

  it("Mine only shows the videos of the person's own projects and stays on when the page opens again", async () => {
    const mixed = [video("a", { title: "Cable cars" }), video("c", { title: "Rain forests", projectId: "p2", projectName: "Green world" })];
    stubApi({
      "GET /videos": { videos: mixed },
      "GET /projects": {
        projects: [
          { id: "p1", ownerId: "u1" },
          { id: "p2", ownerId: "u2" },
        ],
      },
    });
    const user = userEvent.setup();
    const first = renderAt("/videos");
    await screen.findByText("Rain forests");
    await user.click(screen.getByRole("switch", { name: "Mine only" }));
    expect(screen.getByTestId("where")).toHaveTextContent("?mine=1");
    await waitFor(() => expect(screen.queryByText("Rain forests")).toBeNull());
    expect(screen.getByText("Cable cars")).toBeInTheDocument();
    first.unmount();

    renderAt("/videos");
    await screen.findByText("Cable cars");
    expect(screen.getByRole("switch", { name: "Mine only" })).toBeChecked();
    expect(screen.getByTestId("where")).toHaveTextContent("?mine=1");
    expect(screen.queryByText("Rain forests")).toBeNull();
  });

  /** The server, with the status change held open until the test answers it. */
  function heldServer() {
    let answer: (r: Response) => void = () => {};
    const api = stubApi({
      "GET /videos": { videos: VIDEOS },
      "GET /videos/a": { video: VIDEOS[0] },
      "GET /videos/a/checks": { checks: [] },
      "PATCH /videos/a": () => new Promise<Response>((resolve) => (answer = resolve)),
    });
    return { api, answer: (r: Response) => answer(r) };
  }

  const openAndApprove = async () => {
    const user = userEvent.setup();
    renderAt("/videos?video=a");
    const dialog = await screen.findByRole("dialog", { name: "Cable cars" });
    const status = within(dialog).getByRole("tablist", { name: "Status" });
    await user.click(within(status).getByRole("tab", { name: "Approved" }));
    return status;
  };

  it("opens the video from the URL and shows a status change before the server answers", async () => {
    const server = heldServer();
    const status = await openAndApprove();
    // The server has not answered yet: the change already shows.
    await waitFor(() => expect(within(status).getByRole("tab", { name: "Approved" })).toHaveAttribute("aria-selected", "true"));
    expect(server.api.writes()).toEqual([{ method: "PATCH", path: "/videos/a", body: { status: "approved" } }]);
    server.answer(reply(200, { video: { ...VIDEOS[0], status: "approved" } }));
    expect(await screen.findByText("Marked as approved")).toBeInTheDocument();
    expect(within(status).getByRole("tab", { name: "Approved" })).toHaveAttribute("aria-selected", "true");
  });

  it("puts the old status back with the server's message when it refuses", async () => {
    const server = heldServer();
    const status = await openAndApprove();
    await waitFor(() => expect(within(status).getByRole("tab", { name: "Approved" })).toHaveAttribute("aria-selected", "true"));
    server.answer(reply(403, { error: "Only an admin can approve videos." }));
    expect(await screen.findByText("Only an admin can approve videos.")).toBeInTheDocument();
    await waitFor(() => expect(within(status).getByRole("tab", { name: "In review" })).toHaveAttribute("aria-selected", "true"));
  });
});
