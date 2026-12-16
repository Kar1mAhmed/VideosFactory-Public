/// <reference types="@testing-library/jest-dom/vitest" />
// Signing out: the logout request, then the query cache is emptied before the session is read again,
// so the login screen (and the next person) sees nothing of this account.
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SessionUserView } from "../../../../../shared/contracts/auth";
import { stubApi } from "../../../../../tests/ui/fetch-stub";
import { clearQueryCache, getQueryData, setQueryData } from "../../../lib/query";
import { ToastProvider } from "../../../ui";
import { AuthContext } from "../../auth";
import { AccountPage } from "./AccountPage";

const me: SessionUserView = {
  id: "u1",
  email: "ada@example.com",
  name: "Ada",
  role: "admin",
  kind: "team",
  is_active: 1,
  has_password: 1,
  created_at: "2026-01-01T00:00:00Z",
  theme: "system",
  avatarUrl: null,
  claudeAccess: true,
};

afterEach(() => {
  clearQueryCache();
  vi.restoreAllMocks();
});

describe("AccountPage", () => {
  it("signs out and empties the cache before the session is read again", async () => {
    const api = stubApi({ "POST /auth/logout": { ok: true }, "PUT /auth/theme": { theme: "system" } });
    setQueryData("/projects", [{ id: "p1" }]);
    setQueryData("/claude", { tokens: [{ id: "t1" }] });
    let cachedAtRefresh: unknown[] = ["not called"];
    const refresh = vi.fn(async () => {
      cachedAtRefresh = [getQueryData("/projects"), getQueryData("/claude")];
    });
    render(
      <ToastProvider>
        <AuthContext.Provider value={{ user: me, refresh }}>
          <AccountPage />
        </AuthContext.Provider>
      </ToastProvider>,
    );
    await userEvent.setup().click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect(api.writes().map((c) => `${c.method} ${c.path}`)).toEqual(["POST /auth/logout"]);
    expect(cachedAtRefresh).toEqual([undefined, undefined]);
  });
});
