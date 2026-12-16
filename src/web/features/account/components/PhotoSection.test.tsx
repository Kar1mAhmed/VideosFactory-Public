/// <reference types="@testing-library/jest-dom/vitest" />
// Account → Photo: uploading sends the picture to your own avatar endpoint and reads the session
// again (so the sidebar shows it); removing asks the server to drop it; a picture over 2 MB is
// refused before it is sent.
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SessionUserView } from "../../../../../shared/contracts/auth";
import { stubApi } from "../../../../../tests/ui/fetch-stub";
import { clearQueryCache } from "../../../lib/query";
import { ToastProvider } from "../../../ui";
import { AuthContext } from "../../auth";
import { PhotoSection } from "./PhotoSection";

const me: SessionUserView = {
  id: "u1",
  email: "ada@example.com",
  name: "Ada Admin",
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

const renderAs = (user: SessionUserView, refresh = vi.fn(async () => {})) =>
  render(
    <ToastProvider>
      <AuthContext.Provider value={{ user, refresh }}>
        <PhotoSection />
      </AuthContext.Provider>
    </ToastProvider>,
  );

describe("PhotoSection", () => {
  it("shows the initials, uploads a picture to your own photo and reads the session again", async () => {
    const api = stubApi({ "POST /users/u1/avatar": { ok: true, avatarUrl: "/api/users/u1/avatar?v=abc" } });
    const refresh = vi.fn(async () => {});
    renderAs(me, refresh);
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
    const file = new File([new Uint8Array([1, 2, 3])], "me.png", { type: "image/png" });
    await userEvent.setup().upload(screen.getByLabelText("Your photo"), file);
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect(api.writes().map((c) => `${c.method} ${c.path}`)).toEqual(["POST /users/u1/avatar"]);
    expect(await screen.findByText("Your photo is saved")).toBeInTheDocument();
  });

  it("removes the photo", async () => {
    const api = stubApi({ "DELETE /users/u1/avatar": { ok: true, avatarUrl: null } });
    const refresh = vi.fn(async () => {});
    renderAs({ ...me, avatarUrl: "/api/users/u1/avatar?v=abc" }, refresh);
    expect(screen.getByRole("button", { name: "Change photo" })).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect(api.writes().map((c) => `${c.method} ${c.path}`)).toEqual(["DELETE /users/u1/avatar"]);
  });

  it("refuses a picture over 2 MB without sending it", async () => {
    const api = stubApi({});
    renderAs(me);
    const big = new File([new Uint8Array(2 * 1024 * 1024 + 1)], "big.png", { type: "image/png" });
    await userEvent.setup().upload(screen.getByLabelText("Your photo"), big);
    expect(await screen.findByText("That picture is over 2 MB. Pick a smaller one.")).toBeInTheDocument();
    expect(api.writes()).toEqual([]);
  });
});
