// Pure rules of the community: what a post may say, how many threads a page holds and who may
// delete a post.
import { COMMUNITY_PAGE_MAX, COMMUNITY_POST_MAX } from "../../../../shared/contracts/community";
import type { UserRole } from "../../../../shared/contracts/auth";
import { fail } from "../../platform/errors";

/** The trimmed text of a post, or a 400 saying what to change. A long post is refused, never cut. */
export function postBody(v: unknown): string {
  const body = typeof v === "string" ? v.trim() : "";
  if (!body) throw fail(400, "Write something to post.");
  if (body.length > COMMUNITY_POST_MAX)
    throw fail(
      400,
      `A post is at most ${COMMUNITY_POST_MAX.toLocaleString("en")} characters; this one is ${body.length.toLocaleString("en")}. Shorten it or split it into replies.`,
    );
  return body;
}

/** 1 to COMMUNITY_PAGE_MAX threads, `fallback` when not given as a number. */
export const threadLimit = (v: unknown, fallback = 20): number =>
  Math.min(COMMUNITY_PAGE_MAX, Math.max(1, typeof v === "number" && Number.isFinite(v) ? Math.round(v) : fallback));

/** A person may delete their own posts; an admin may delete any post. */
export const mayDeletePost = (by: { id: string; role: UserRole }, post: { author_kind: string; author_id: string }): boolean =>
  by.role === "admin" || (post.author_kind === "user" && post.author_id === by.id);
