// The community feature's calls: the feed of threads, posting or replying, deleting a post.
import type { OkView } from "../../../../shared/contracts/auth";
import type { CommunityFeedView, CommunityPostResultView, NewCommunityPostInput } from "../../../../shared/contracts/community";
import { request } from "../../lib/http";

export const COMMUNITY_KEY = "/community";

/** The feed's key (and path): one project's threads, older than `before`, when given. */
export function communityKey(filter: { project?: string; before?: string }): string {
  const q = new URLSearchParams();
  if (filter.project) q.set("project", filter.project);
  if (filter.before) q.set("before", filter.before);
  const s = q.toString();
  return s ? `${COMMUNITY_KEY}?${s}` : COMMUNITY_KEY;
}

export const listCommunity = (key: string) => request<CommunityFeedView>("GET", key);
export const createPost = (input: NewCommunityPostInput) => request<CommunityPostResultView>("POST", `${COMMUNITY_KEY}/posts`, input).then((r) => r.post);
export const deletePost = (id: string) => request<OkView>("DELETE", `${COMMUNITY_KEY}/posts/${encodeURIComponent(id)}`);
