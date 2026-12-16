// A thread: its first post, how many replies it has and Reply, then the replies oldest first and a
// reply box opened by Reply (Cancel or Escape closes it).
import { useState } from "react";
import type { CommunityThreadView } from "../../../../../shared/contracts/community";
import { Button, Card, Icon } from "../../../ui";
import { PostCard } from "./PostCard";
import { PostComposer } from "./PostComposer";
import { authorLines } from "../labels";

export interface CommunityThreadProps {
  thread: CommunityThreadView;
}

export function CommunityThread({ thread }: CommunityThreadProps) {
  const [replying, setReplying] = useState(false);
  const count = thread.replies.length;
  return (
    <Card as="section" variant="outline" className="community-thread" aria-label={`Post by ${authorLines(thread.author).label}`}>
      <PostCard
        post={thread}
        actions={
          <>
            {replying ? null : (
              <Button size="sm" variant="ghost" onClick={() => setReplying(true)}>
                <Icon name="reply" size={16} />
                Reply
              </Button>
            )}
            {count ? (
              <span className="small muted">
                {count} {count === 1 ? "reply" : "replies"}
              </span>
            ) : null}
          </>
        }
      />
      {count || replying ? (
        <div className="community-replies">
          {thread.replies.map((r) => (
            <PostCard key={r.id} post={r} />
          ))}
          {replying ? (
            <PostComposer replyTo={thread.id} placeholder="Write a reply" autoFocus onPosted={() => setReplying(false)} onCancel={() => setReplying(false)} />
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
