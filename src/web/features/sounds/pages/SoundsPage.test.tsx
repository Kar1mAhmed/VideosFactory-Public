/// <reference types="@testing-library/jest-dom/vitest" />
// The sound library: one page from the server, the page and search from the URL.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SoundListResponse, SoundView } from "../../../../../shared/contracts/sounds";
import { clearQueryCache } from "../../../lib/query";
import { ConfirmProvider, ToastProvider } from "../../../ui";
import { reply, stubApi, type FetchCall } from "../../../../../tests/ui/fetch-stub";
import { SoundsPage } from "./SoundsPage";

const sound = (id: string): SoundView => ({
  id,
  slug: id,
  kind: "sfx",
  name: `Sound ${id}`,
  description: "",
  category: "Pop",
  tags: [],
  hasFile: true,
  contentType: "audio/mpeg",
  size: 10,
  durationMs: 1200,
  loudnessLufs: null,
  isLoop: false,
  source: "",
  sourceUrl: "",
  license: "",
  credit: "",
  notes: "",
  useCount: 0,
  lastUsedAt: null,
  createdByName: null,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
  useFor: "",
  aliases: [],
  library: "",
  peakOffsetMs: null,
  onsetMs: null,
  energyLowShare: null,
  bpm: null,
  risk: "safe",
  riskNote: "",
  contentId: "",
  licenseUrl: "",
  licenseVersion: "",
  downloadDate: "",
  creditRequired: false,
  redistributable: true,
  aiTrainingOk: false,
});

/** One page of the list, as the server answers it for the request's query. */
const page = (call: FetchCall): SoundListResponse => {
  const url = new URL(call.path, "http://x");
  const offset = Number(url.searchParams.get("offset"));
  const q = url.searchParams.get("q") ?? "";
  // A few rows stand for the page of 100: rendering 100 rows twice in jsdom is slow for no gain.
  const sounds = q ? [sound("match")] : Array.from({ length: 5 }, (_, i) => sound(String(offset + i)));
  return { sounds, total: q ? 1 : 250, counts: { sfx: 250, music: 0 }, categories: [["Pop", 250]], ready: { count: 250, durationMs: 300000, size: 2048 } };
};

/** The list request for this query (the order of the parameters is the one the page writes). */
const listPath = (over: Record<string, string>) =>
  `/sounds?${new URLSearchParams({ kind: "sfx", q: "", category: "", sort: "group", limit: "100", offset: "0", ...over })}`;

function Where() {
  const loc = useLocation();
  return <output data-testid="where">{loc.pathname + loc.search}</output>;
}

const renderAt = (url: string) =>
  render(
    <ToastProvider>
      <ConfirmProvider>
        <MemoryRouter initialEntries={[url]}>
          <Routes>
            <Route path="/sounds" element={<SoundsPage />} />
            <Route path="/sounds/:kind" element={<SoundsPage />} />
          </Routes>
          <Where />
        </MemoryRouter>
      </ConfirmProvider>
    </ToastProvider>,
  );

describe("SoundsPage", () => {
  let api: ReturnType<typeof stubApi>;
  beforeEach(() => {
    api = stubApi({ "GET /sounds?*": page });
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  });
  afterEach(() => {
    clearQueryCache();
    vi.restoreAllMocks();
  });

  it("asks the server for one page, and the next page from the URL", async () => {
    const user = userEvent.setup();
    renderAt("/sounds");
    expect(await screen.findByText("Sound 0")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Sound 100")).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent("/sounds?page=2");
    expect(api.calls.map((c) => `${c.method} ${c.path}`)).toEqual([`GET ${listPath({})}`, `GET ${listPath({ offset: "100" })}`]);
  });

  it("opens a linked sound that is on the loaded page without asking for it again", async () => {
    renderAt("/sounds?sound=3");
    expect(await screen.findByRole("dialog", { name: "Sound 3" })).toBeInTheDocument();
    expect(api.calls.map((c) => c.path)).toEqual([listPath({})]);
  });

  it("opens a linked sound that is not on the loaded page by reading it on its own", async () => {
    stubApi({ "GET /sounds?*": page, "GET /sounds/far-away": { sound: sound("far-away") } });
    renderAt("/sounds?sound=far-away");
    expect(await screen.findByRole("dialog", { name: "Sound far-away" })).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent("/sounds?sound=far-away");
  });

  it("says so and drops the link when the linked sound does not exist", async () => {
    const calls = stubApi({ "GET /sounds?*": page, "GET /sounds/gone": reply(404, { error: 'No sound called "gone" in the library.' }) });
    renderAt("/sounds?sound=gone");
    expect(await screen.findByText('No sound called "gone" in the library.')).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/sounds$/);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(calls.to("GET /sounds/gone")).toHaveLength(1);
  });

  it("sends the search and the page from the URL to the server, once", async () => {
    renderAt("/sounds?page=2&q=match");
    expect(await screen.findByText("Sound match")).toBeInTheDocument();
    expect(api.calls.map((c) => c.path)).toEqual([listPath({ q: "match", offset: "100" })]);
  });
});
