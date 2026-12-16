/// <reference types="@testing-library/jest-dom/vitest" />
// The Channel health page: the worst channel first with its reason, a row opens the channel, and an
// admin's strike is sent as entered and the row shows what the server answered. A member sees no forms.
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SessionUserView } from "../../../../../shared/contracts/auth";
import type { ChannelHealthView } from "../../../../../shared/contracts/publishing";
import { stubApi } from "../../../../../tests/ui/fetch-stub";
import { clearQueryCache } from "../../../lib/query";
import { ConfirmProvider, ToastProvider } from "../../../ui";
import { AuthContext } from "../../auth";
import { ChannelHealthPage } from "./ChannelHealthPage";

const admin: SessionUserView = {
  id: "u1",
  email: "ada@example.com",
  name: "Ada Admin",
  role: "admin",
  kind: "team",
  is_active: 1,
  has_password: 1,
  created_at: "2026-01-01T00:00:00Z",
  theme: "system",
  avatarUrl: null,
  claudeAccess: true,
};
const member: SessionUserView = { ...admin, id: "u2", name: "Mo Member", role: "member" };

const channel = (over: Partial<ChannelHealthView>): ChannelHealthView => ({
  accountId: "soc_yt",
  projectId: "p1",
  projectName: "Curious science",
  platform: "youtube",
  displayName: "Cats YT",
  connection: "connected",
  status: "green",
  reasons: ["No strikes, pace within limits, scripts varied."],
  statusSince: null,
  monetization: { payout: "program", state: "monetized", note: "", setBy: "Ada Admin", setAt: "2026-12-01T00:00:00Z" },
  pace: { uploads24h: 1, uploads7d: 5, dailyLimit: 2, weeklyLimit: 14, ownLimit: false },
  originality: { videos: 5, averageOverlap: 0.12 },
  warnShare: { published: 5, warned: 0 },
  incidents: [],
  ...over,
});

const green = channel({});
const red = channel({
  accountId: "soc_tt",
  platform: "tiktok",
  displayName: "Cats TT",
  status: "red",
  reasons: ["Scripts overlap 70% on average: this reads as a template (inauthentic content)."],
  monetization: { payout: "reach_only", state: "unknown", note: "", setBy: "", setAt: null },
});

const renderAs = (user: SessionUserView) =>
  render(
    <AuthContext.Provider value={{ user, refresh: vi.fn(async () => {}) }}>
      <ToastProvider>
        <ConfirmProvider>
          <MemoryRouter initialEntries={["/publishing/health"]}>
            <ChannelHealthPage />
          </MemoryRouter>
        </ConfirmProvider>
      </ToastProvider>
    </AuthContext.Provider>,
  );

afterEach(() => {
  clearQueryCache();
  vi.restoreAllMocks();
});

describe("ChannelHealthPage", () => {
  it("lists the red channel first with its reason, and records an admin's strike", async () => {
    const struck = channel({
      status: "red",
      reasons: ["1 active strike: another one can close the channel."],
      incidents: [
        {
          id: "inc_1",
          accountId: "soc_yt",
          kind: "strike",
          happenedOn: "2026-12-10",
          note: "Spam",
          createdBy: "Ada Admin",
          createdAt: "2026-12-12T00:00:00Z",
          resolvedAt: null,
          resolvedBy: null,
          active: true,
        },
      ],
    });
    const api = stubApi({
      "GET /projects": { projects: [] },
      "GET /channel-health": { channels: [green, red] },
      "POST /channel-health/soc_yt/incidents": { channel: struck },
    });
    const user = userEvent.setup();
    renderAs(admin);

    const rows = await screen.findAllByRole("row");
    expect(rows[1]).toHaveTextContent("Cats TT");
    expect(rows[1]).toHaveTextContent("At risk");
    expect(rows[1]).toHaveTextContent("Scripts overlap 70%");
    expect(rows[1]).toHaveTextContent("Reach only");
    expect(rows[2]).toHaveTextContent("In YPP · Partner Program");

    await user.click(screen.getByRole("button", { name: /Cats YT/ }));
    const dialog = await screen.findByRole("dialog", { name: "YouTube · Cats YT" });
    await user.clear(within(dialog).getByLabelText("Date on the notice"));
    await user.type(within(dialog).getByLabelText("Date on the notice"), "2026-12-10");
    await user.type(within(dialog).getByLabelText("What the notice says"), "Spam");
    await user.click(within(dialog).getByRole("button", { name: "Record" }));

    expect(api.writes()).toEqual([
      { method: "POST", path: "/channel-health/soc_yt/incidents", body: { kind: "strike", happenedOn: "2026-12-10", note: "Spam" } },
    ]);
    expect(await within(dialog).findByText("1 active strike: another one can close the channel.")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Resolve" })).toBeInTheDocument();
  });

  it("shows a member the facts without the forms", async () => {
    stubApi({ "GET /projects": { projects: [] }, "GET /channel-health": { channels: [green] } });
    const user = userEvent.setup();
    renderAs(member);
    await user.click(await screen.findByRole("button", { name: /Cats YT/ }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("In YPP")).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Record" })).toBeNull();
    expect(within(dialog).queryByLabelText("Uploads a day")).toBeNull();
  });
});
