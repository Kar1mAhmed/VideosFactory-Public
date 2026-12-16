/// <reference types="@testing-library/jest-dom/vitest" />
// A video's Platforms tab polls only while a post uploads or is due within minutes, starts by itself
// when a later post comes close, and a tick reads only that video (no list refetch).
import { act, render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VideoWithPublishState } from "../../../../../shared/contracts/media";
import type { ChannelPost } from "../../../../../shared/domain/publishing";
import { stubApi } from "../../../../../tests/ui/fetch-stub";
import { clearQueryCache } from "../../../lib/query";
import { ConfirmProvider, ToastProvider } from "../../../ui";
import { PlatformsPanel } from "./PlatformsPanel";

const MIN = 60_000;

const post = (patch: Partial<ChannelPost>): ChannelPost => ({
  accountId: "acc_tt",
  accountName: "Cats TT",
  state: "scheduled",
  publicationId: "pub1",
  manualId: null,
  url: null,
  at: null,
  error: "",
  views: null,
  privacy: "public",
  retryCount: 0,
  ...patch,
});

const videoWith = (channel: ChannelPost): VideoWithPublishState => ({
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
  platforms: [{ platform: "tiktok", state: channel.state, channels: [channel] }],
  publications: [],
});

function setup(channel: ChannelPost) {
  const v = videoWith(channel);
  const api = stubApi({ "GET /videos/v1/checks": { checks: [] }, "GET /videos/v1": { video: v } });
  const onChange = vi.fn();
  render(
    <ToastProvider>
      <ConfirmProvider>
        <MemoryRouter>
          <PlatformsPanel video={v} onChange={onChange} />
        </MemoryRouter>
      </ConfirmProvider>
    </ToastProvider>,
  );
  const videoReads = () => api.calls.filter((c) => c.method === "GET" && c.path.startsWith("/videos") && !c.path.endsWith("/checks"));
  return { api, onChange, videoReads };
}

const later = (ms: number) => new Date(Date.now() + ms).toISOString();
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  clearQueryCache();
  vi.restoreAllMocks();
});

describe("PlatformsPanel polling", () => {
  it("polls while a post uploads, reading only this video", async () => {
    const { videoReads, onChange } = setup(post({ state: "posting" }));
    await wait(5_000);
    await wait(5_000);
    expect(videoReads().map((c) => c.path)).toEqual(["/videos/v1", "/videos/v1"]);
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it("polls for a post due within five minutes", async () => {
    const { videoReads } = setup(post({ at: later(3 * MIN) }));
    await wait(5_000);
    expect(videoReads()).toHaveLength(1);
  });

  it("does not poll for a post scheduled a week ahead", async () => {
    const { videoReads } = setup(post({ at: later(7 * 24 * 60 * MIN) }));
    await wait(10 * MIN);
    expect(videoReads()).toEqual([]);
  });

  it("starts polling by itself when a later post comes within five minutes", async () => {
    const { videoReads } = setup(post({ at: later(7 * MIN) }));
    await wait(MIN);
    expect(videoReads()).toEqual([]);
    // Two minutes on it is due within five: the panel wakes and starts reading.
    await wait(2 * MIN);
    await wait(5_000);
    expect(videoReads().length).toBeGreaterThan(0);
  });
});
