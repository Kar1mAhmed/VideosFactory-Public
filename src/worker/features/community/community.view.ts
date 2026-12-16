// What the community sends out: a post with its author, project and link, and a thread with its
// replies. The types are in shared/contracts/community.ts.
import type { UserRole } from "../../../../shared/contracts/auth";
import type { CommunityPostView, CommunityThreadView } from "../../../../shared/contracts/community";
import { avatarUrl } from "../auth";
import type { PostRow, ThreadRows } from "./community.service";
import { mayDeletePost } from "./community.rules";

/** The person reading, for `canDelete`. */
export interface Viewer {
  id: string;
  role: UserRole;
}

export const postView = (r: PostRow, viewer: Viewer): CommunityPostView => ({
  id: r.id,
  author: {
    kind: r.author_kind,
    name: r.author_name,
    userId: r.author_user_id,
    avatarUrl: r.author_user_id ? avatarUrl(r.author_user_id, r.author_avatar_key) : null,
    tokenName: r.author_kind === "claude" ? r.token_name : null,
  },
  body: r.body,
  project: r.project_id ? { id: r.project_id, name: r.project_name ?? "" } : null,
  link: r.link_kind && r.link_id ? { kind: r.link_kind, id: r.link_id, title: r.link_title ?? "" } : null,
  replyTo: r.reply_to,
  createdAt: r.created_at,
  canDelete: mayDeletePost(viewer, r),
});

export const threadView = (t: ThreadRows, viewer: Viewer): CommunityThreadView => ({
  ...postView(t.post, viewer),
  replies: t.replies.map((r) => postView(r, viewer)),
});
