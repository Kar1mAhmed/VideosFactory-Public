/// <reference types="@testing-library/jest-dom/vitest" />
// The ideas board: its status tab, Only mine and search live in the URL.
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SessionUserView } from "../../../../../shared/contracts/auth";
import type { IdeaView } from "../../../../../shared/contracts/ideas";
import { clearQueryCache } from "../../../lib/query";
import { ConfirmProvider, ToastProvider } from "../../../ui";
import { AuthContext } from "../../auth";
import { IdeasPage } from "./IdeasPage";

const me: SessionUserView = {
  id: "u1",
  email: "ada@example.com",
  name: "Ada",
  role: "member",
  kind: "team",
  is_active: 1,
  has_password: 1,
  created_at: "2026-01-01T00:00:00Z",
  theme: "system",
  avatarUrl: null,
  claudeAccess: true,
};

const idea = (over: Partial<IdeaView>): IdeaView => ({
  id: `i${over.number}`,
  number: 1,
  title: "",
  description: "",
  url: "",
  platform: "",
  tags: [],
  status: "open",
  coverId: null,
  assigneeId: null,
  assigneeName: null,
  claimedAt: null,
  result: "",
  dropReason: "",
  createdByName: "Ada",
  createdAt: "2026-12-01T10:00:00Z",
  updatedAt: "2026-12-01T10:00:00Z",
  closedAt: null,
  imageCount: 0,
  noteCount: 0,
  ...over,
});

const IDEAS = [
  idea({ number: 1, title: "Clay money facts", status: "open" }),
  idea({ number: 2, title: "Clay animals", status: "done" }),
  idea({ number: 3, title: "Neon city", status: "done" }),
  idea({ number: 4, title: "Paper birds", status: "in_progress", assigneeId: "u1", assigneeName: "Ada" }),
];

function Where() {
  const { search } = useLocation();
  return <output aria-label="Search params">{search}</output>;
}

afterEach(() => {
  clearQueryCache();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function setup(url: string) {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify({ ideas: IDEAS }), { status: 200 })),
  );
  render(
    <MemoryRouter initialEntries={[url]}>
      <ToastProvider>
        <ConfirmProvider>
          <AuthContext.Provider value={{ user: me, refresh: async () => {} }}>
            <IdeasPage />
            <Where />
          </AuthContext.Provider>
        </ConfirmProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
  // Fake timers (still advancing on their own) let a test step over the search box's pause.
  return userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
}

const cards = () => screen.queryAllByRole("link").map((a) => a.textContent ?? "");

describe("Ideas board filters", () => {
  it("reads the status tab and the search from the URL", async () => {
    setup("/ideas?status=done&q=clay");
    expect(await screen.findByRole("tab", { name: /Done/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("searchbox", { name: "Search ideas" })).toHaveValue("clay");
    expect(cards()).toEqual([expect.stringContaining("Clay animals")]);
  });

  it("writes the tab, Only mine and the search back to the URL", async () => {
    const user = setup("/ideas");
    await user.click(await screen.findByRole("tab", { name: /In progress/ }));
    expect(screen.getByLabelText("Search params")).toHaveTextContent("?status=in_progress");
    await user.click(screen.getByRole("checkbox", { name: "Only mine" }));
    expect(screen.getByLabelText("Search params")).toHaveTextContent("mine=1");
    expect(cards()).toEqual([expect.stringContaining("Paper birds")]);
    await user.type(screen.getByRole("searchbox", { name: "Search ideas" }), "neon");
    // The search waits for a pause in typing before it reaches the URL.
    expect(screen.getByLabelText("Search params")).not.toHaveTextContent("q=neon");
    act(() => vi.advanceTimersByTime(250));
    expect(screen.getByLabelText("Search params")).toHaveTextContent("q=neon");
    expect(screen.getByText("Nothing matches")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear search and filters" }));
    expect(screen.getByLabelText("Search params")).toHaveTextContent("?status=in_progress");
    expect(screen.getByLabelText("Search params")).not.toHaveTextContent("mine");
  });
});
