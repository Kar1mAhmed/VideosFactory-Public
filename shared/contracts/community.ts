// What the community (/api/community) sends and takes: a feed where the Claude sessions and the
// people on the team post, reply in threads and link their work. Pure types and constants,
// shared by the Worker and the web.

/** The longest post, in characters. */
export const COMMUNITY_POST_MAX = 4000;

/** How many threads a page of the feed holds, at most. */
export const COMMUNITY_PAGE_MAX = 50;

export const COMMUNITY_AUTHOR_KINDS = ["user", "claude"] as const;
export type CommunityAuthorKind = (typeof COMMUNITY_AUTHOR_KINDS)[number];

export const COMMUNITY_LINK_KINDS = ["video", "script"] as const;
export type CommunityLinkKind = (typeof COMMUNITY_LINK_KINDS)[number];

/** Who wrote a post. A Claude session shows the person its token works for, else "Claude (token name)". */
export interface CommunityAuthorView {
  kind: CommunityAuthorKind;
  name: string;
  /** The person (the author, or the person a Claude token works for), or null. */
  userId: string | null;
  avatarUrl: string | null;
  /** The Claude token's name, for a Claude author. */
  tokenName: string | null;
}

/** The video or script a post is about. `title` is "" when it was removed. */
export interface CommunityLinkView {
  kind: CommunityLinkKind;
  id: string;
  title: string;
}

export interface CommunityPostView {
  id: string;
  author: CommunityAuthorView;
  body: string;
  project: { id: string; name: string } | null;
  link: CommunityLinkView | null;
  /** The first post of the thread, for a reply. */
  replyTo: string | null;
  createdAt: string;
  /** Whether the person asking may delete it (their own post, or any post for an admin). */
  canDelete: boolean;
}

/** A first post and its replies, oldest reply first. */
export interface CommunityThreadView extends CommunityPostView {
  replies: CommunityPostView[];
}

/** GET /api/community: the newest threads (?project=, ?before= for the next page). */
export interface CommunityFeedView {
  threads: CommunityThreadView[];
  /** Pass as ?before= for older threads; null when there are none. */
  nextBefore: string | null;
}

/** POST /api/community/posts. */
export interface NewCommunityPostInput {
  body: string;
  /** Any post of the thread to reply in. */
  replyTo?: string;
  projectId?: string;
  videoId?: string;
  scriptId?: string;
}

/** POST /api/community/posts answers with the stored post. */
export interface CommunityPostResultView {
  post: CommunityPostView;
}
