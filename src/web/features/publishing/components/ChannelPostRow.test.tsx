/// <reference types="@testing-library/jest-dom/vitest" />
// A channel's post row: asks before posting, posts once, never claims an upload early.
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChannelPost } from "../../../../../shared/domain/publishing";
import { ConfirmProvider, ToastProvider } from "../../../ui";
import { ChannelPostRow } from "./ChannelPostRow";

const scheduled: ChannelPost = {
  accountId: "acc1",
  accountName: "Cats daily",
  state: "scheduled",
  publicationId: "pub1",
  manualId: null,
  url: null,
  at: "2099-01-01T10:00:00Z",
  error: "",
  views: null,
  privacy: "public",
  retryCount: 0,
};

const video = { id: "vid1", title: "Why cats purr" };

function renderRow(channel: ChannelPost, onChanged = vi.fn()) {
  render(
    <ToastProvider>
      <ConfirmProvider>
        <ul>
          <ChannelPostRow channel={channel} platform="youtube" video={video} onChanged={onChanged} />
        </ul>
      </ConfirmProvider>
    </ToastProvider>,
  );
  return onChanged;
}

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const reply = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

describe("ChannelPostRow", () => {
  it("asks before posting, in the post's words, and sends nothing when cancelled", async () => {
    const user = userEvent.setup();
    renderRow(scheduled);
    await user.click(screen.getByRole("button", { name: "Post now" }));
    const dialog = screen.getByRole("alertdialog", { name: "Post now?" });
    expect(dialog).toHaveTextContent('Upload "Why cats purr" to Cats daily on YouTube now? It goes live publicly');
    await user.click(within("alertdialog", "Cancel"));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts once however often it is clicked, and does not claim the upload before the server does", async () => {
    let finish: (r: Response) => void = () => {};
    fetchMock.mockImplementation(() => new Promise<Response>((r) => (finish = r)));
    const user = userEvent.setup();
    const onChanged = renderRow(scheduled);

    await user.click(screen.getByRole("button", { name: "Post now" }));
    await user.click(within("alertdialog", "Post now"));
    const button = screen.getByRole("button", { name: "Post now" });
    await waitFor(() => expect(button).toHaveAttribute("aria-busy", "true"));
    // A second click while the upload runs does nothing.
    await user.click(button);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/publications/pub1/publish");
    // The row still says what the server last said: scheduled, not uploading.
    expect(screen.queryByText("Uploading now")).toBeNull();
    // The other actions of the row wait.
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();

    finish(reply({ publication: { status: "posted", error: "" } }));
    expect(await screen.findByText("Posted to Cats daily")).toBeInTheDocument();
    expect(onChanged).toHaveBeenCalled();
  });

  it("says in plain words why the post failed", async () => {
    fetchMock.mockResolvedValue(reply({ publication: { status: "failed", error: "YouTube upload failed (403): quotaExceeded" } }));
    const user = userEvent.setup();
    renderRow(scheduled);
    await user.click(screen.getByRole("button", { name: "Post now" }));
    await user.click(within("alertdialog", "Post now"));
    // In plain words, with what to do.
    expect(await screen.findByText(/YouTube's daily upload allowance for our app is used up\. It resets every day/)).toBeInTheDocument();
  });

  it("says Uploading when the server reports the upload", () => {
    renderRow({ ...scheduled, state: "posting" });
    expect(screen.getByText("Uploading now")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Post now" })).toBeNull();
  });
});

/** The button with this name inside the open dialog. */
function within(role: "alertdialog", name: string) {
  const dialog = screen.getByRole(role);
  const button = [...dialog.querySelectorAll("button")].find((b) => b.textContent === name);
  if (!button) throw new Error(`No "${name}" button in the dialog`);
  return button;
}
