/// <reference types="@testing-library/jest-dom/vitest" />
// The Rules page: a proposal shows its evidence and what it would change; an admin approves it
// (the request goes out and the list reloads) or rejects it after a confirm; a member sees no buttons.
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SessionUserView } from "../../../../../shared/contracts/auth";
import type { PlatformRuleView } from "../../../../../shared/contracts/publishing";
import { stubApi } from "../../../../../tests/ui/fetch-stub";
import { clearQueryCache } from "../../../lib/query";
import { ConfirmProvider, ToastProvider } from "../../../ui";
import { AuthContext } from "../../auth";
import { RulesPage } from "./RulesPage";

const rule: PlatformRuleView = {
  uid: "rule-FB-T5",
  id: "FB-T5",
  platform: "facebook",
  kind: "technical",
  level: "warn",
  title: "Reel length",
  params: { minSeconds: 3, maxSeconds: 90 },
  message: "Facebook Reels run 3–90 seconds.",
  sourceUrl: "https://developers.facebook.com/documentation/video-api/guides/reels-publishing",
  sourceQuote: "",
  reason: "",
  retire: false,
  status: "active",
  verifiedAt: "2026-09-01T00:00:00.000Z",
  stale: true,
  hasCheck: true,
  createdBy: "seed",
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedBy: "seed",
  updatedAt: "2026-12-01T00:00:00.000Z",
};
const proposal: PlatformRuleView = {
  ...rule,
  uid: "rule_p1",
  status: "proposed",
  params: { minSeconds: 3, maxSeconds: 20 },
  sourceQuote: "Reels must be between 3 and 20 seconds",
  reason: "Meta shortened Reels.",
  stale: false,
  createdBy: "Claude (Rule watcher)",
};

const person = (role: "admin" | "member"): SessionUserView => ({
  id: "u1",
  email: "ada@example.com",
  name: "Ada",
  role,
  kind: "team",
  is_active: 1,
  has_password: 1,
  created_at: "2026-01-01T00:00:00Z",
  theme: "system",
  avatarUrl: null,
  claudeAccess: true,
});

const renderAs = (role: "admin" | "member") =>
  render(
    <ToastProvider>
      <ConfirmProvider>
        <AuthContext.Provider value={{ user: person(role), refresh: async () => {} }}>
          <MemoryRouter initialEntries={["/publishing/rules"]}>
            <RulesPage />
          </MemoryRouter>
        </AuthContext.Provider>
      </ConfirmProvider>
    </ToastProvider>,
  );

afterEach(() => {
  vi.restoreAllMocks();
  clearQueryCache();
});

describe("RulesPage", () => {
  it("shows a proposal's evidence and change, and approves it", async () => {
    const api = stubApi({
      "GET /platform-rules": { rules: [rule, proposal] },
      "POST /platform-rules/rule_p1/approve": { rule: { ...proposal, status: "active" }, rechecked: 2 },
    });
    renderAs("admin");
    const card = (await screen.findByText("Meta shortened Reels.")).closest("section, .card") as HTMLElement;
    expect(within(card).getByText("Reels must be between 3 and 20 seconds")).toBeInTheDocument();
    expect(within(card).getByText("maxSeconds")).toBeInTheDocument();
    expect(screen.getByText("Stale")).toBeInTheDocument();

    await userEvent.setup().click(within(card).getByRole("button", { name: "Approve" }));
    await waitFor(() => expect(api.calls.some((c) => c.method === "POST" && c.path === "/platform-rules/rule_p1/approve")).toBe(true));
    await waitFor(() => expect(api.calls.filter((c) => c.path === "/platform-rules").length).toBe(2));
  });

  it("asks before rejecting", async () => {
    const api = stubApi({
      "GET /platform-rules": { rules: [rule, proposal] },
      "POST /platform-rules/rule_p1/reject": { rule: { ...proposal, status: "rejected" }, rechecked: 0 },
    });
    renderAs("admin");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Reject" }));
    expect(api.calls.some((c) => c.path.endsWith("/reject"))).toBe(false);
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: /Reject/ }));
    await waitFor(() => expect(api.calls.some((c) => c.method === "POST" && c.path === "/platform-rules/rule_p1/reject")).toBe(true));
  });

  it("gives a member the rules and sources, without approve or edit", async () => {
    stubApi({ "GET /platform-rules": { rules: [rule, proposal] } });
    renderAs("member");
    expect(await screen.findByText("Meta shortened Reels.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Reel length" })).toBeNull();
    expect(screen.getAllByRole("link", { name: "Source" }).length).toBeGreaterThan(0);
  });
});
