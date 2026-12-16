/// <reference types="@testing-library/jest-dom/vitest" />
// The Publishing page's URL (scope and view, old ?tab= links) and how videos are counted per view.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { describe, expect, it } from "vitest";
import type { VideoWithPublishState } from "../../../../shared/contracts/media";
import { usePublishingUrl } from "./hooks";
import { countViews, viewsOf } from "./scope";

function Where() {
  const loc = useLocation();
  return <p data-testid="url">{loc.search}</p>;
}

function UrlProbe() {
  const { view, scope, set } = usePublishingUrl();
  return (
    <>
      <p>
        view={view} project={scope.project} platform={scope.platform} channel={scope.channel}
      </p>
      <button onClick={() => set({ platform: "tiktok", channel_id: "" })}>TikTok</button>
      <button onClick={() => set({ view: "failed" })}>Failed</button>
      <Where />
    </>
  );
}

const at = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <UrlProbe />
    </MemoryRouter>,
  );

describe("usePublishingUrl", () => {
  it("reads the scope and view from a bookmarked URL", () => {
    at("/publishing?view=live&project=p1&platform=youtube&channel_id=acc1");
    expect(screen.getByText("view=live project=p1 platform=youtube channel=acc1")).toBeInTheDocument();
  });

  it("sends old ?tab= links to the matching view and drops the old parameter on the next change", async () => {
    at("/publishing?tab=accounts&project=p1");
    expect(screen.getByText(/view=channels project=p1/)).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "Failed" }));
    expect(screen.getByTestId("url")).toHaveTextContent("?project=p1&view=failed");
  });

  it("changes the scope in the URL and leaves the rest", async () => {
    at("/publishing?view=ready&project=p1&channel_id=acc1");
    await userEvent.setup().click(screen.getByRole("button", { name: "TikTok" }));
    expect(screen.getByTestId("url")).toHaveTextContent("?view=ready&project=p1&platform=tiktok");
  });

  it("ignores a platform it does not know", () => {
    at("/publishing?platform=myspace");
    expect(screen.getByText("view=review project= platform= channel=")).toBeInTheDocument();
  });
});

const channel = (accountId: string, state: "posted" | "scheduled" | "failed" | "none") => ({
  accountId,
  accountName: accountId,
  state,
  publicationId: null,
  manualId: null,
  url: null,
  at: null,
  error: "",
  views: null,
  privacy: null,
  retryCount: 0,
});

const video = (over: Partial<VideoWithPublishState>): VideoWithPublishState =>
  ({
    id: "v",
    projectId: "p1",
    status: "approved",
    platforms: [
      { platform: "youtube", state: "posted", channels: [channel("yt1", "posted")] },
      { platform: "tiktok", state: "failed", channels: [channel("tt1", "failed")] },
    ],
    ...over,
  }) as VideoWithPublishState;

describe("scope rules", () => {
  it("puts a video in each view that its scoped channels call for", () => {
    const v = video({});
    expect(viewsOf(v, { project: "", platform: "", channel: "" })).toMatchObject({ live: true, failed: true, ready: false });
    expect(viewsOf(v, { project: "", platform: "youtube", channel: "" })).toMatchObject({ live: true, failed: false });
    expect(viewsOf(v, { project: "", platform: "", channel: "tt1" })).toMatchObject({ live: false, failed: true });
  });

  it("counts within the project and leaves other projects out", () => {
    const counts = countViews([video({}), video({ id: "w", projectId: "p2", status: "review", platforms: [] })], [], {
      project: "p1",
      platform: "",
      channel: "",
    });
    expect(counts).toMatchObject({ review: 0, live: 1, failed: 1 });
  });
});
