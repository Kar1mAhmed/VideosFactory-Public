/// <reference types="@testing-library/jest-dom/vitest" />
// An idea's page: taking it shows at once and goes back when the server refuses.
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SessionUserView } from "../../../../../shared/contracts/auth";
import type { IdeaDetail } from "../../../../../shared/contracts/ideas";
import { clearQueryCache } from "../../../lib/query";
import { ConfirmProvider, ToastProvider } from "../../../ui";
import { AuthContext } from "../../auth";
import { IdeaPage } from "./IdeaPage";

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

const DETAIL: IdeaDetail = {
  idea: {
    id: "i7",
    number: 7,
    title: "Clay money facts",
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
    createdByName: "Bo",
    createdAt: "2026-12-01T10:00:00Z",
    updatedAt: "2026-12-01T10:00:00Z",
    closedAt: null,
    imageCount: 0,
    noteCount: 0,
  },
  images: [],
  notes: [],
};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

afterEach(() => {
  clearQueryCache();
  vi.unstubAllGlobals();
});

function setup(claim: () => Promise<Response>) {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init?: RequestInit) => (init?.method === "POST" ? claim() : Promise.resolve(json(200, DETAIL)))),
  );
  render(
    <MemoryRouter initialEntries={["/ideas/7"]}>
      <ToastProvider>
        <ConfirmProvider>
          <AuthContext.Provider value={{ user: me, refresh: async () => {} }}>
            <Routes>
              <Route path="/ideas/:number" element={<IdeaPage />} />
            </Routes>
          </AuthContext.Provider>
        </ConfirmProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
  return userEvent.setup();
}

describe("Taking an idea", () => {
  it("shows it as yours at once and puts it back with the server's message when refused", async () => {
    let answer: (r: Response) => void = () => {};
    const user = setup(() => new Promise<Response>((r) => (answer = r)));
    await user.click(await screen.findByRole("button", { name: "I'll take it" }));
    expect(screen.getByText(/Ada is working on it/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "I'll take it" })).toBeNull();
    await act(async () => answer(json(409, { error: "Bo took it a moment ago." })));
    expect(screen.getByText("Nobody has taken it yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "I'll take it" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Bo took it a moment ago.");
  });
});
