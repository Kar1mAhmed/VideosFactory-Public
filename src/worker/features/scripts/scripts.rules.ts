// Pure rules of scripts: the text a script keeps, the rows of scripts Claude sends, the status
// after an edit, when a script may be produced, and how many scripts a request may ask for.
import { SCRIPT_STATUSES, type ScriptStatus } from "../../../../shared/contracts/scripts";
import type { ActorKind } from "../../platform/env";
import { fail } from "../../platform/errors";
import { newId } from "../../platform/ids";
import { text } from "../../platform/validate";
import type { NewScript, RequestRow, ScriptRow } from "./scripts.repo";

export const isScriptStatus = (v: unknown): v is ScriptStatus => SCRIPT_STATUSES.some((s) => s === v);

const MAX_BODY = 20000;
const MAX_SCRIPTS_PER_CALL = 50;
const MAX_REQUEST_COUNT = 30;

/** Script text: newlines normalised, trimmed, at most 20,000 characters. */
export const scriptBody = (v: unknown) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").trim().slice(0, MAX_BODY) : "");

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * The rows for scripts sent by Claude, or a 400 naming the first one without a title or text.
 * Scripts arrive approved, ready to produce, unless the project waits for a person's approval
 * (setting requireScriptApproval). A "full" request means the person said: no need to ask me, go
 * straight to the video, so its scripts arrive approved either way. Each gets its own millisecond,
 * which keeps the order they were sent in.
 */
export function newScriptRows(
  items: unknown[],
  projectId: string,
  request: Pick<RequestRow, "id" | "kind" | "created_by_name"> | null,
  ts: string,
  requireApproval = false,
): NewScript[] {
  const list = (Array.isArray(items) ? items : []).slice(0, MAX_SCRIPTS_PER_CALL);
  if (!list.length) throw fail(400, "Send at least one script.");
  const byRequest = request?.kind === "full";
  const auto = byRequest || !requireApproval;
  const decidedBy = byRequest ? `Auto: ${request.created_by_name} asked for no review` : auto ? AUTO_NO_APPROVAL : "";
  return list.map((entry, i) => {
    const item = isRecord(entry) ? entry : {};
    const title = text(item.title, 140);
    const script = scriptBody(item.body ?? item.script);
    if (!title) throw fail(400, `Script ${i + 1} has no title.`);
    if (!script) throw fail(400, `Script ${i + 1} ("${title}") has no text.`);
    const at = new Date(Date.parse(ts) + i).toISOString();
    return {
      id: newId("scr"),
      versionId: newId("sv"),
      projectId,
      title,
      body: script,
      notes: text(item.notes, 2000),
      status: auto ? "approved" : "review",
      requestId: request?.id ?? null,
      decidedBy,
      decidedAt: auto ? at : null,
      at,
    };
  });
}

/** Who "decided" a script that arrived approved because its project does not wait for approval. */
export const AUTO_NO_APPROVAL = "Auto: the project does not wait for approval";

/**
 * Claude's revision of a script not yet approved goes back to review, or straight to approved when
 * the project does not wait for a person's approval (a script a person rejected still goes back to
 * review); a person's own edit keeps the status.
 */
export function statusAfterEdit(current: ScriptStatus, actorKind: ActorKind, textChanged: boolean, requireApproval = true): ScriptStatus {
  if (actorKind !== "claude" || !textChanged || current === "approved") return current;
  return requireApproval || current === "rejected" ? "review" : "approved";
}

/** Why a script cannot be produced yet, or null when it can (approved, or already produced for a remake). */
export function notProducibleReason(row: Pick<ScriptRow, "title" | "status">): string | null {
  if (row.status === "approved" || row.status === "produced") return null;
  return `The script "${row.title}" is ${row.status === "review" ? "waiting for a person's review" : row.status === "changes" ? "waiting for changes a person asked for" : "rejected"}. Only approved scripts are produced.`;
}

/**
 * Why a script cannot be moved to `to`, or null when it can. "produced" follows the videos: a
 * script becomes produced when a video is registered with it, and leaves produced only once that
 * video is removed (then a person may send it back to approved, review or rejected).
 */
export function statusChangeRefusal(row: Pick<ScriptRow, "status" | "video_id" | "video_status">, to: ScriptStatus): string | null {
  const liveVideo = row.video_id && row.video_status != null ? row.video_id : null;
  if (to === "produced" && row.status !== "produced" && !liveVideo)
    return "A script becomes produced when a video is registered with it (add_video with its script_id); it cannot be set to produced by hand.";
  if (row.status === "produced" && to !== "produced" && liveVideo)
    return `The video \`${liveVideo}\` was made from this script, so it stays produced. Remove that video first, or write a new script.`;
  return null;
}

/**
 * What a Claude session needs before it changes a script's status, edits it at a person's request
 * or deletes it: the person's request, in their words. A person in the dashboard needs none.
 */
export function actionReason(v: unknown, actorKind: ActorKind): string {
  const reason = text(v, 500);
  if (actorKind === "claude" && !reason)
    throw fail(
      400,
      "Say in `reason` what the person asked for, in their words. You change a script's status, edit it outside a revision or delete it only when a person asks you to.",
    );
  return reason;
}

/** How many scripts a request asks for: a whole number from 1 to 30, or a 400. */
export function requestCount(v: unknown): number {
  const count = Math.round(Number(v));
  if (!Number.isFinite(count) || count < 1 || count > MAX_REQUEST_COUNT) throw fail(400, "Ask for between 1 and 30 scripts.");
  return count;
}
