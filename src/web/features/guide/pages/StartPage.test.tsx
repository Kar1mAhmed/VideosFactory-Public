/// <reference types="@testing-library/jest-dom/vitest" />
// The start guide: it opens at the next step from what the creator already has, any step opens from
// the row of steps (kept in the URL), the prompts carry the project's ID, the Claude steps wait while
// Claude is off, and the card on Projects points at the next step.
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SessionUserView } from "../../../../../shared/contracts/auth";
import type { ProjectListItem } from "../../../../../shared/contracts/projects";
import { stubApi } from "../../../../../tests/ui/fetch-stub";
import { clearQueryCache } from "../../../lib/query";
import { AuthContext } from "../../auth";
import { GuideBanner } from "../components/GuideBanner";
import { StartPage } from "./StartPage";

const me = (patch: Partial<SessionUserView> = {}): SessionUserView => ({
  id: "u1",
  email: "cara@example.com",
  name: "Cara",
  role: "member",
  kind: "creator",
  is_active: 1,
  has_password: 1,
  created_at: "2026-01-01T00:00:00Z",
  theme: "system",
  avatarUrl: null,
  claudeAccess: true,
  ...patch,
});

const project = {
  id: "p1",
  slug: "cara-cats",
  name: "Cara's cats",
  description: "",
  language: "en",
  status: "draft",
  color: "lilac",
  styleId: "sty_1",
  ownerId: "u1",
  ownerName: "Cara",
  styleName: "Soft clay",
  styleVersion: 1,
  styleTokens: null,
  styleCover: null,
  updatedAt: "2026-01-02T00:00:00Z",
} as ProjectListItem;

const SETUP = {
  done: 3,
  total: 9,
  items: [
    { key: "concept", label: "Concept", done: true, hint: "" },
    { key: "audience", label: "Audience", done: false, hint: "" },
    { key: "voice", label: "Voice", done: false, hint: "" },
  ],
};

/** A creator with a Claude token and a project that is a third filled in. */
const routes = (patch: Record<string, unknown> = {}) =>
  stubApi({
    "GET /projects": { projects: [project] },
    "GET /styles": { styles: [] },
    "GET /claude": { mcpUrl: "https://x/mcp", instructions: "", defaultInstructions: "", tokens: [{ id: "tok_1" }] },
    "GET /projects/p1": { setup: SETUP, scriptsToReview: 0, project, style: null },
    "GET /social-accounts?project=p1": { accounts: [], googleReady: true },
    "GET /videos?project=p1": { videos: [] },
    ...patch,
  });

function Where() {
  return <output aria-label="URL">{useLocation().search}</output>;
}

const renderAt = (url: string, user = me(), page = <StartPage />) =>
  render(
    <AuthContext.Provider value={{ user, refresh: async () => {} }}>
      <MemoryRouter initialEntries={[url]}>
        {page}
        <Where />
      </MemoryRouter>
    </AuthContext.Provider>,
  );

afterEach(() => {
  clearQueryCache();
  vi.restoreAllMocks();
});

describe("StartPage", () => {
  it("opens at the next step, with what is done ticked off", async () => {
    routes();
    renderAt("/start");
    expect(await screen.findByRole("heading", { name: "Tell Claude about your channel" })).toBeInTheDocument();
    expect(screen.getByText("3 of 8 steps done")).toBeInTheDocument();
    const steps = screen.getByRole("navigation", { name: "Steps" });
    expect(within(steps).getByRole("button", { name: /Connect Claude, Done/ })).toBeInTheDocument();
    expect(within(steps).getByRole("button", { name: /Tell Claude about your channel, Next/ })).toHaveAttribute("aria-current", "step");
    // How far the setup is, and the ready prompt for it with the project's ID.
    expect(screen.getByText("3 of 9 filled")).toBeInTheDocument();
    expect(screen.getByText(/Still empty: audience, voice/)).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Prompt for Claude" })).toHaveTextContent("Project ID: cara-cats");
  });

  it("opens any step from the row of steps and keeps it in the URL", async () => {
    routes();
    const user = userEvent.setup();
    renderAt("/start");
    await user.click(await screen.findByRole("button", { name: /Make your first video/ }));
    expect(screen.getByLabelText("URL")).toHaveTextContent("step=video");
    expect(screen.getByRole("heading", { name: "Make your first video" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Prompt for Claude" })).toHaveTextContent(
      'Make one complete video for my project "Cara\'s cats". Project ID: cara-cats',
    );
    await user.click(screen.getByRole("button", { name: "Next: Watch and approve" }));
    expect(screen.getByLabelText("URL")).toHaveTextContent("step=review");
    // No video yet: the step says what comes first and opens it.
    await user.click(screen.getByRole("button", { name: "Go to make your first video" }));
    expect(screen.getByLabelText("URL")).toHaveTextContent("step=video");
  });

  it("points the review and publish steps at the video that needs it", async () => {
    routes({
      "GET /videos?project=p1": { videos: [{ id: "vid_1", title: "Why cats purr", status: "review", platforms: [], updatedAt: "2026-01-03T00:00:00Z" }] },
    });
    renderAt("/start?step=review");
    expect(await screen.findByRole("link", { name: "Watch Why cats purr" })).toHaveAttribute("href", "/videos?video=vid_1");
  });

  it("holds the Claude steps while Claude is off for the creator", async () => {
    const api = routes();
    const user = userEvent.setup();
    renderAt("/start", me({ claudeAccess: false }));
    // The next thing they can do is filling in the project, by hand until Claude is on.
    expect(await screen.findByRole("heading", { name: "Tell Claude about your channel" })).toBeInTheDocument();
    expect(screen.getByText(/fill it in yourself on your project's tabs/)).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Prompt for Claude" })).not.toBeInTheDocument();
    expect(api.to("GET /claude")).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: /Connect Claude, Waiting for Claude/ }));
    expect(screen.getByText(/Claude is not on for your account yet/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open the Claude page" })).not.toBeInTheDocument();
  });

  it("celebrates once the first video is out", async () => {
    routes({
      "GET /projects/p1": { setup: { done: 9, total: 9, items: [] }, scriptsToReview: 0, project, style: null },
      "GET /social-accounts?project=p1": { accounts: [{ id: "acc_1", status: "connected" }], googleReady: true },
      "GET /videos?project=p1": {
        videos: [
          { id: "vid_1", title: "Why cats purr", status: "published", platforms: [{ platform: "youtube", state: "posted", channels: [] }], updatedAt: "" },
        ],
      },
    });
    renderAt("/start");
    expect(await screen.findByRole("heading", { name: "You did it!" })).toBeInTheDocument();
    expect(screen.getByText("8 of 8 steps done")).toBeInTheDocument();
  });
});

describe("GuideBanner", () => {
  it("shows the next step on Projects and links to it", async () => {
    routes();
    renderAt("/projects", me(), <GuideBanner />);
    expect(await screen.findByText("Next: Tell Claude about your channel")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Continue" })).toHaveAttribute("href", "/start?step=setup");
  });
});
