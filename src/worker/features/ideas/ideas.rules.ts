// Pure rules of the ideas board: who may move an idea between statuses, what the stored row
// becomes, what a link is, and how a person names an idea.
//
// Status rules (nextIdeaState): anyone claims an open idea; only the person who has it,
// or an admin, releases it, marks it done or drops it; an admin may take it over; a
// done or dropped idea is reopened before anyone claims it again.
import { IDEA_ACTIONS, type IdeaAction, type IdeaStatus } from "../../../../shared/contracts/ideas";
import { fail } from "../../platform/errors";
import { text } from "../../platform/validate";

export const STATUS_WORD: Record<IdeaStatus, string> = { open: "open", in_progress: "in progress", done: "done", dropped: "dropped" };

export interface IdeaState {
  status: IdeaStatus;
  assigneeId: string | null;
}
export interface IdeaPerson {
  id: string;
  admin: boolean;
}

export function nextIdeaState(cur: IdeaState, action: IdeaAction, who: IdeaPerson, opts: { takeOver?: boolean; reason?: string } = {}): IdeaState {
  const mine = cur.assigneeId === who.id;
  const busy = cur.status === "in_progress" && !mine;
  const onlyThem = "Only the person working on it, or an admin, can do that. Leave a note on the idea instead.";
  switch (action) {
    case "claim":
      if (cur.status === "done" || cur.status === "dropped")
        throw fail(409, `This idea is ${STATUS_WORD[cur.status]}. Reopen it first if it is worth another go.`);
      if (mine) return cur;
      if (busy) {
        if (!opts.takeOver) throw fail(409, "Someone is already working on this idea. Ask them, or an admin can take it over.");
        if (!who.admin) throw fail(403, "Only an admin can take over an idea someone else is working on.");
      }
      return { status: "in_progress", assigneeId: who.id };
    case "release":
      if (cur.status !== "in_progress") throw fail(409, "There is nobody working on this idea, so there is nothing to release.");
      if (!mine && !who.admin) throw fail(403, onlyThem);
      return { status: "open", assigneeId: null };
    case "done":
      if (cur.status === "done") return cur;
      if (cur.status === "dropped") throw fail(409, "This idea was dropped. Reopen it first.");
      if (busy && !who.admin) throw fail(403, onlyThem);
      return { status: "done", assigneeId: cur.assigneeId ?? who.id };
    case "drop":
      if (!opts.reason?.trim()) throw fail(400, "Give a short reason for dropping it, so nobody adds it again.");
      if (cur.status === "dropped") return cur;
      if (busy && !who.admin) throw fail(403, onlyThem);
      return { status: "dropped", assigneeId: null };
    case "reopen":
      if (cur.status === "open" || cur.status === "in_progress") throw fail(409, "This idea is already open.");
      return { status: "open", assigneeId: null };
  }
}

/** The fields an idea row stores after `action` moved it from `row` to `next` at `ts`. */
export function storedStatus(
  row: { status: IdeaStatus; assignee_id: string | null; claimed_at: string | null; result: string; drop_reason: string },
  next: IdeaState,
  action: IdeaAction,
  input: { result: string; reason: string },
  ts: string,
): { claimedAt: string | null; result: string; dropReason: string; closedAt: string | null } {
  return {
    claimedAt: next.status === "in_progress" ? (next.assigneeId === row.assignee_id ? row.claimed_at : ts) : next.status === "done" ? row.claimed_at : null,
    result: action === "done" && input.result ? input.result : action === "reopen" ? "" : row.result,
    dropReason: action === "drop" ? input.reason : action === "reopen" ? "" : row.drop_reason,
    closedAt: next.status === "done" || next.status === "dropped" ? ts : null,
  };
}

/** What the thread says happened, after the actor's name. */
export function statusEventText(action: IdeaAction, wasInProgress: boolean, input: { result: string; reason: string }): string {
  const said: Record<IdeaAction, string> = {
    claim: wasInProgress ? "took it over" : "started working on it",
    release: "released it; it is open again",
    done: `marked it done${input.result ? `: ${input.result}` : ""}`,
    drop: `dropped it: ${input.reason}`,
    reopen: "reopened it",
  };
  return said[action];
}

const PLATFORMS: [RegExp, string][] = [
  [/(^|\.)(youtube\.com|youtu\.be)$/, "youtube"],
  [/(^|\.)instagram\.com$/, "instagram"],
  [/(^|\.)tiktok\.com$/, "tiktok"],
  [/(^|\.)(facebook\.com|fb\.watch)$/, "facebook"],
  [/(^|\.)(x\.com|twitter\.com)$/, "x"],
];

export function ideaLink(raw: unknown): { url: string; platform: string; youtubeId: string | null } {
  const s = text(raw, 600);
  if (!s) return { url: "", platform: "", youtubeId: null };
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    throw fail(400, "That is not a web link. Paste the reel's address, starting with https://.");
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") throw fail(400, "That is not a web link. Paste the reel's address, starting with https://.");
  const host = u.hostname.toLowerCase();
  const platform = PLATFORMS.find(([re]) => re.test(host))?.[1] ?? "web";
  let youtubeId: string | null = null;
  if (platform === "youtube") {
    const m = host.endsWith("youtu.be") ? u.pathname.match(/^\/([\w-]{11})/) : u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{11})/);
    youtubeId = m?.[1] ?? (/^[\w-]{11}$/.test(u.searchParams.get("v") ?? "") ? u.searchParams.get("v") : null);
  }
  return { url: u.toString(), platform, youtubeId };
}

export function ideaRef(raw: unknown): { number: number } | { id: string } {
  if (typeof raw === "number" && Number.isInteger(raw) && raw > 0) return { number: raw };
  const s = text(raw, 60);
  const m = s.match(/^(?:idea\s*)?#?\s*(\d{1,7})$/i);
  if (m) return { number: Number(m[1]) };
  if (/^ida_[a-z0-9]+$/i.test(s)) return { id: s };
  throw fail(400, "Which idea? Give its number, like 12 or #12.");
}

/** Tags: lower-cased, at most 30 characters each, no repeats, at most 12. */
export const tagsOf = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.map((t) => text(t, 30).toLowerCase()).filter(Boolean))].slice(0, 12) : []);

/** A picture's width or height: a positive whole number under 40,000, else null. */
export const dimension = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v > 0 && v < 40_000 ? Math.round(v) : null);

/** Words to find, each in the idea's title, description, tags, link or result (case ignored). */
export function matchesQuery(i: { title: string; description: string; tags: string[]; url: string; result: string }, query: string | undefined): boolean {
  const words = (query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  return words.every((w) => `${i.title} ${i.description} ${i.tags.join(" ")} ${i.url} ${i.result}`.toLowerCase().includes(w));
}

/** Whether `v` is one of the status moves an idea knows. */
export const isIdeaAction = (v: unknown): v is IdeaAction => IDEA_ACTIONS.some((a) => a === v);
