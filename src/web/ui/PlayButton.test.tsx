/// <reference types="@testing-library/jest-dom/vitest" />
// The play button: one sound at a time in the whole dashboard, loading until it plays.
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlayButton, stopPlayback } from "./PlayButton";

describe("PlayButton", () => {
  beforeEach(() => {
    vi.spyOn(window.HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    vi.spyOn(window.HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  });
  afterEach(() => {
    act(() => stopPlayback());
    vi.restoreAllMocks();
  });

  it("plays one thing at a time: starting another stops the first", async () => {
    const user = userEvent.setup();
    render(
      <>
        <PlayButton src="/a.mp3" label="Bell" />
        <PlayButton src="/b.mp3" label="Drum" />
      </>,
    );
    await user.click(screen.getByRole("button", { name: "Play Bell" }));
    expect(await screen.findByRole("button", { name: "Stop Bell" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Play Drum" }));
    expect(await screen.findByRole("button", { name: "Stop Drum" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Play Bell" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Stop Drum" }));
    expect(screen.getByRole("button", { name: "Play Drum" })).toBeInTheDocument();
  });

  it("shows it is loading until the audio starts", async () => {
    let start: () => void = () => {};
    vi.mocked(window.HTMLMediaElement.prototype.play).mockReturnValue(new Promise<void>((resolve) => (start = resolve)));
    const user = userEvent.setup();
    render(<PlayButton src="/c.mp3" label="Whoosh" />);
    await user.click(screen.getByRole("button", { name: "Play Whoosh" }));
    expect(screen.getByRole("button", { name: "Stop Whoosh" })).toHaveAttribute("aria-busy", "true");
    await act(async () => start());
    expect(screen.getByRole("button", { name: "Stop Whoosh" })).not.toHaveAttribute("aria-busy");
  });

  it("gives way when another player on the page starts", async () => {
    const user = userEvent.setup();
    render(
      <>
        <PlayButton src="/d.mp3" label="Pop" />
        <video data-testid="video" />
      </>,
    );
    await user.click(screen.getByRole("button", { name: "Play Pop" }));
    await screen.findByRole("button", { name: "Stop Pop" });
    act(() => {
      screen.getByTestId("video").dispatchEvent(new Event("play"));
    });
    expect(screen.getByRole("button", { name: "Play Pop" })).toBeInTheDocument();
  });

  it("does not start the row's own click", async () => {
    const user = userEvent.setup();
    const onRow = vi.fn();
    render(
      <div onClick={onRow}>
        <PlayButton src="/e.mp3" label="Tick" />
      </div>,
    );
    await user.click(screen.getByRole("button", { name: "Play Tick" }));
    expect(onRow).not.toHaveBeenCalled();
  });
});
