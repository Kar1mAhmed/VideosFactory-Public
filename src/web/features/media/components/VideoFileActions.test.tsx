/// <reference types="@testing-library/jest-dom/vitest" />
// A video's file actions: "Delete the MP4 only" is offered only for a published video with its
// source saved and its file still there; it asks first, sends the remove-file request, and writes the
// answer into the video's cache and both lists that hold it.
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { VideoListResponse, VideoWithPublishState, VideoWithStateResponse } from "../../../../../shared/contracts/media";
import { stubApi } from "../../../../../tests/ui/fetch-stub";
import { clearQueryCache, getQueryData, setQueryData } from "../../../lib/query";
import { ConfirmProvider, ToastProvider } from "../../../ui";
import { videoKey, videosKey } from "../api";
import { VideoFileActions } from "./VideoFileActions";

const video = (patch: Partial<VideoWithPublishState> = {}): VideoWithPublishState => ({
  id: "v1",
  projectId: "p1",
  projectName: "Curious science",
  title: "Why cats purr",
  description: "",
  script: "",
  status: "published",
  durationMs: 30000,
  width: 1080,
  height: 1920,
  fps: 30,
  hasFile: true,
  hasPoster: true,
  size: 5_000_000,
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
  hasPreview: true,
  createdByName: null,
  createdByAvatarUrl: null,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
  platforms: [],
  publications: [],
  ...patch,
});

const renderActions = (v: VideoWithPublishState, onChanged = vi.fn()) => {
  render(
    <ToastProvider>
      <ConfirmProvider>
        <VideoFileActions video={v} onChanged={onChanged} onRemoved={vi.fn()} />
      </ConfirmProvider>
    </ToastProvider>,
  );
  return onChanged;
};

const deleteMp4 = /^Delete the MP4 only/;

afterEach(() => {
  clearQueryCache();
  vi.restoreAllMocks();
});

describe("VideoFileActions", () => {
  it.each([
    ["not published yet", { status: "approved" as const }],
    ["without a saved source", { sourceId: null }],
  ])("does not offer to delete the MP4 when %s", (_, patch) => {
    renderActions(video(patch));
    expect(screen.queryByRole("button", { name: deleteMp4 })).toBeNull();
    expect(screen.getByText(/Once it is published/)).toBeInTheDocument();
  });

  it("offers nothing about the MP4 once it is gone", () => {
    renderActions(video({ hasFile: false, fileRemovedAt: "2026-02-01T00:00:00Z" }));
    expect(screen.queryByRole("button", { name: deleteMp4 })).toBeNull();
    expect(screen.queryByText(/Once it is published/)).toBeNull();
  });

  it("asks, deletes the file, and updates the video and both lists in the cache", async () => {
    const v = video();
    const other = video({ id: "v2", title: "Another" });
    const removed = { ...v, hasFile: false, fileRemovedAt: "2026-02-01T00:00:00Z" };
    setQueryData<VideoListResponse>(videosKey(), { videos: [v, other] });
    setQueryData<VideoListResponse>(videosKey("p1"), { videos: [v] });
    setQueryData<VideoWithStateResponse>(videoKey("v1"), { video: v });
    const api = stubApi({ "POST /videos/v1/remove-file": { video: removed } });
    const user = userEvent.setup();
    const onChanged = renderActions(v);

    await user.click(screen.getByRole("button", { name: deleteMp4 }));
    const dialog = screen.getByRole("alertdialog", { name: "Delete the MP4 only?" });
    expect(api.calls).toEqual([]);
    await user.click(within(dialog).getByRole("button", { name: "Delete the MP4 only" }));

    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(api.writes().map((c) => `${c.method} ${c.path}`)).toEqual(["POST /videos/v1/remove-file"]);
    expect(getQueryData<VideoWithStateResponse>(videoKey("v1"))?.video).toMatchObject({ hasFile: false, fileRemovedAt: "2026-02-01T00:00:00Z" });
    expect(getQueryData<VideoListResponse>(videosKey())?.videos.map((x) => [x.id, x.hasFile])).toEqual([
      ["v1", false],
      ["v2", true],
    ]);
    expect(getQueryData<VideoListResponse>(videosKey("p1"))?.videos[0].hasFile).toBe(false);
  });

  it("sends nothing when the question is cancelled", async () => {
    const api = stubApi({});
    const user = userEvent.setup();
    renderActions(video());
    await user.click(screen.getByRole("button", { name: deleteMp4 }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Cancel" }));
    expect(api.calls).toEqual([]);
  });
});
