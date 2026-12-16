/// <reference types="@testing-library/jest-dom/vitest" />
// The password cell: hidden by default; an admin reveals it (one POST to the reveal endpoint), sees
// it with Copy, and hides it again; a member sees only whether one is saved and has no Reveal.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ChannelAccountView } from "../../../../../shared/contracts/channel-accounts";
import { stubApi } from "../../../../../tests/ui/fetch-stub";
import { clearQueryCache } from "../../../lib/query";
import { ToastProvider } from "../../../ui";
import { PasswordCell } from "./PasswordCell";

const account: ChannelAccountView = {
  id: "cha_1",
  platform: "youtube",
  channel: "Octo Facts",
  email: "octo@example.com",
  username: "octo",
  phone: "",
  notes: "",
  hasPassword: true,
  passwordChangedAt: "2026-12-01T00:00:00Z",
  project: null,
  socialAccount: null,
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
};

afterEach(() => {
  clearQueryCache();
  vi.restoreAllMocks();
});

const renderCell = (canReveal: boolean, a = account) =>
  render(
    <ToastProvider>
      <PasswordCell account={a} canReveal={canReveal} />
    </ToastProvider>,
  );

describe("PasswordCell", () => {
  it("keeps the password hidden until an admin reveals it, then hides it again", async () => {
    const api = stubApi({ "POST /channel-accounts/cha_1/reveal": { password: "s3cret!" }, "GET /channel-accounts/audit": { entries: [] } });
    renderCell(true);
    expect(screen.queryByText("s3cret!")).toBeNull();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Reveal the password of Octo Facts" }));
    expect(await screen.findByText("s3cret!")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy" })).toBeInTheDocument();
    expect(api.writes().map((c) => `${c.method} ${c.path}`)).toEqual(["POST /channel-accounts/cha_1/reveal"]);

    await user.click(screen.getByRole("button", { name: "Hide the password of Octo Facts" }));
    expect(screen.queryByText("s3cret!")).toBeNull();
  });

  it("shows a member only that a password is saved, with no way to reveal it", () => {
    const api = stubApi({});
    renderCell(false);
    expect(screen.getByText("Saved")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
    expect(api.calls).toEqual([]);
  });

  it("says None when no password is saved", () => {
    renderCell(true, { ...account, hasPassword: false });
    expect(screen.getByText("None")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
