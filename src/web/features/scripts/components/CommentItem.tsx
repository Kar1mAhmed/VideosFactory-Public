// One comment: who wrote it and when, the quoted words, the text, Claude's reply, and Resolve,
// Reopen or Delete.
import type { CommentView } from "../../../../../shared/contracts/scripts";
import { when } from "../../../lib/format";
import { useAction } from "../../../lib/hooks";
import { Button, Chip, ClaudeAvatar, Icon, IconButton, useConfirm } from "../../../ui";
import { deleteComment, reopenComment, resolveComment } from "../api";
import { storeComment } from "../hooks";

export interface CommentItemProps {
  projectId: string;
  comment: CommentView;
}

export function CommentItem({ projectId, comment: c }: CommentItemProps) {
  const confirm = useConfirm();
  const store = (next: CommentView | null) => storeComment(projectId, c.id, next);
  const resolve = useAction(() => resolveComment(c.id), { onSuccess: store });
  const reopen = useAction(() => reopenComment(c.id), { onSuccess: store });
  const remove = useAction(() => deleteComment(c.id), { success: "Comment deleted", onSuccess: () => store(null) });
  const ask = async () => {
    if (await confirm("Delete comment", "The comment is deleted for good, with any reply from Claude; Claude will not act on it.")) void remove.run();
  };
  return (
    <li className={`sc-comment${c.status === "resolved" ? " done" : ""}`}>
      <div className="sc-comment-row">
        <div className="min-0">
          <span className="small sc-comment-meta">
            {c.authorKind === "claude" ? <ClaudeAvatar size="xs" decorative /> : null}
            <strong>{c.authorName}</strong> <span className="muted">{when(c.createdAt)}</span>
            {c.scope === "project" ? <Chip tone="sun">All scripts</Chip> : null}
            {c.status === "resolved" ? <Chip tone="soft">Resolved</Chip> : <Chip tone="line">Open</Chip>}
          </span>
          {c.quote ? (
            <blockquote className="sc-quote" dir="auto">
              {c.quote}
            </blockquote>
          ) : null}
          <p className="sc-text" dir="auto">
            {c.body}
          </p>
        </div>
        <div className="sc-comment-actions">
          {c.status === "open" ? (
            <>
              <Button variant="ghost" size="sm" title="Mark as handled without Claude" pending={resolve.pending} onClick={() => void resolve.run()}>
                Resolve
              </Button>
              {c.authorKind === "user" ? (
                <IconButton size="sm" variant="plain" label="Delete comment" disabled={remove.pending} onClick={() => void ask()}>
                  <Icon name="close" size={14} />
                </IconButton>
              ) : null}
            </>
          ) : (
            <Button variant="ghost" size="sm" pending={reopen.pending} onClick={() => void reopen.run()}>
              Reopen
            </Button>
          )}
        </div>
      </div>
      {c.reply ? (
        <div className="sc-reply" dir="auto">
          <span className="small muted">
            {c.resolvedBy}
            {c.appliedToProject ? " · saved as a rule for every script" : ""}
          </span>
          <p>{c.reply}</p>
        </div>
      ) : null}
    </li>
  );
}
