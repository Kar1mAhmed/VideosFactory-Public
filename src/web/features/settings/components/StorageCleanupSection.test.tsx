/// <reference types="@testing-library/jest-dom/vitest" />
// The storage cleanup settings: it shows the last dry run, "Run now (dry run)" asks for nothing but
// deletes nothing, and switching to real deletion asks first and says it cannot be undone.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { StorageCleanupView } from "../../../../../shared/contracts/storage-cleanup";
import { stubApi } from "../../../../../tests/ui/fetch-stub";
import { clearQueryCache } from "../../../lib/query";
import { ConfirmProvider, ToastProvider } from "../../../ui";
import { StorageCleanupSection } from "./StorageCleanupSection";

afterEach(() => {
  clearQueryCache();
  vi.restoreAllMocks();
});

const view = (over: Partial<StorageCleanupView> = {}): StorageCleanupView => ({
  mode: "dry-run",
  waitDays: 7,
  maxPerRun: 25,
  lastRun: {
    at: "2026-12-14T04:15:00.000Z",
    trigger: "schedule",
    dryRun: true,
    checked: 5,
    candidates: [
      {
        videoId: "vid_1",
        title: "Octopus hearts",
        bytes: 2_000_000,
        lastPostedAt: "2026-12-01T10:00:00.000Z",
        platforms: ["tiktok", "youtube"],
        deletedAt: null,
      },
    ],
    candidateCount: 1,
    bytes: 2_000_000,
    deferred: 0,
    keptByReason: { waiting: 3, failed: 1 },
    kept: [],
    errors: [],
  },
  ...over,
});

const renderSection = () =>
  render(
    <ToastProvider>
      <ConfirmProvider>
        <StorageCleanupSection />
      </ConfirmProvider>
    </ToastProvider>,
  );

describe("StorageCleanupSection", () => {
  it("shows the last dry run: what would be deleted and why the rest is kept", async () => {
    stubApi({ "GET /storage-cleanup": view() });
    renderSection();
    expect(await screen.findByText("Octopus hearts")).toBeInTheDocument();
    expect(screen.getByText("Would delete · 1.9 MB")).toBeInTheDocument();
    expect(screen.getByText(/would be deleted/)).toBeInTheDocument();
    expect(screen.getByText(/within the wait period \(3\), a post failed \(1\)/)).toBeInTheDocument();
  });

  it("runs a dry run without asking, and sends nothing that deletes", async () => {
    const api = stubApi({ "GET /storage-cleanup": view(), "POST /storage-cleanup/dry-run": view() });
    renderSection();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Run now (dry run)" }));
    expect(await screen.findByText(/Nothing was deleted/)).toBeInTheDocument();
    expect(api.writes().map((c) => `${c.method} ${c.path}`)).toEqual(["POST /storage-cleanup/dry-run"]);
  });

  it("asks before switching to delete, and saves nothing when the person says no", async () => {
    const api = stubApi({ "GET /storage-cleanup": view(), "PUT /storage-cleanup": view({ mode: "delete" }) });
    renderSection();
    const user = userEvent.setup();
    await user.selectOptions(await screen.findByLabelText("Mode"), "delete");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/This cannot be undone/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(api.writes()).toEqual([]);
  });

  it("saves delete mode after the person confirms", async () => {
    const api = stubApi({ "GET /storage-cleanup": view(), "PUT /storage-cleanup": view({ mode: "delete" }) });
    renderSection();
    const user = userEvent.setup();
    await user.selectOptions(await screen.findByLabelText("Mode"), "delete");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await user.click(await screen.findByRole("button", { name: "Switch to real deletion" }));
    await screen.findByText("Saved");
    expect(api.writes().map((c) => c.body)).toEqual([{ mode: "delete", waitDays: 7 }]);
  });
});
