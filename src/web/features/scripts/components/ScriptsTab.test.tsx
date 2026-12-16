/// <reference types="@testing-library/jest-dom/vitest" />
// The Scripts tab review, against the real API calls (fetch stubbed): keyboard decisions shown at
// once and sent as POST /scripts/:id/status, keys ignored while typing or with a dialog open, the
// focus moving on only once the server took a decision, and comments sent with their scope and quote.
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { ProjectView } from "../../../../../shared/contracts/projects";
import type { CommentInput, CommentView, ScriptStatus, ScriptView } from "../../../../../shared/contracts/scripts";
import { reply, stubApi, type FetchCall } from "../../../../../tests/ui/fetch-stub";
import { clearQueryCache } from "../../../lib/query";
import { ConfirmProvider, ToastProvider } from "../../../ui";
import { ScriptsTab } from "./ScriptsTab";

const script = (id: string, title: string, createdAt: string, status: ScriptStatus = "review"): ScriptView => ({
  id,
  projectId: "p1",
  projectName: "Ants",
  title,
  body: `${title} text`,
  notes: "",
  status,
  version: 1,
  words: 50,
  requestId: null,
  voiceover: null,
  video: null,
  decidedBy: "",
  decidedAt: null,
  createdByName: "Claude",
  createdAt,
  updatedAt: createdAt,
  openComments: 0,
  comments: 0,
});

const SCRIPTS = [script("s1", "First", "2026-01-01"), script("s2", "Second", "2026-01-02")];
const tab = (scripts = SCRIPTS) => ({ scripts, comments: [], requests: [] });

/** The server's answer to a status change: the script with its new status. */
const decided = (call: FetchCall) => {
  const id = call.path.split("/")[2];
  const s = SCRIPTS.find((x) => x.id === id) ?? SCRIPTS[0];
  return { script: { ...s, status: (call.body as { status: ScriptStatus }).status, decidedBy: "Ada" } };
};

const project = { id: "p1", slug: "p1", name: "Ants", customInstructions: "", settings: { videoLengthSec: 60 } } as unknown as ProjectView;

const renderTab = (url = "/") =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <ToastProvider>
        <ConfirmProvider>
          <ScriptsTab project={project} />
        </ConfirmProvider>
      </ToastProvider>
    </MemoryRouter>,
  );

const card = (title: string) => screen.getByRole("article", { name: title });

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  clearQueryCache();
  vi.restoreAllMocks();
  document.querySelectorAll(".modal-back").forEach((el) => el.remove());
});

describe("ScriptsTab", () => {
  it("moves with J and K, approves the focused script with A at once, and sends it", async () => {
    const api = stubApi({ "GET /projects/p1/scripts": tab(), "POST /scripts/s1/status": decided });
    const user = userEvent.setup();
    renderTab();
    await screen.findByRole("article", { name: "First" });
    expect(screen.getByRole("tab", { name: /To review/ })).toHaveAttribute("aria-selected", "true");

    await user.keyboard("j");
    expect(card("First")).toHaveClass("focused");
    await user.keyboard("j");
    expect(card("Second")).toHaveClass("focused");
    await user.keyboard("k");
    expect(card("First")).toHaveClass("focused");
    await user.keyboard("a");

    expect(within(card("First")).getByText("Approved")).toBeInTheDocument();
    expect(await screen.findByText('Approved "First"')).toBeInTheDocument();
    expect(api.writes()).toEqual([{ method: "POST", path: "/scripts/s1/status", body: { status: "approved" } }]);
    await waitFor(() => expect(card("Second")).toHaveClass("focused"));
    // Still listed under "To review" until the filter changes.
    expect(screen.getByRole("article", { name: "First" })).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: /To review/ }));
    expect(screen.queryByRole("article", { name: "First" })).not.toBeInTheDocument();
  });

  it("ignores J, K and A while typing in a field and while a dialog is open", async () => {
    const api = stubApi({ "GET /projects/p1/scripts": tab() });
    const user = userEvent.setup();
    renderTab();
    await screen.findByRole("article", { name: "First" });
    await user.keyboard("j");
    expect(card("First")).toHaveClass("focused");

    const box = within(card("First")).getByRole("textbox", { name: "Comment" });
    await user.click(box);
    await user.keyboard("jka");
    expect(box).toHaveValue("jka");
    expect(card("First")).toHaveClass("focused");
    await user.clear(box);
    box.blur();

    const dialog = document.createElement("div");
    dialog.className = "modal-back";
    document.body.appendChild(dialog);
    await user.keyboard("ja");
    expect(card("First")).toHaveClass("focused");
    expect(within(card("First")).getByText("To review")).toBeInTheDocument();
    expect(api.writes()).toEqual([]);
  });

  it("leaves A alone when the focused script cannot be decided", async () => {
    const api = stubApi({ "GET /projects/p1/scripts": tab([script("s1", "First", "2026-01-01", "approved")]) });
    const user = userEvent.setup();
    renderTab("/?filter=all");
    await screen.findByRole("article", { name: "First" });
    await user.keyboard("j");
    expect(card("First")).toHaveClass("focused");

    const a = new KeyboardEvent("keydown", { key: "a", bubbles: true, cancelable: true });
    document.body.dispatchEvent(a);
    expect(a.defaultPrevented).toBe(false);
    const j = new KeyboardEvent("keydown", { key: "j", bubbles: true, cancelable: true });
    document.body.dispatchEvent(j);
    expect(j.defaultPrevented).toBe(true);
    expect(api.writes()).toEqual([]);
  });

  it("moves the focus on only once the server took the decision", async () => {
    let answer: (r: Response) => void = () => {};
    stubApi({
      "GET /projects/p1/scripts": tab(),
      "POST /scripts/s1/status": () => new Promise<Response>((resolve) => (answer = resolve)),
    });
    const user = userEvent.setup();
    renderTab();
    await screen.findByRole("article", { name: "First" });
    await user.keyboard("ja");
    // Shown at once, but the focus waits for the answer.
    expect(within(card("First")).getByText("Approved")).toBeInTheDocument();
    expect(card("First")).toHaveClass("focused");
    answer(reply(200, { script: { ...SCRIPTS[0], status: "approved" } }));
    await waitFor(() => expect(card("Second")).toHaveClass("focused"));
  });

  it("puts the status back, says why and keeps the focus when the server refuses", async () => {
    stubApi({ "GET /projects/p1/scripts": tab(), "POST /scripts/s1/status": reply(409, { error: "Only a person can do that." }) });
    const user = userEvent.setup();
    renderTab();
    await screen.findByRole("article", { name: "First" });
    await user.keyboard("jr");
    expect(await screen.findByText("Only a person can do that.")).toBeInTheDocument();
    expect(within(card("First")).getByText("To review")).toBeInTheDocument();
    expect(card("First")).toHaveClass("focused");
  });

  it("deletes a script after asking, and takes it off the list", async () => {
    const api = stubApi({ "GET /projects/p1/scripts": tab(), "DELETE /scripts/s1": { ok: true } });
    const user = userEvent.setup();
    renderTab();
    await screen.findByRole("article", { name: "First" });
    await user.click(within(card("First")).getByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(/A Claude session can bring it back/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Delete script" }));
    expect(await screen.findByText('Deleted "First"')).toBeInTheDocument();
    expect(screen.queryByRole("article", { name: "First" })).not.toBeInTheDocument();
    expect(screen.getByRole("article", { name: "Second" })).toBeInTheDocument();
    expect(api.writes()).toEqual([{ method: "DELETE", path: "/scripts/s1", body: undefined }]);
  });

  it("sends a comment with the quoted words, for every script when ticked, and marks the script 'Changes asked'", async () => {
    const api = stubApi({
      "GET /projects/p1/scripts": tab(),
      "POST /projects/p1/comments": (call: FetchCall) => {
        const input = call.body as CommentInput;
        const comment: CommentView = {
          id: "c1",
          projectId: "p1",
          scriptId: input.scriptId ?? null,
          scriptTitle: "First",
          scope: input.scope ?? "script",
          quote: input.quote ?? "",
          body: input.body,
          status: "open",
          reply: "",
          appliedToProject: false,
          authorKind: "user",
          authorName: "Ada",
          resolvedBy: "",
          createdAt: "2026-01-03",
          resolvedAt: null,
        };
        return { comment };
      },
    });
    const user = userEvent.setup();
    renderTab();
    await screen.findByRole("article", { name: "First" });

    vi.spyOn(window, "getSelection").mockReturnValue({ toString: () => "First text" } as Selection);
    fireEvent.mouseUp(within(card("First")).getByText("First text"));
    expect(within(card("First")).getByText(/On the words:/)).toBeInTheDocument();

    await user.type(within(card("First")).getByRole("textbox", { name: "Comment" }), "Shorter please");
    await user.click(within(card("First")).getByRole("checkbox", { name: "Applies to every script" }));
    await user.click(within(card("First")).getByRole("button", { name: "Send comment" }));

    expect(await within(card("First")).findByText("Changes asked")).toBeInTheDocument();
    expect(within(card("First")).getByText("Shorter please")).toBeInTheDocument();
    expect(api.writes()).toEqual([
      { method: "POST", path: "/projects/p1/comments", body: { scriptId: "s1", scope: "project", quote: "First text", body: "Shorter please" } },
    ]);
  });
});
