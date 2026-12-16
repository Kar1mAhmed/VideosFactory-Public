// The ideas board: reels someone saw and wants the team to make something like later.
// Each idea has a number, a link, a few pictures (one is the cover), a description, a
// status and who is working on it, plus a thread of notes. People use it in the
// dashboard; Claude reads, adds and claims ideas through MCP (ideas.mcp.ts).
// The status rules are in ideas.rules.ts, the pictures in pictures.service.ts.

import { IDEA_ACTIONS, MAX_IDEA_IMAGES, type IdeaAction } from "../../../../shared/contracts/ideas";
import { fetchYoutubeThumbnail } from "../../integrations/youtube-thumbnails";
import { parseJson } from "../../platform/db";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { newId } from "../../platform/ids";
import { now } from "../../platform/time";
import { text } from "../../platform/validate";
import { logActivity } from "../activity";
import { findActiveUser } from "../auth";
import { findTokenCreator } from "../settings";
import {
  type IdeaImageRow,
  type IdeaNoteRow,
  type IdeaRow,
  archiveIdeaRow,
  deleteIdeaImage,
  findFirstIdeaImageId,
  findIdeaById,
  findIdeaByNumber,
  ideaImageBelongs,
  insertIdea,
  insertIdeaNote,
  listActiveIdeas,
  listIdeaImages,
  listIdeaNotes,
  setIdeaCover,
  touchIdea,
  updateIdeaFields,
  updateIdeaStatus,
} from "./ideas.repo";
import { type IdeaPerson, ideaLink, ideaRef, matchesQuery, isIdeaAction, nextIdeaState, statusEventText, storedStatus, tagsOf } from "./ideas.rules";
import { addIdeaImage } from "./pictures.service";

export type { IdeaRow } from "./ideas.repo";

/** One idea with its pictures and its thread of notes. */
export interface LoadedIdea {
  row: IdeaRow;
  images: IdeaImageRow[];
  notes: IdeaNoteRow[];
}

/** Active ideas, newest first, filtered by status, assignee and words. */
export async function listIdeas(env: Env, f: { status?: string; query?: string; assignee?: string } = {}): Promise<IdeaRow[]> {
  const rows = await listActiveIdeas(env.DB, { status: f.status, assignee: f.assignee });
  return rows.filter((r) => matchesQuery({ ...r, tags: parseJson<string[]>(r.tags_json, []) }, f.query));
}

export async function getIdeaRow(env: Env, ref: unknown): Promise<IdeaRow> {
  const r = ideaRef(ref);
  const row = "number" in r ? await findIdeaByNumber(env.DB, r.number) : await findIdeaById(env.DB, r.id);
  if (!row) throw fail(404, `There is no idea ${"number" in r ? `#${r.number}` : r.id}.`);
  return row;
}

/** An idea with its picture rows (with their storage keys) and its thread. */
export async function loadIdea(env: Env, row: IdeaRow): Promise<LoadedIdea> {
  const [images, notes] = await Promise.all([listIdeaImages(env.DB, row.id), listIdeaNotes(env.DB, row.id)]);
  return { row, images, notes };
}

/** The idea as it is now, by id or number, with its pictures and thread. */
export async function getIdea(env: Env, ref: unknown): Promise<LoadedIdea> {
  return loadIdea(env, await getIdeaRow(env, ref));
}

// ---- who is acting ----

// A person in the dashboard is themselves. Claude acts for the person who made its token,
// so an idea Claude claims shows that person's name. Claude is never treated as an admin.
export async function ideaPerson(env: Env, actor: Actor, admin = false): Promise<IdeaPerson> {
  if (!actor.id) throw fail(403, "Sign in to change ideas.");
  if (actor.kind !== "claude") return { id: actor.id, admin };
  const creator = await findTokenCreator(env, actor.id);
  const owner = creator ? await findActiveUser(env, creator) : null;
  return { id: owner?.id ?? actor.id, admin: false };
}

// ---- writes ----

export async function addIdeaNote(env: Env, ideaId: string, body: string, actor: Actor, kind: "note" | "event" = "note"): Promise<void> {
  const b = text(body, 4000);
  if (!b) throw fail(400, "Write the note first.");
  await insertIdeaNote(env.DB, { id: newId("idn"), ideaId, body: b, kind, at: now() }, actor);
  if (kind === "note") await touchIdea(env.DB, ideaId, now());
}

/** Insert the idea, retrying when two ideas take the same next number at once. */
async function insertWithNumber(env: Env, idea: Parameters<typeof insertIdea>[1]): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      await insertIdea(env.DB, idea);
      return;
    } catch (e) {
      if (attempt >= 3 || !String(e).includes("UNIQUE")) throw e;
    }
  }
}

/**
 * A new idea with the next number. Pictures already uploaded are attached by key; without
 * pictures, a YouTube link brings its thumbnail as the cover. Logged.
 */
export async function createIdea(env: Env, input: Record<string, unknown>, actor: Actor): Promise<IdeaRow> {
  const title = text(input.title, 140);
  if (!title) throw fail(400, "Give the idea a title.");
  const link = ideaLink(input.url);
  const id = newId("ida");
  await insertWithNumber(env, {
    id,
    title,
    description: text(input.description, 6000),
    url: link.url,
    platform: link.platform,
    tagsJson: JSON.stringify(tagsOf(input.tags)),
    createdBy: actor.id,
    at: now(),
  });
  const slot = { id, cover_id: null as string | null };
  const keys = Array.isArray(input.images) ? input.images.slice(0, MAX_IDEA_IMAGES) : [];
  for (const k of keys) {
    const img = (k ?? {}) as Record<string, unknown>;
    await addIdeaImage(env, { idea: slot, file: { key: text(img.key, 120) }, width: img.width, height: img.height, cover: img.cover === true }, actor);
  }
  if (!keys.length && link.youtubeId) {
    const thumb = await fetchYoutubeThumbnail(link.youtubeId);
    if (thumb) await addIdeaImage(env, { idea: slot, file: thumb, caption: "YouTube thumbnail" }, actor).catch(() => null);
  }
  const row = await getIdeaRow(env, id);
  await logActivity(env, actor, { action: "created", entityType: "idea", entityId: row.id, summary: `Added idea #${row.number} ${row.title}` });
  return row;
}

export async function updateIdea(env: Env, ref: unknown, input: Record<string, unknown>): Promise<IdeaRow> {
  const row = await getIdeaRow(env, ref);
  const has = (k: string) => input[k] !== undefined;
  const title = has("title") ? text(input.title, 140) : row.title;
  if (!title) throw fail(400, "Give the idea a title.");
  const link = has("url") ? ideaLink(input.url) : { url: row.url, platform: row.platform };
  let cover = row.cover_id;
  if (has("coverId")) {
    const c = text(input.coverId, 40);
    if (!(await ideaImageBelongs(env.DB, c, row.id))) throw fail(400, "That picture is not part of this idea.");
    cover = c;
  }
  await updateIdeaFields(env.DB, row.id, {
    title,
    description: has("description") ? text(input.description, 6000) : row.description,
    url: link.url,
    platform: link.platform,
    tagsJson: has("tags") ? JSON.stringify(tagsOf(input.tags)) : row.tags_json,
    result: has("result") ? text(input.result, 400) : row.result,
    coverId: cover,
    at: now(),
  });
  return getIdeaRow(env, row.id);
}

// Move an idea between statuses by the rules in ideas.rules.ts, note it in the thread and the activity log.
export async function changeIdeaStatus(
  env: Env,
  request: { ref: unknown; action: unknown; admin?: boolean; takeOver?: boolean; reason?: string; result?: string; note?: string },
  actor: Actor,
): Promise<IdeaRow> {
  const { action, ...opts } = request;
  if (!isIdeaAction(action)) throw fail(400, `Say what to do: ${IDEA_ACTIONS.join(", ")}.`);
  const row = await getIdeaRow(env, request.ref);
  const who = await ideaPerson(env, actor, opts.admin);
  const next = nextIdeaState({ status: row.status, assigneeId: row.assignee_id }, action, who, opts);
  const input = { result: text(opts.result, 400), reason: text(opts.reason, 400) };
  // only write when the state really changes, and only from the state that was read
  if (next.status !== row.status || next.assigneeId !== row.assignee_id || (action === "done" && input.result)) {
    const ts = now();
    const changed = await updateIdeaStatus(
      env.DB,
      row.id,
      { status: row.status, assigneeId: row.assignee_id },
      { ...next, ...storedStatus(row, next, action, input, ts), at: ts },
    );
    if (!changed) throw fail(409, "Someone changed this idea a moment ago. Look at it again.");
    const said = statusEventText(action, row.status === "in_progress", input);
    await addIdeaNote(env, row.id, `${actor.name} ${said}.`, actor, "event");
    await logActivity(env, actor, { action: "saved", entityType: "idea", entityId: row.id, summary: `Idea #${row.number} ${row.title}: ${said}` });
  }
  if (opts.note?.trim()) await addIdeaNote(env, row.id, opts.note, actor);
  return getIdeaRow(env, row.id);
}

/** set_idea_status: open releases an idea in progress or reopens a closed one. */
export async function setIdeaStatus(
  env: Env,
  input: { ref: unknown; status: string; result?: string; reason?: string; note?: string },
  actor: Actor,
): Promise<IdeaRow> {
  const { ref, status, ...opts } = input;
  const cur = await getIdeaRow(env, ref);
  const action: IdeaAction | null =
    status === "done" ? "done" : status === "dropped" ? "drop" : status === "open" ? (cur.status === "in_progress" ? "release" : "reopen") : null;
  if (!action) throw fail(400, "Set status to open, done or dropped.");
  return changeIdeaStatus(env, { ref: cur.id, action, ...opts }, actor);
}

/** Take a picture off an idea; when it was the cover, the first remaining picture becomes the cover. */
export async function removeIdeaImage(env: Env, ref: unknown, imageId: string): Promise<void> {
  const row = await getIdeaRow(env, ref);
  if (!(await deleteIdeaImage(env.DB, imageId, row.id))) throw fail(404, "That picture is not part of this idea.");
  if (row.cover_id === imageId) await setIdeaCover(env.DB, row.id, await findFirstIdeaImageId(env.DB, row.id), now());
}

/** Only the person who added an idea, or an admin, deletes it. Logged. */
export async function archiveIdea(env: Env, ref: unknown, actor: Actor, admin: boolean): Promise<IdeaRow> {
  const row = await getIdeaRow(env, ref);
  if (!admin && row.created_by !== actor.id) throw fail(403, "Only the person who added an idea, or an admin, can delete it. Drop it instead.");
  await archiveIdeaRow(env.DB, row.id, now());
  await logActivity(env, actor, { action: "removed", entityType: "idea", entityId: row.id, summary: `Deleted idea #${row.number} ${row.title}` });
  return row;
}
