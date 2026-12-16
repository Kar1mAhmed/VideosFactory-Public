// The box to write a post or a reply, next to the photo of the person writing. Ctrl+Enter or the
// button sends it; the text stays on failure. A new post says where it goes (the project picked in
// the filter, or everyone); a reply has Cancel, and Escape cancels it too. The character count shows
// only near the limit. On a touch screen the keyboard shortcut and the photo of a new post are left out.
import { useState, type FormEvent } from "react";
import { COMMUNITY_POST_MAX } from "../../../../../shared/contracts/community";
import { useAction } from "../../../lib/hooks";
import { invalidate } from "../../../lib/query";
import { Avatar, Button, Textarea } from "../../../ui";
import { useAuth } from "../../auth";
import { COMMUNITY_KEY, createPost } from "../api";

export interface PostComposerProps {
  /** Reply in this thread; leave out for a new post. */
  replyTo?: string;
  /** The project a new post is about. */
  projectId?: string;
  /** That project's name, to say where the post goes. */
  projectName?: string;
  placeholder: string;
  onPosted?: () => void;
  /** Shows Cancel (a reply box), also called on Escape. */
  onCancel?: () => void;
  autoFocus?: boolean;
}

/** The count shows from this share of the limit on. */
const COUNT_FROM = 0.8;

export function PostComposer({ replyTo, projectId, projectName, placeholder, onPosted, onCancel, autoFocus }: PostComposerProps) {
  const { user } = useAuth();
  const [body, setBody] = useState("");
  const send = useAction(() => createPost({ body, replyTo, projectId: replyTo ? undefined : projectId || undefined }), {
    onSuccess: () => {
      setBody("");
      void invalidate(COMMUNITY_KEY);
      onPosted?.();
    },
  });
  const length = body.trim().length;
  const tooLong = length > COMMUNITY_POST_MAX;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (length && !tooLong) void send.run();
  };

  return (
    <form className={replyTo ? "community-composer is-reply" : "community-composer"} onSubmit={submit}>
      <Avatar name={user.name} src={user.avatarUrl} size={replyTo ? "sm" : "md"} decorative />
      <div className="community-composer-main">
        <Textarea
          rows={replyTo ? 2 : 3}
          placeholder={placeholder}
          aria-label={placeholder}
          value={body}
          autoFocus={autoFocus}
          invalid={tooLong}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) submit(e);
            else if (e.key === "Escape" && onCancel) {
              e.preventDefault();
              onCancel();
            }
          }}
        />
        <div className="community-composer-foot">
          <p className="small muted community-composer-hint">
            {replyTo ? null : (
              <>
                {projectName ? (
                  <>
                    Posting about <strong>{projectName}</strong>
                  </>
                ) : (
                  "Posting to everyone"
                )}
                <span className="community-shortcut" aria-hidden="true">
                  {" · "}
                </span>
              </>
            )}
            <span className="community-shortcut">
              <kbd>Ctrl</kbd>+<kbd>Enter</kbd> to send
            </span>
          </p>
          <div className="row nowrap">
            {length >= COMMUNITY_POST_MAX * COUNT_FROM ? (
              <span className={tooLong ? "small text-danger" : "small muted"} aria-live="polite">
                {length.toLocaleString()} / {COMMUNITY_POST_MAX.toLocaleString()}
              </span>
            ) : null}
            {onCancel ? (
              <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
                Cancel
              </Button>
            ) : null}
            <Button type="submit" size="sm" disabled={!length || tooLong} pending={send.pending}>
              {replyTo ? "Reply" : "Post"}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}
