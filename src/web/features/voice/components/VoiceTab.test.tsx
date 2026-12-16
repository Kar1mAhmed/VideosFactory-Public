/// <reference types="@testing-library/jest-dom/vitest" />
// The Voice tab: switching the service leaves the new form clean, and saving it sends only the voice
// settings changed there, never the old service (B1). A change saved elsewhere is taken while clean.
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ProjectSettings, ProjectView } from "../../../../../shared/contracts/projects";
import { reply, stubApi, type FetchCall } from "../../../../../tests/ui/fetch-stub";
import { clearQueryCache } from "../../../lib/query";
import { ToastProvider } from "../../../ui";
import { VoiceTab } from "./VoiceTab";

const settings: ProjectSettings = {
  videoLengthSec: 60,
  postsPerDay: 1,
  voiceId: "v1",
  voiceName: "Narrator",
  voiceModel: "eleven_v4",
  voiceStability: 0.5,
  voiceSimilarity: 0.75,
  voiceDirection: "",
  voiceProvider: "modal",
  voiceKeyId: "",
  localVoice: "",
  visuals: "auto",
  audience: "",
  tone: "",
  concept: "Ants",
  pillars: [],
  youtubeCategory: "22",
  requireScriptApproval: false,
};
const project = { id: "p1", language: "en", settings, updatedAt: "2026-01-01T00:00:00Z" } as ProjectView;

let n = 0;
/** The server: merges a PATCH's settings into the project and answers it, like the Worker. */
function server() {
  let current = project;
  return {
    patch: (call: FetchCall) => {
      const body = call.body as { settings?: Partial<ProjectSettings> };
      current = { ...current, settings: { ...current.settings, ...body.settings }, updatedAt: `2026-01-02T00:00:0${++n}Z` };
      return { project: current, setup: { done: 1, total: 1, items: [] } };
    },
  };
}

const ELSEWHERE = ["Faster", "Slower"];

function Harness({ initial }: { initial: ProjectView }) {
  const [p, setP] = useState(initial);
  const [k, setK] = useState(0);
  return (
    <>
      <VoiceTab project={p} onSaved={setP} />
      {/* Stands in for a refetch bringing a change saved elsewhere (Claude, another tab). */}
      <button
        onClick={() => {
          setP((cur) => ({ ...cur, settings: { ...cur.settings, voiceDirection: ELSEWHERE[k] }, updatedAt: `2026-02-0${k + 1}T00:00:00Z` }));
          setK(k + 1);
        }}
      >
        Changed elsewhere
      </button>
    </>
  );
}

const renderTab = () =>
  render(
    <ToastProvider>
      <MemoryRouter>
        <Harness initial={project} />
      </MemoryRouter>
    </ToastProvider>,
  );

const reads = {
  "GET /keys": { providers: [], keys: [] },
  "GET /voices*": { configured: true, keyName: null, voices: [], hasMore: false, nextPage: null, voice: null },
  "GET /voiceovers/voices": { voices: [], defaults: { en: "" } },
};

afterEach(() => {
  clearQueryCache();
  vi.restoreAllMocks();
});

describe("VoiceTab", () => {
  it("switches the service, leaves the new form clean, and a save sends only what changed there", async () => {
    const s = server();
    const api = stubApi({ ...reads, "PATCH /projects/p1": s.patch });
    const user = userEvent.setup();
    renderTab();

    await user.click(screen.getByRole("tab", { name: "ElevenLabs" }));
    await screen.findByText("Voiceovers now use ElevenLabs");
    expect(api.to("PATCH /projects/p1").map((c) => c.body)).toEqual([{ settings: { voiceProvider: "elevenlabs" } }]);
    expect(screen.getByRole("button", { name: "Save voice" })).toBeDisabled();
    expect(screen.queryByText("Unsaved changes")).not.toBeInTheDocument();

    const name = screen.getByRole("textbox", { name: /^Voice name/ });
    await user.clear(name);
    await user.type(name, "Host");
    await user.click(screen.getByRole("button", { name: "Save voice" }));
    await screen.findByText("Voice saved");
    expect(api.to("PATCH /projects/p1").map((c) => c.body)).toEqual([{ settings: { voiceProvider: "elevenlabs" } }, { settings: { voiceName: "Host" } }]);
    // The service stays ElevenLabs.
    expect(screen.getByRole("tab", { name: "ElevenLabs" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("button", { name: "Save voice" })).toBeDisabled();
  });

  it("takes a change made elsewhere while clean, and keeps the edits (saying so) while dirty", async () => {
    stubApi({ ...reads, "PATCH /projects/p1": () => reply(500, { error: "unused" }) });
    const user = userEvent.setup();
    renderTab();
    const direction = screen.getByRole("textbox", { name: /^Direction/ });

    await user.click(screen.getByRole("button", { name: "Changed elsewhere" }));
    expect(direction).toHaveValue("Faster");
    expect(screen.getByRole("button", { name: "Save voice" })).toBeDisabled();

    await user.type(direction, " and warm");
    await user.click(screen.getByRole("button", { name: "Changed elsewhere" }));
    await waitFor(() => expect(screen.getByText(/changed meanwhile/)).toBeInTheDocument());
    expect(direction).toHaveValue("Faster and warm");

    await user.click(screen.getByRole("button", { name: "Load it and drop my edits" }));
    expect(direction).toHaveValue("Slower");
    expect(screen.getByRole("button", { name: "Save voice" })).toBeDisabled();
  });
});
