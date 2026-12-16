/// <reference types="@testing-library/jest-dom/vitest" />
// The style editor's draft: Save sends the version the edits started from; a refusal (409) keeps the
// edits and loads the newer version so the editor can offer it; a newer version replaces the draft only
// while nothing is unsaved; restoring over unsaved edits asks first.
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { StyleDetailView } from "../../../../shared/contracts/styles";
import { defaultPackage } from "../../../../shared/domain/style";
import { reply, stubApi } from "../../../../tests/ui/fetch-stub";
import { clearQueryCache, getQueryData, setQueryData } from "../../lib/query";
import { ConfirmProvider, ToastProvider } from "../../ui";
import { styleKey } from "./api";
import { HistorySection } from "./components/editor/HistorySection";
import { useStyleDraft } from "./hooks";

const detail = (version: number, name: string): StyleDetailView => ({
  style: {
    id: "s1",
    slug: "clay",
    name,
    summary: "",
    scope: "library",
    project: null,
    originStyleId: null,
    originVersion: null,
    currentVersion: version,
    updatedAt: `2026-01-0${version}T00:00:00Z`,
    ownerId: null,
  },
  version,
  package: defaultPackage(),
  versions: [
    { version, note: "", created_by_kind: "user", created_by_name: "Ada", created_at: "2026-01-01T00:00:00Z" },
    { version: 1, note: "First", created_by_kind: "user", created_by_name: "Ada", created_at: "2026-01-01T00:00:00Z" },
  ].filter((v, i, all) => all.findIndex((x) => x.version === v.version) === i),
});

function Probe() {
  const d = useStyleDraft("s1");
  if (!d.draft || !d.data) return <p>Loading</p>;
  return (
    <>
      <input aria-label="Name" value={d.draft.name} onChange={(e) => d.edit({ name: e.target.value })} />
      <p>
        base {d.base} · {d.dirty ? "dirty" : "clean"} · {d.newer ? `newer ${d.latestVersion}` : "no newer"}
      </p>
      <button onClick={() => void d.save.run()}>Save</button>
      <HistorySection
        versions={d.data.versions}
        current={d.data.style.currentVersion}
        dirty={d.dirty}
        restoring={d.restore.pending}
        onRestore={(v) => void d.restore.run(v)}
      />
    </>
  );
}

const renderProbe = () => {
  render(
    <ToastProvider>
      <ConfirmProvider>
        <Probe />
      </ConfirmProvider>
    </ToastProvider>,
  );
  return userEvent.setup();
};

afterEach(() => {
  clearQueryCache();
  vi.restoreAllMocks();
});

describe("useStyleDraft", () => {
  it("saves with the version the edits started from", async () => {
    const api = stubApi({ "GET /styles/s1": detail(2, "Clay"), "PUT /styles/s1": detail(3, "Clay two") });
    const user = renderProbe();
    const name = await screen.findByRole("textbox", { name: "Name" });
    await user.type(name, " two");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Saved as version 3");
    const body = api.to("PUT /styles/s1")[0].body as { baseVersion: number; name: string };
    expect(body.baseVersion).toBe(2);
    expect(body.name).toBe("Clay two");
    expect(screen.getByText(/base 3 · clean/)).toBeInTheDocument();
  });

  it("keeps the edits on a 409 and offers the newer version the refusal loads", async () => {
    let served = detail(2, "Clay");
    stubApi({
      "GET /styles/s1": () => served,
      "PUT /styles/s1": () => {
        served = detail(3, "Clay by Claude");
        return reply(409, { error: "Version 3 was saved meanwhile." });
      },
    });
    const user = renderProbe();
    const name = await screen.findByRole("textbox", { name: "Name" });
    await user.type(name, " mine");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Version 3 was saved meanwhile.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(/newer 3/)).toBeInTheDocument());
    expect(name).toHaveValue("Clay mine");
    expect(screen.getByText(/base 2 · dirty/)).toBeInTheDocument();
  });

  it("takes a newer version while clean, and keeps the draft while dirty", async () => {
    stubApi({ "GET /styles/s1": detail(2, "Clay") });
    const user = renderProbe();
    const name = await screen.findByRole("textbox", { name: "Name" });

    act(() => setQueryData(styleKey("s1"), detail(3, "Clay v3")));
    expect(name).toHaveValue("Clay v3");
    expect(screen.getByText(/base 3 · clean · no newer/)).toBeInTheDocument();

    await user.type(name, "!");
    act(() => setQueryData(styleKey("s1"), detail(4, "Clay v4")));
    expect(name).toHaveValue("Clay v3!");
    expect(screen.getByText(/base 3 · dirty · newer 4/)).toBeInTheDocument();
    expect(getQueryData<StyleDetailView>(styleKey("s1"))?.style.currentVersion).toBe(4);
  });

  it("asks before restoring over unsaved edits", async () => {
    const api = stubApi({ "GET /styles/s1": detail(2, "Clay"), "POST /styles/s1/restore": detail(3, "Clay") });
    const user = renderProbe();
    await user.type(await screen.findByRole("textbox", { name: "Name" }), "!");
    await user.click(screen.getByRole("button", { name: "Restore" }));
    expect(await screen.findByText("You have unsaved changes. Restoring will discard them.")).toBeInTheDocument();
    expect(api.to("POST /styles/s1/restore")).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(api.to("POST /styles/s1/restore")).toHaveLength(0);
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue("Clay!");
  });
});
