/// <reference types="@testing-library/jest-dom/vitest" />
// The idea status dialog stays open until the server takes the change: a refusal keeps the dialog and
// the typed reason and shows the server's message; while it is sent, the buttons wait.
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SessionUserView } from "../../../../../shared/contracts/auth";
import type { IdeaDetail } from "../../../../../shared/contracts/ideas";
import { reply, stubApi } from "../../../../../tests/ui/fetch-stub";
import { clearQueryCache } from "../../../lib/query";
import { ConfirmProvider, ToastProvider } from "../../../ui";
import { AuthContext } from "../../auth";
import { IdeaPage } from "../pages/IdeaPage";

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
const DROPPED: IdeaDetail = { ...DETAIL, idea: { ...DETAIL.idea, status: "dropped", dropReason: "Done before", closedAt: "2026-12-02T10:00:00Z" } };

afterEach(() => {
  clearQueryCache();
  vi.restoreAllMocks();
});

function renderPage() {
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

/** Opens Drop, types a reason and sends it; the status request is held until `answer` is called. */
async function dropWithReason() {
  let answer: (r: Response) => void = () => {};
  const api = stubApi({
    "GET /ideas/7": DETAIL,
    "POST /ideas/7/status": () => new Promise<Response>((r) => (answer = r)),
  });
  const user = renderPage();
  await user.click(await screen.findByRole("button", { name: "Drop" }));
  const dialog = screen.getByRole("dialog");
  await user.type(within(dialog).getByRole("textbox", { name: /^Why not make it/ }), "Done before");
  await user.click(within(dialog).getByRole("button", { name: "Drop" }));
  return { api, dialog, answer: (r: Response) => act(async () => answer(r)) };
}

describe("Idea status dialog", () => {
  it("waits while the change is sent: the dialog button is pending and the card's buttons are disabled", async () => {
    const { api, dialog, answer } = await dropWithReason();
    await waitFor(() => expect(api.to("POST /ideas/7/status")).toHaveLength(1));
    expect(api.to("POST /ideas/7/status")[0].body).toEqual({ action: "drop", reason: "Done before" });
    expect(within(dialog).getByRole("button", { name: "Drop" })).toHaveAttribute("aria-busy", "true");
    // The card behind the dialog: every status button waits (the optimistic status is "dropped", so Reopen shows).
    const card = screen.getByRole("button", { name: "Reopen", hidden: true });
    expect(card).toBeDisabled();
    await answer(reply(200, DROPPED));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("keeps the dialog and the typed reason on a refusal, shows the server's message and puts the status back", async () => {
    const { dialog, answer } = await dropWithReason();
    await answer(reply(409, { error: "Bo took it a moment ago." }));
    expect(await screen.findByText("Bo took it a moment ago.")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBe(dialog);
    expect(within(dialog).getByRole("textbox", { name: /^Why not make it/ })).toHaveValue("Done before");
    expect(screen.getByText("Nobody has taken it yet")).toBeInTheDocument();
  });

  it("closes once the server took it", async () => {
    const { answer } = await dropWithReason();
    await answer(reply(200, DROPPED));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByRole("button", { name: "Reopen" })).toBeEnabled();
  });
});
