/// <reference types="@testing-library/jest-dom/vitest" />
// A component's page: retiring shows at once and goes back with the server's message on failure.
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ComponentDetailView, ComponentView } from "../../../../../shared/contracts/components";
import { clearQueryCache } from "../../../lib/query";
import { ConfirmProvider, ToastProvider } from "../../../ui";
import { ComponentPage } from "./ComponentPage";

const component: ComponentView = {
  id: "cmp_1",
  slug: "mascot",
  name: "Mascot",
  kind: "character",
  projectId: "p1",
  projectName: "Curious science",
  summary: "The channel's owl.",
  useWhen: "",
  avoidWhen: "",
  alwaysUse: false,
  status: "active",
  version: 1,
  hasPreview: false,
  forkedFrom: null,
  originSource: null,
  uses: 0,
  lastUsed: null,
  fileCount: 1,
  size: 10,
  createdByName: null,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};
const detail: ComponentDetailView = {
  component,
  shown: { version: 1, note: "", docs: "# Mascot\n\nUse it.", meta: {}, createdAt: "2026-01-01T00:00:00Z", createdByName: null },
  files: [],
  versions: [{ version: 1, note: "", fileCount: 1, size: 10, createdAt: "2026-01-01T00:00:00Z", createdByName: null, uses: 0 }],
  uses: [],
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const renderPage = () =>
  render(
    <ToastProvider>
      <ConfirmProvider>
        <MemoryRouter initialEntries={["/components/mascot"]}>
          <Routes>
            <Route path="/components/:id" element={<ComponentPage />} />
          </Routes>
        </MemoryRouter>
      </ConfirmProvider>
    </ToastProvider>,
  );

describe("ComponentPage", () => {
  afterEach(() => {
    clearQueryCache();
    vi.restoreAllMocks();
  });

  it("retires at once and puts it back with the server's message when the save fails", async () => {
    let saved: () => void = () => {};
    const done = new Promise<void>((resolve) => (saved = resolve));
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
      if (init?.method === "PATCH") {
        await done;
        return json({ error: "Only an admin can retire it." }, 403);
      }
      return json(detail);
    });
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole("button", { name: "Retire" }));
    await user.click(await screen.findByRole("button", { name: "Retire component" }));
    // Shown at once, before the server answers.
    expect(await screen.findByRole("button", { name: "Bring back" })).toBeInTheDocument();
    saved();
    expect(await screen.findByText("Only an admin can retire it.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Retire" })).toBeInTheDocument());
  });
});
