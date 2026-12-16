/// <reference types="@testing-library/jest-dom/vitest" />
// The Publishing page's URL round trips: ?send=<video> opens the send dialog with its channels even
// when the channels load after the videos, and a sign-in's return notice is shown and dismissed
// without touching the rest of the URL.
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { VideoWithPublishState } from "../../../../../shared/contracts/media";
import type { SocialAccountView, SocialAccountsResponse } from "../../../../../shared/contracts/publishing";
import { stubApi } from "../../../../../tests/ui/fetch-stub";
import { clearQueryCache } from "../../../lib/query";
import { ConfirmProvider, ToastProvider } from "../../../ui";
import { PublishingPage } from "./PublishingPage";

const video: VideoWithPublishState = {
  id: "v1",
  projectId: "p1",
  projectName: "Curious science",
  title: "Why cats purr",
  description: "",
  script: "",
  status: "approved",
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
};

const account: SocialAccountView = {
  id: "acc_tt",
  projectId: "p1",
  projectName: "Curious science",
  platform: "tiktok",
  displayName: "Cats TT",
  platformAccountId: "tt1",
  scope: "",
  status: "connected",
  errorMessage: "",
  connectedAt: null,
  connectedBy: "",
  canRefresh: true,
  tokenExpiresAt: null,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};
const accounts: SocialAccountsResponse = { accounts: [account], googleReady: true, oauthReady: { facebook: true, instagram: true, tiktok: true } };

function Where() {
  return <output data-testid="url">{useLocation().search}</output>;
}

const renderAt = (url: string) =>
  render(
    <ToastProvider>
      <ConfirmProvider>
        <MemoryRouter initialEntries={[url]}>
          <PublishingPage />
          <Where />
        </MemoryRouter>
      </ConfirmProvider>
    </ToastProvider>,
  );

afterEach(() => {
  clearQueryCache();
  vi.restoreAllMocks();
});

describe("PublishingPage", () => {
  it("opens ?send= with the channels, even when they arrive after the videos", async () => {
    let videosDone = false;
    let releaseAccounts: () => void = () => {};
    const accountsHeld = new Promise<void>((r) => (releaseAccounts = r));
    stubApi({
      "GET /videos": () => {
        videosDone = true;
        return { videos: [video] };
      },
      "GET /social-accounts": async () => {
        await accountsHeld;
        return accounts;
      },
      "GET /projects": { projects: [] },
      "GET /videos/v1/checks": { checks: [] },
    });
    renderAt("/publishing?view=ready&send=v1");
    await waitFor(() => expect(videosDone).toBe(true));
    // The videos are in; the channels are not yet: no dialog with an empty channel list.
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole("dialog")).toBeNull();

    releaseAccounts();
    const dialog = await screen.findByRole("dialog", { name: "Why cats purr" });
    expect(within(dialog).getByRole("checkbox", { name: /Cats TT/ })).toBeChecked();
    expect(within(dialog).getByText("Will upload to 1 channel.")).toBeInTheDocument();
    expect(within(dialog).queryByText("Pick at least one channel.")).toBeNull();
    expect(within(dialog).getByRole("button", { name: "Post now" })).toBeEnabled();
    await waitFor(() => expect(screen.getByTestId("url")).not.toHaveTextContent("send="));
  });

  it("shows what a sign-in came back with, and Dismiss removes only those parameters", async () => {
    stubApi({ "GET /videos": { videos: [] }, "GET /social-accounts": accounts, "GET /projects": { projects: [] } });
    const user = userEvent.setup();
    renderAt("/publishing?view=channels&project=p1&connected=youtube&channel=Our%20channel&warn=analytics");

    expect(screen.getByText("Our channel (YouTube) connected. Its token now renews automatically.")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(/permission was unticked/);
    await user.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText(/connected\. Its token/)).toBeNull();
    expect(screen.queryByText(/permission was unticked/)).toBeNull();
    expect(screen.getByTestId("url")).toHaveTextContent(/^\?view=channels&project=p1$/);
  });

  it("shows a sign-in that failed", async () => {
    stubApi({ "GET /videos": { videos: [] }, "GET /social-accounts": accounts, "GET /projects": { projects: [] } });
    const user = userEvent.setup();
    renderAt("/publishing?project=p1&oauth_error=Access%20denied");

    expect(screen.getByRole("alert")).toHaveTextContent("Could not connect: Access denied");
    await user.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.getByTestId("url")).toHaveTextContent(/^\?project=p1$/);
  });
});
