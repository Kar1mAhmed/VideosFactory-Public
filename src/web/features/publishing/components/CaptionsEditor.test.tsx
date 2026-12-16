/// <reference types="@testing-library/jest-dom/vitest" />
// The captions editor: per-platform limits counted as you type; in the review dialog the captions
// are saved (PATCH /videos/:id) only when changed.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Captions } from "../../../../../shared/domain/captions";
import type { VideoWithPublishState } from "../../../../../shared/contracts/media";
import { stubApi, type FetchCall } from "../../../../../tests/ui/fetch-stub";
import { clearQueryCache } from "../../../lib/query";
import { ConfirmProvider, ToastProvider } from "../../../ui";
import { CaptionsEditor } from "./CaptionsEditor";
import { ReviewModal } from "./ReviewModal";

function Editor({ onSave = vi.fn() }: { onSave?: () => Promise<void> }) {
  const [captions, setCaptions] = useState<Captions>({});
  const [dirty, setDirty] = useState(false);
  return (
    <ToastProvider>
      <CaptionsEditor
        video={{ title: "Cats", description: "Why cats purr" }}
        captions={captions}
        onChange={(c) => {
          setCaptions(c);
          setDirty(true);
        }}
        highlight={["tiktok"]}
        dirty={dirty}
        onSave={onSave}
      />
    </ToastProvider>
  );
}

describe("CaptionsEditor", () => {
  it("starts on a platform being posted to and counts against its limit as you type", async () => {
    const user = userEvent.setup();
    render(<Editor />);
    expect(screen.getByRole("tab", { name: /TikTok/ })).toHaveAttribute("aria-selected", "true");
    // No TikTok caption yet: the title and description stand in ("Cats\n\nWhy cats purr").
    expect(screen.getByText("19 / 2,200 characters")).toBeInTheDocument();
    const caption = screen.getByLabelText(/^Caption\d/);
    await user.clear(caption);
    await user.type(caption, "x".repeat(20));
    expect(screen.getByText("20 / 2,200 characters")).toBeInTheDocument();
  });

  it("marks a title over YouTube's limit", async () => {
    const user = userEvent.setup();
    render(<Editor />);
    expect(screen.getByRole("button", { name: "Saved" })).toBeDisabled();
    await user.click(screen.getByRole("tab", { name: "YouTube" }));
    const title = screen.getByLabelText(/^Title/);
    await user.clear(title);
    await user.click(title);
    await user.paste("t".repeat(101));
    expect(title).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText(/101 \/ 100 characters/)).toHaveClass("over");
    expect(screen.getByRole("button", { name: "Save captions" })).toBeEnabled();
  });
});

// In the review dialog the editor saves through PATCH /videos/:id, and only what changed.
const video = {
  id: "a",
  projectId: "p1",
  title: "Cats",
  description: "Why cats purr",
  status: "review",
  hasFile: false,
  hasPoster: false,
  script: "",
  captions: {},
  platforms: [],
} as unknown as VideoWithPublishState;

describe("CaptionsEditor in the review dialog", () => {
  afterEach(() => {
    clearQueryCache();
    vi.restoreAllMocks();
  });

  it("saves the captions once, only after a change, and Approve does not send them again", async () => {
    const api = stubApi({
      "GET /videos/a/checks": { checks: [] },
      "PATCH /videos/a": (call: FetchCall) => ({ video: { ...video, ...(call.body as object) } }),
    });
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <ConfirmProvider>
          <MemoryRouter>
            <ReviewModal video={video} accounts={[]} onClose={() => {}} />
          </MemoryRouter>
        </ConfirmProvider>
      </ToastProvider>,
    );
    expect(screen.getByRole("button", { name: "Saved" })).toBeDisabled();
    await user.click(screen.getByRole("tab", { name: "YouTube" }));
    const title = screen.getByLabelText(/^Title/);
    await user.clear(title);
    await user.type(title, "Purring");
    await user.click(screen.getByRole("button", { name: "Save captions" }));
    expect(await screen.findByText("Captions saved")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Saved" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Approve" }));
    expect(await screen.findByText("Video approved")).toBeInTheDocument();
    expect(api.writes()).toEqual([
      { method: "PATCH", path: "/videos/a", body: { captions: { youtube: expect.objectContaining({ title: "Purring" }) } } },
      { method: "PATCH", path: "/videos/a", body: { status: "approved" } },
    ]);
  });
});
