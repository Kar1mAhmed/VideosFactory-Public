/// <reference types="@testing-library/jest-dom/vitest" />
// Send to channels on a video's Platforms tab: the team goes to the Publishing page; a creator, who
// has no Publishing page, gets the send dialog in place with the channels of the video's project.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SessionUserView } from "../../../../../shared/contracts/auth";
import type { VideoWithPublishState } from "../../../../../shared/contracts/media";
import { stubApi } from "../../../../../tests/ui/fetch-stub";
import { clearQueryCache } from "../../../lib/query";
import { ConfirmProvider, ToastProvider } from "../../../ui";
import { AuthContext } from "../../auth";
import { SendToChannels } from "./SendToChannels";

const video = {
  id: "v1",
  projectId: "p1",
  projectName: "Cara's cats",
  title: "Why cats purr",
  description: "",
  status: "approved",
  durationMs: 30000,
  width: 1080,
  height: 1920,
  fps: 30,
  hasFile: true,
  hasPoster: false,
  captions: {},
  platforms: [],
  publications: [],
} as unknown as VideoWithPublishState;

const user = (kind: SessionUserView["kind"]) => ({ id: "u1", name: "Cara", role: "member", kind, claudeAccess: true }) as SessionUserView;

const renderAs = (kind: SessionUserView["kind"]) =>
  render(
    <AuthContext.Provider value={{ user: user(kind), refresh: async () => {} }}>
      <ToastProvider>
        <ConfirmProvider>
          <MemoryRouter>
            <SendToChannels video={video} onSent={() => {}} />
          </MemoryRouter>
        </ConfirmProvider>
      </ToastProvider>
    </AuthContext.Provider>,
  );

afterEach(() => {
  clearQueryCache();
  vi.restoreAllMocks();
});

describe("SendToChannels", () => {
  it("takes the team to the Publishing page with the send dialog", () => {
    const api = stubApi({});
    renderAs("team");
    expect(screen.getByRole("link", { name: "Send to channels" })).toHaveAttribute("href", "/publishing?view=ready&send=v1");
    expect(api.calls).toHaveLength(0);
  });

  it("opens the send dialog in place for a creator, with their project's channels", async () => {
    const api = stubApi({
      "GET /social-accounts?project=p1": {
        accounts: [{ id: "acc_yt", projectId: "p1", projectName: "Cara's cats", platform: "youtube", displayName: "Cara YT", status: "connected" }],
        googleReady: true,
      },
      "GET /videos/v1/checks": { checks: [] },
    });
    const person = userEvent.setup();
    renderAs("creator");
    await person.click(screen.getByRole("button", { name: "Send to channels" }));
    expect(await screen.findByRole("dialog", { name: "Why cats purr" })).toBeInTheDocument();
    expect(screen.getByText(/Cara YT/)).toBeInTheDocument();
    expect(api.to("GET /social-accounts?project=p1")).toHaveLength(1);
    expect(api.writes()).toHaveLength(0);
  });
});
