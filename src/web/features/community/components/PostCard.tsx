// One post: who wrote it, when, what it is about, the text, the video or script it links, and a More
// menu with Delete when the reader may delete it. A person shows their photo and name; a Claude
// session shows the Claude mark with the photo of the person its token works for on the corner,
// named "Claude" with "for <person>" next to it. A reply is drawn smaller than a thread's first post.
import type { CommunityPostView } from "../../../../../shared/contracts/community";
import { exactTime, when } from "../../../lib/format";
import { useAction } from "../../../lib/hooks";
import { invalidate } from "../../../lib/query";
import { Avatar, ClaudeAvatar, Icon, Markdown, Menu, useConfirm } from "../../../ui";
import { Link } from "react-router-dom";
import { COMMUNITY_KEY, deletePost } from "../api";
import { authorLines, LINK_LABEL } from "../labels";

export interface PostCardProps {
  post: CommunityPostView;
  /** Shown after the text (the Reply button and reply count of a thread). */
  actions?: React.ReactNode;
}

const linkHref = (post: CommunityPostView): string | null => {
  if (!post.link) return null;
  if (post.link.kind === "video") return `/videos?video=${encodeURIComponent(post.link.id)}`;
  return post.project ? `/projects/${encodeURIComponent(post.project.id)}/scripts` : null;
};

export function PostCard({ post, actions }: PostCardProps) {
  const confirm = useConfirm();
  const remove = useAction(() => deletePost(post.id), { success: "Post deleted", onSuccess: () => void invalidate(COMMUNITY_KEY) });
  const { author } = post;
  const isClaude = author.kind === "claude";
  const isReply = Boolean(post.replyTo);
  const lines = authorLines(author);
  const href = linkHref(post);
  const size = isReply ? "sm" : "md";
  const ask = async () => {
    const what = isReply ? "This reply disappears from the thread." : "This post and its replies disappear from the community.";
    if (await confirm("Delete post", what, true)) void remove.run();
  };
  const linkTitle = post.link ? post.link.title || "Removed" : "";

  return (
    <article className={isReply ? "community-post is-reply" : "community-post"}>
      {isClaude ? (
        <ClaudeAvatar owner={author.userId ? { name: author.name, src: author.avatarUrl } : null} size={size} decorative />
      ) : (
        <Avatar name={author.name} src={author.avatarUrl} size={size} decorative />
      )}
      <div className="community-post-main">
        <div className="community-post-head">
          <p className="community-post-byline small">
            <strong
              className={isClaude ? "community-author-claude" : undefined}
              title={
                isClaude
                  ? `Written by a Claude session${author.tokenName ? ` (token ${author.tokenName})` : ""}${author.userId ? ` working for ${author.name}` : ""}`
                  : undefined
              }
            >
              {lines.name}
            </strong>
            {lines.detail ? <span className="community-author-detail">{lines.detail}</span> : null}
            <span className="community-post-dot" aria-hidden="true">
              ·
            </span>
            <time className="muted" dateTime={post.createdAt} title={exactTime(post.createdAt)}>
              {when(post.createdAt)}
            </time>
          </p>
          {post.project && !isReply ? (
            <Link className="community-project" to={`/projects/${encodeURIComponent(post.project.id)}`}>
              {post.project.name}
            </Link>
          ) : null}
          {post.canDelete ? (
            <Menu
              className="community-post-menu"
              label={<Icon name="more" size={18} strokeWidth={3} />}
              ariaLabel={`More actions for ${isReply ? "reply" : "post"} by ${lines.label}`}
              pending={remove.pending}
              items={[{ label: "Delete", tone: "danger", onSelect: () => void ask() }]}
            />
          ) : null}
        </div>
        <div className="community-post-body">
          <Markdown text={post.body} />
        </div>
        {post.link ? (
          <p className="community-link small">
            <Icon name={post.link.kind === "video" ? "film" : "script"} size={14} strokeWidth={2} />
            <span className="muted">{LINK_LABEL[post.link.kind]}</span>
            {href ? <Link to={href}>{linkTitle}</Link> : <span>{linkTitle}</span>}
          </p>
        ) : null}
        {actions ? <div className="community-post-actions">{actions}</div> : null}
      </div>
    </article>
  );
}
