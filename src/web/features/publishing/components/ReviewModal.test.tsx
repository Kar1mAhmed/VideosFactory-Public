/// <reference types="@testing-library/jest-dom/vitest" />
// The review and send dialog: what approving and scheduling sends (only ticked, unblocked channels),
// what stops a send before any request (caption errors, an empty time, a post due within minutes
// that is not confirmed, a TikTok post with no audience chosen), a post due now uploading right
// away, and TikTok's own settings (the account it posts as, the audience, interactions,
// commercial content and TikTok's terms beside the button).
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { VideoWithPublishState } from "../../../../../shared/contracts/media";
import type { SocialAccountView } from "../../../../../shared/contracts/publishing";
import { reply, stubApi } from "../../../../../tests/ui/fetch-stub";
import { teamInputValue } from "../../../lib/format";
import { clearQueryCache } from "../../../lib/query";
import { ConfirmProvider, ToastProvider } from "../../../ui";
import { ReviewModal } from "./ReviewModal";

const video = (patch: Partial<VideoWithPublishState> = {}): VideoWithPublishState => ({
  id: "v1",
  projectId: "p1",
  projectName: "Curious science",
  title: "Why cats purr",
  description: "",
  script: "",
  status: "review",
  durationMs: 30000,
  width: 1080,
  height: 1920,
  fps: 30,
  hasFile: false,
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
  // Already live on the YouTube channel: that channel cannot be sent to again.
  platforms: [
    {
      platform: "youtube",
      state: "posted",
      channels: [
        {
          accountId: "acc_yt",
          accountName: "Cats YT",
          state: "posted",
          publicationId: "pub0",
          manualId: null,
          url: null,
          at: "2026-01-02T00:00:00Z",
          error: "",
          views: 10,
          privacy: "public",
          retryCount: 0,
        },
      ],
    },
  ],
  publications: [],
  ...patch,
});

const account = (id: string, platform: SocialAccountView["platform"], displayName: string, projectId = "p1"): SocialAccountView => ({
  id,
  projectId,
  projectName: projectId === "p1" ? "Curious science" : "Other channel",
  platform,
  displayName,
  platformAccountId: id,
  scope: "",
  status: "connected",
  errorMessage: "",
  connectedAt: null,
  connectedBy: "",
  canRefresh: true,
  tokenExpiresAt: null,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
});

const ACCOUNTS = [account("acc_yt", "youtube", "Cats YT"), account("acc_tt", "tiktok", "Cats TT"), account("acc_ig", "instagram", "Elsewhere IG", "p2")];

const renderModal = (v = video(), onClose = vi.fn()) => {
  render(
    <ToastProvider>
      <ConfirmProvider>
        <MemoryRouter>
          <ReviewModal video={v} accounts={ACCOUNTS} onClose={onClose} />
        </MemoryRouter>
      </ConfirmProvider>
    </ToastProvider>,
  );
  return onClose;
};

const CREATOR = {
  nickname: "Cats on TikTok",
  username: "catsTT",
  avatarUrl: "",
  privacyOptions: ["PUBLIC_TO_EVERYONE", "FOLLOWER_OF_CREATOR", "SELF_ONLY"],
  commentDisabled: false,
  duetDisabled: true,
  stitchDisabled: false,
  maxDurationSec: 600,
};
const CREATOR_ROUTE = { "GET /social-accounts/acc_tt/tiktok-creator": { creator: CREATOR } };

/** A channel posts now unless "Schedule" is picked. */
const scheduleLater = async (user: ReturnType<typeof userEvent.setup>) => user.click(await screen.findByRole("radio", { name: "Schedule" }));
const DATE_FIELD = "Date and time to post to Cats TT";

/** TikTok has no default audience: the person picks one. */
const chooseAudience = async (user: ReturnType<typeof userEvent.setup>, label = "Everyone") =>
  user.selectOptions(await screen.findByLabelText("Who can see this video"), label);

const routes = () =>
  stubApi({
    ...CREATOR_ROUTE,
    "GET /videos/v1/checks": { checks: [] },
    "PATCH /videos/v1": (c: { body: unknown }) => ({ video: { ...video(), ...(c.body as object) } }),
    "POST /publications": { publications: [] },
  });

afterEach(() => {
  clearQueryCache();
  vi.restoreAllMocks();
});

describe("ReviewModal", () => {
  it("approves, then schedules only the ticked, unblocked channels of the video's project", async () => {
    const api = routes();
    const user = userEvent.setup();
    const onClose = renderModal();

    await chooseAudience(user);
    await scheduleLater(user);
    await user.click(await screen.findByRole("button", { name: "Approve and schedule" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledWith(true));
    const writes = api.writes();
    expect(writes.map((c) => `${c.method} ${c.path}`)).toEqual(["PATCH /videos/v1", "POST /publications"]);
    expect(writes[0].body).toEqual({ status: "approved" });
    const sent = writes[1].body as { videoId: string; platforms: { platform: string; accountId: string; scheduledFor: string }[] };
    expect(sent.videoId).toBe("v1");
    expect(sent.platforms).toEqual([
      {
        platform: "tiktok",
        accountId: "acc_tt",
        scheduledFor: expect.any(String),
        // Every interaction stays off until ticked.
        tiktok: {
          privacy: "PUBLIC_TO_EVERYONE",
          allowComments: false,
          allowDuet: false,
          allowStitch: false,
          disclose: false,
          yourBrand: false,
          brandedContent: false,
        },
      },
    ]);
    // About an hour ahead, as an ISO time.
    expect(Date.parse(sent.platforms[0].scheduledFor) - Date.now()).toBeGreaterThan(50 * 60_000);
  });

  it("reads the time picked as Cairo time and says so beside the field", async () => {
    const api = routes();
    const user = userEvent.setup();
    const onClose = renderModal();

    await scheduleLater(user);
    const field = await screen.findByLabelText(DATE_FIELD);
    expect(field.parentElement).toHaveTextContent("Cairo time (Egypt)");
    fireEvent.change(field, { target: { value: "2030-01-15T17:30" } });
    await chooseAudience(user);
    await user.click(screen.getByRole("button", { name: "Approve and schedule" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledWith(true));
    const sent = api.writes()[1].body as { platforms: { scheduledFor: string }[] };
    // 17:30 in Cairo in winter (UTC+2), whatever zone the browser is in.
    expect(sent.platforms[0].scheduledFor).toBe("2030-01-15T15:30:00.000Z");
  });

  it("refuses to send while a picked platform's caption has an error", async () => {
    const api = routes();
    const user = userEvent.setup();
    renderModal(video({ captions: { tiktok: { title: "", text: "a".repeat(2300), hashtags: [] } } }));

    await user.click(await screen.findByRole("button", { name: "Approve and post now" }));
    expect(await screen.findByText(/^Fix the captions first: TikTok:/)).toBeInTheDocument();
    expect(api.writes()).toEqual([]);
  });

  it("says which channel has no date and time, and sends nothing", async () => {
    const api = routes();
    const user = userEvent.setup();
    renderModal();

    await scheduleLater(user);
    fireEvent.change(await screen.findByLabelText(DATE_FIELD), { target: { value: "" } });
    await user.click(screen.getByRole("button", { name: "Approve and schedule" }));
    expect(await screen.findByText("Pick a date and time for Cats TT (TikTok).")).toBeInTheDocument();
    expect(api.writes()).toEqual([]);
  });

  it("asks before a post due within minutes, naming the channel and its platform, and sends nothing on Cancel", async () => {
    const api = routes();
    const user = userEvent.setup();
    renderModal();

    await scheduleLater(user);
    fireEvent.change(await screen.findByLabelText(DATE_FIELD), { target: { value: teamInputValue(new Date(Date.now() + 2 * 60_000)) } });
    await chooseAudience(user);
    await user.click(screen.getByRole("button", { name: "Approve and schedule" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Approve and post now?" });
    expect(dialog).toHaveTextContent('"Why cats purr" goes live on Cats TT (TikTok) within 5 minutes.');
    expect(dialog).not.toHaveTextContent("tiktok ");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(api.writes()).toEqual([]);
  });

  it("posts now by default: asks first, then uploads right away and leaves a later one to the cron", async () => {
    const due = new Date(Date.now() - 30_000).toISOString();
    const later = new Date(Date.now() + 60 * 60_000).toISOString();
    const api = stubApi({
      ...CREATOR_ROUTE,
      "GET /videos/v1/checks": { checks: [] },
      "PATCH /videos/v1": (c: { body: unknown }) => ({ video: { ...video(), ...(c.body as object) } }),
      "POST /publications": {
        publications: [
          { id: "pub_now", scheduledFor: due },
          { id: "pub_later", scheduledFor: later },
        ],
      },
      "POST /publications/pub_now/publish": { publication: { id: "pub_now", status: "posted" } },
    });
    const user = userEvent.setup();
    const onClose = renderModal();

    // Post now is the default: no time to pick.
    expect(screen.queryByLabelText(DATE_FIELD)).not.toBeInTheDocument();
    await chooseAudience(user);
    await user.click(screen.getByRole("button", { name: "Approve and post now" }));
    await user.click(within(await screen.findByRole("alertdialog", { name: "Approve and post now?" })).getByRole("button", { name: "Approve and post now" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledWith(true));
    await waitFor(() => expect(api.writes().map((c) => `${c.method} ${c.path}`)).toContain("POST /publications/pub_now/publish"));
    expect(api.writes().map((c) => `${c.method} ${c.path}`)).toEqual(["PATCH /videos/v1", "POST /publications", "POST /publications/pub_now/publish"]);
  });
  it("shows the TikTok account, starts with no audience and every interaction off, and greys out what the account turned off", async () => {
    routes();
    renderModal();

    expect(await screen.findByText("Cats on TikTok")).toBeInTheDocument();
    expect(screen.getByLabelText("Who can see this video")).toHaveValue("");
    // Only the audiences TikTok allows this account.
    expect(screen.getByRole("option", { name: "Everyone" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Friends" })).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Comment" })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Stitch" })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: /^Duet \(off/ })).toBeDisabled();
    expect(screen.getByText(/By posting to TikTok, you agree to TikTok/)).toHaveTextContent("Music Usage Confirmation");
  });

  it("refuses to send a TikTok post until an audience is chosen", async () => {
    const api = routes();
    const user = userEvent.setup();
    renderModal();

    await screen.findByText("Cats on TikTok");
    await user.click(screen.getByRole("button", { name: "Approve and post now" }));
    expect(await screen.findByText("Cats TT (TikTok): Choose who can see the TikTok post.")).toBeInTheDocument();
    expect(api.writes()).toEqual([]);
  });

  it("sends the person's TikTok choices, and branded content cannot be Only me", async () => {
    const api = routes();
    const user = userEvent.setup();
    const onClose = renderModal();

    await chooseAudience(user, "Followers");
    await user.click(screen.getByRole("checkbox", { name: "Comment" }));
    await user.click(screen.getByRole("switch", { name: "Disclose commercial content" }));
    // Commercial content on with nothing ticked: not sendable yet.
    await user.click(screen.getByRole("button", { name: "Approve and post now" }));
    expect(await screen.findByText(/Commercial content is on/)).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: /^Branded content/ }));
    expect(screen.getByText('Your video will be labelled "Paid partnership".')).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Only me" })).toBeDisabled();
    expect(screen.getByRole("link", { name: "Branded Content Policy" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Approve and post now" }));
    await user.click(within(await screen.findByRole("alertdialog", { name: "Approve and post now?" })).getByRole("button", { name: "Approve and post now" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledWith(true));
    const sent = api.writes()[1].body as { platforms: { tiktok: unknown }[] };
    expect(sent.platforms[0].tiktok).toEqual({
      privacy: "FOLLOWER_OF_CREATOR",
      allowComments: true,
      allowDuet: false,
      allowStitch: false,
      disclose: true,
      yourBrand: false,
      brandedContent: true,
    });
  });

  it("says when TikTok refuses the account, and sends nothing", async () => {
    const api = stubApi({
      "GET /social-accounts/acc_tt/tiktok-creator": reply(502, { error: "TikTok creator info failed (200): spam_risk_too_many_posts" }),
      "GET /videos/v1/checks": { checks: [] },
    });
    const user = userEvent.setup();
    renderModal();

    expect(await screen.findByText(/spam_risk_too_many_posts/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Approve and post now" }));
    expect(await screen.findByText(/^Cats TT \(TikTok\): TikTok:/)).toBeInTheDocument();
    expect(api.writes()).toEqual([]);
  });

  it("says when the video is longer than the TikTok account may post", async () => {
    routes();
    renderModal(video({ durationMs: 700_000 }));

    expect(await screen.findByText("The video is 700 seconds long; this TikTok account can post up to 600 seconds.")).toBeInTheDocument();
  });
});
