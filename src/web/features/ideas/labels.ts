// What an idea's status looks like and what a status action does to it. `predictStatus` mirrors the
// server's rule closely enough to show the change at once; the server's answer then replaces it.
import type { IdeaAction, IdeaStatus, IdeaStatusInput, IdeaView } from "../../../../shared/contracts/ideas";
import { PLATFORM_LABELS } from "../../../../shared/domain/platforms";
import { when } from "../../lib/format";
import type { ChipTone } from "../../ui";

export const STATUS_WORDS: Record<IdeaStatus, { label: string; chip: ChipTone }> = {
  open: { label: "Open", chip: "soft" },
  in_progress: { label: "In progress", chip: "warn" },
  done: { label: "Done", chip: "ok" },
  dropped: { label: "Dropped", chip: "line" },
};

/** Where an idea's reel was seen: the publishing platforms, X, or any other link. */
export const PLATFORM_NAMES: Record<string, string> = { ...PLATFORM_LABELS, x: "X", web: "Link" };

/** One line under the status: who has it, since when, or why it stopped. */
export const statusLine = (i: IdeaView) =>
  i.status === "in_progress"
    ? `${i.assigneeName ?? "Someone"} is working on it${i.claimedAt ? ` since ${when(i.claimedAt)}` : ""}`
    : i.status === "done"
      ? `Done${i.closedAt ? ` ${when(i.closedAt)}` : ""}${i.assigneeName ? ` by ${i.assigneeName}` : ""}`
      : i.status === "dropped"
        ? `Dropped${i.dropReason ? `: ${i.dropReason}` : ""}`
        : "Nobody has taken it yet";

/** The toast after a status action. */
export const STATUS_DONE: Record<IdeaAction, string> = {
  claim: "It is yours",
  release: "Released; it is open again",
  done: "Marked done",
  drop: "Dropped",
  reopen: "Reopened",
};

/** The idea as it will be after `input`, done by `me` at `at`. */
export function predictStatus(idea: IdeaView, input: IdeaStatusInput, me: { id: string; name: string }, at: string): IdeaView {
  switch (input.action) {
    case "claim":
      return { ...idea, status: "in_progress", assigneeId: me.id, assigneeName: me.name, claimedAt: at, closedAt: null };
    case "release":
      return { ...idea, status: "open", assigneeId: null, assigneeName: null, claimedAt: null };
    case "done":
      return {
        ...idea,
        status: "done",
        assigneeId: idea.assigneeId ?? me.id,
        assigneeName: idea.assigneeName ?? me.name,
        closedAt: at,
        result: input.result || idea.result,
      };
    case "drop":
      return { ...idea, status: "dropped", assigneeId: null, assigneeName: null, claimedAt: null, closedAt: at, dropReason: input.reason ?? "" };
    case "reopen":
      return { ...idea, status: "open", assigneeId: null, assigneeName: null, claimedAt: null, closedAt: null, dropReason: "", result: "" };
  }
}
