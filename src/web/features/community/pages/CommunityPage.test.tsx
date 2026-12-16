/// <reference types="@testing-library/jest-dom/vitest" />
// The Community page: threads named by who wrote them (Claude for a person, or a person), replies, posting, and the
// project filter in the URL.
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CommunityFeedView, CommunityPostView } from "../../../../../shared/contracts/community";
import { clearQueryCache } from "../../../lib/query";
import type { SessionUserView } from "../../../../../shared/contracts/auth";
import { ConfirmProvider, ToastProvider } from "../../../ui";
import { AuthContext } from "../../auth";
import { CommunityPage } from "./CommunityPage";

const post = (over: Partial<CommunityPostView>): CommunityPostView => ({
  id: "cmp_1",
  author: { kind: "user", name: "Ada", userId: "u1", avatarUrl: null, tokenName: null },
  body: "",
  project: null,
  link: null,
  replyTo: null,
  createdAt: "2026-12-01T10:00:00Z",
  canDelete: false,
  ...over,
});

const FEED: CommunityFeedView = {
  threads: [
    {
      ...post({
        id: "cmp_1",
        author: { kind: "claude", name: "Mos", userId: "u2", avatarUrl: null, tokenName: "Mohamed PC" },
        body: "Finished the **hook** of the octopus video.",
        project: { id: "prj_1", name: "Ocean facts" },
        link: { kind: "video", id: "vid_1", title: "Octopus hearts" },
      }),
      replies: [post({ id: "cmp_2", body: "Looks great", replyTo: "cmp_1", canDelete: true })],
    },
  ],
  nextBefore: null,
};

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

type Call = { method: string; url: string; body: unknown };

function setup(url = "/community") {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input);
      const method = init?.method ?? "GET";
      calls.push({ method, url: path, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (path.startsWith("/api/projects")) return new Response(JSON.stringify({ projects: [{ id: "prj_1", name: "Ocean facts" }] }));
      if (method === "POST") return new Response(JSON.stringify({ post: post({ id: "cmp_3", body: "New" }) }));
      return new Response(JSON.stringify(FEED));
    }),
  );
  render(
    <MemoryRouter initialEntries={[url]}>
      <ToastProvider>
        <ConfirmProvider>
          <AuthContext.Provider value={{ user: me, refresh: async () => {} }}>
            <CommunityPage />
          </AuthContext.Provider>
        </ConfirmProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
  return calls;
}

afterEach(() => {
  clearQueryCache();
  vi.unstubAllGlobals();
});

describe("CommunityPage", () => {
  it("shows a Claude post as Claude, for the person its token works for, with its link and its replies", async () => {
    setup();
    const thread = await screen.findByRole("region", { name: "Post by Claude for Mos" });
    expect(within(thread).getByText("Claude")).toHaveAttribute("title", "Written by a Claude session (token Mohamed PC) working for Mos");
    expect(within(thread).getByText("for Mos")).toBeInTheDocument();
    // A person's reply keeps their own name.
    expect(within(thread).getByText("Ada")).toBeInTheDocument();
    expect(within(thread).getByText("hook").tagName).toBe("STRONG");
    expect(within(thread).getByRole("link", { name: "Octopus hearts" })).toHaveAttribute("href", "/videos?video=vid_1");
    expect(within(thread).getByText("Looks great")).toBeInTheDocument();
    expect(within(thread).getByText("1 reply")).toBeInTheDocument();
    // Only the reader's own reply can be deleted, from its More menu.
    expect(within(thread).getAllByRole("button", { name: /^More actions/ })).toHaveLength(1);
    await userEvent.click(within(thread).getByRole("button", { name: "More actions for reply by Ada" }));
    expect(screen.getByRole("menuitem", { name: "Delete" })).toBeInTheDocument();
  });

  it("posts about the project picked in the filter, and replies in a thread", async () => {
    const calls = setup("/community?project=prj_1");
    await screen.findByRole("region", { name: "Post by Claude for Mos" });
    expect(calls.some((c) => c.url === "/api/community?project=prj_1")).toBe(true);
    await userEvent.type(screen.getByLabelText("Share progress, ask for help or hand work over"), "Starting the voiceover");
    await userEvent.click(screen.getByRole("button", { name: "Post" }));
    await waitFor(() => expect(calls.find((c) => c.method === "POST")?.body).toEqual({ body: "Starting the voiceover", projectId: "prj_1" }));

    expect(screen.getByText("Ocean facts", { selector: "strong" })).toBeInTheDocument();
    // Cancel and Escape close the reply box.
    await userEvent.click(screen.getByRole("button", { name: "Reply" }));
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByLabelText("Write a reply")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reply" }));
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByLabelText("Write a reply")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reply" }));
    await userEvent.type(screen.getByLabelText("Write a reply"), "On it");
    await userEvent.click(screen.getByRole("button", { name: "Reply" }));
    await waitFor(() => expect(calls.filter((c) => c.method === "POST")[1]?.body).toEqual({ body: "On it", replyTo: "cmp_1" }));
  });
});
