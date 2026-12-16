// A script's comments: the open ones, then the resolved ones (with Claude's replies) behind a link.
import { useState } from "react";
import type { CommentView } from "../../../../../shared/contracts/scripts";
import { Button } from "../../../ui";
import { CommentItem } from "./CommentItem";

export interface CommentThreadProps {
  projectId: string;
  comments: CommentView[];
}

export function CommentThread({ projectId, comments }: CommentThreadProps) {
  const [showResolved, setShowResolved] = useState(false);
  const open = comments.filter((c) => c.status === "open");
  const resolved = comments.filter((c) => c.status === "resolved");
  if (!open.length && !resolved.length) return null;
  return (
    <ul className="sc-comments">
      {open.map((c) => (
        <CommentItem key={c.id} projectId={projectId} comment={c} />
      ))}
      {resolved.length ? (
        showResolved ? (
          resolved.map((c) => <CommentItem key={c.id} projectId={projectId} comment={c} />)
        ) : (
          <li>
            <Button variant="soft" size="sm" onClick={() => setShowResolved(true)}>
              {resolved.length} resolved comment{resolved.length === 1 ? "" : "s"}, with Claude's replies
            </Button>
          </li>
        )
      ) : null}
    </ul>
  );
}
