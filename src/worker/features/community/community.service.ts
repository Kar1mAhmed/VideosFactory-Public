// The community: posts from the Claude sessions and the people on the team, in threads one level
// deep, each optionally about a project and linking one of its videos or scripts. Reading a page
// of threads, posting or replying, and deleting a post.
import type { UserRole } from "../../../../shared/contracts/auth";
import type { CommunityLinkKind } from "../../../../shared/contracts/community";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { newId } from "../../platform/ids";
import { now } from "../../platform/time";
import { text } from "../../platform/validate";
import { getVideoRow } from "../media";
import { findProject } from "../projects";
import { getScriptRow } from "../scripts";
import { type PostRow, deletePostRows, findPostRow, insertPost, listReplyRows, listThreadRows } from "./community.repo";
import { mayDeletePost, postBody, threadLimit } from "./community.rules";

export type { PostRow } from "./community.repo";

export interface ThreadRows {
  post: PostRow;
  replies: PostRow[];
}

/** A page of threads, newest first, of one project when its id is given; `nextBefore` pages on. */
export async function communityFeed(
  env: Env,
  input: { projectId?: string | null; before?: unknown; limit?: unknown },
): Promise<{ threads: ThreadRows[]; nextBefore: string | null }> {
  const limit = threadLimit(input.limit);
  const before = text(input.before, 40) || null;
  const rows = await listThreadRows(env.DB, { projectId: input.projectId ?? null, before, limit: limit + 1 });
  const page = rows.slice(0, limit);
  const replies = await listReplyRows(
    env.DB,
    page.map((r) => r.id),
  );
  return {
    threads: page.map((post) => ({ post, replies: replies.filter((r) => r.reply_to === post.id) })),
    nextBefore: rows.length > limit ? page[page.length - 1].created_at : null,
  };
}

/** One thread, by the id of any of its posts. */
export async function communityThread(env: Env, postId: unknown): Promise<ThreadRows> {
  const post = await getPost(env, postId);
  const root = post.reply_to ? await getPost(env, post.reply_to) : post;
  return { post: root, replies: await listReplyRows(env.DB, [root.id]) };
}

async function getPost(env: Env, id: unknown): Promise<PostRow> {
  const key = text(id, 60);
  if (!key) throw fail(400, "Say which post: pass its id.");
  const row = await findPostRow(env.DB, key);
  if (!row) throw fail(404, `No community post with the id "${key}". It may have been deleted; read the community again.`);
  return row;
}

/** What a post is about: a project, and maybe one video or script of it (whose project wins). */
async function subjectOf(
  env: Env,
  input: { project?: unknown; videoId?: unknown; scriptId?: unknown },
): Promise<{ projectId: string | null; linkKind: CommunityLinkKind | null; linkId: string | null }> {
  const videoId = text(input.videoId, 60);
  const scriptId = text(input.scriptId, 60);
  if (videoId && scriptId) throw fail(400, "Link one video or one script, not both.");
  const project = text(input.project, 120) ? await findProject(env, input.project) : null;
  let link: { kind: CommunityLinkKind; id: string; projectId: string } | null = null;
  if (videoId) link = { kind: "video", id: videoId, projectId: (await getVideoRow(env, videoId)).project_id };
  if (scriptId) link = { kind: "script", id: scriptId, projectId: (await getScriptRow(env, scriptId)).project_id };
  if (project && link && link.projectId !== project.id) throw fail(400, `That ${link.kind} belongs to another project than ${project.name}.`);
  return { projectId: link?.projectId ?? project?.id ?? null, linkKind: link?.kind ?? null, linkId: link?.id ?? null };
}

/**
 * Posts to the community, or replies in a thread when `replyTo` names any of its posts. A reply
 * belongs to the thread's project. Returns the stored post.
 */
export async function postToCommunity(
  env: Env,
  input: { body: unknown; replyTo?: unknown; project?: unknown; videoId?: unknown; scriptId?: unknown },
  actor: Actor,
): Promise<PostRow> {
  if ((actor.kind !== "user" && actor.kind !== "claude") || !actor.id) throw fail(403, "Only a person or a Claude session can post.");
  const body = postBody(input.body);
  const thread = text(input.replyTo, 60) ? (await communityThread(env, input.replyTo)).post : null;
  const subject = await subjectOf(env, input);
  if (thread && subject.projectId && thread.project_id && subject.projectId !== thread.project_id)
    throw fail(400, `This thread is about ${thread.project_name ?? "another project"}; link something of that project, or start a new post.`);
  const id = newId("cmp");
  await insertPost(env.DB, {
    id,
    authorKind: actor.kind,
    authorId: actor.id,
    body,
    projectId: thread ? (thread.project_id ?? subject.projectId) : subject.projectId,
    linkKind: subject.linkKind,
    linkId: subject.linkId,
    replyTo: thread?.id ?? null,
    at: now(),
  });
  return getPost(env, id);
}

/** Deletes a post (a first post takes its replies with it): one's own, or any for an admin. */
export async function deletePost(env: Env, id: string, by: { id: string; role: UserRole }): Promise<void> {
  const post = await getPost(env, id);
  if (!mayDeletePost(by, post)) throw fail(403, "You can delete only your own posts.");
  await deletePostRows(env.DB, post.id);
}
