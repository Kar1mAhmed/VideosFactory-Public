// One channel of a platform in a video's Platforms tab: its state and the actions that fit it.
// Posting is outward and cannot be taken back from here, so every action asks first in words, and
// while one runs the row's other buttons wait. "Uploading" shows only when the server says so.
import type { ChannelPost } from "../../../../../shared/domain/publishing";
import type { Platform } from "../../../../../shared/domain/platforms";
import type { VideoWithPublishState } from "../../../../../shared/contracts/media";
import { statNumber, teamTime, when } from "../../../lib/format";
import { useAction } from "../../../lib/hooks";
import { Button, useConfirm } from "../../../ui";
import { cancelPublication, deleteManualPost, publishNow, queuePublications } from "../api";
import { postFailedLine } from "../errors";
import { PLATFORM_LABELS, scheduledLine } from "../labels";
import { PublishError } from "./PublishError";

export interface ChannelPostRowProps {
  channel: ChannelPost;
  platform: Platform;
  video: Pick<VideoWithPublishState, "id" | "title">;
  /** After an action: the video as the server now has it, or nothing to refetch it. */
  onChanged: (video?: VideoWithPublishState) => Promise<void> | void;
}

function stateLine(c: ChannelPost): string {
  switch (c.state) {
    case "posted":
      return `Posted ${c.at ? when(c.at) : ""}${c.privacy && c.privacy !== "public" ? ` · ${c.privacy}` : ""}${c.views != null ? ` · ${statNumber(c.views)} views` : ""}`;
    case "scheduled":
      return scheduledLine(c.at);
    case "posting":
      return "Uploading now";
    case "failed":
      return `Failed${c.retryCount > 1 ? ` ${c.retryCount} times` : ""}`;
    default:
      return "Not sent yet";
  }
}

export function ChannelPostRow({ channel: c, platform, video, onChanged }: ChannelPostRowProps) {
  const confirm = useConfirm();
  const label = PLATFORM_LABELS[platform];
  const name = c.accountName || label;

  const postNow = useAction(
    async (publicationId: string) => {
      const publication = await publishNow(publicationId);
      if (publication.status === "failed") throw new Error(postFailedLine(name, platform, publication.error));
      return publication;
    },
    {
      success: (p) => (p.status === "posted" ? `Posted to ${name}` : p.status === "posting" ? `${name}: uploading` : `${name}: still waiting to post`),
      onSuccess: () => void onChanged(),
      onError: () => void onChanged(),
    },
  );
  // Try again posts at once, with the same settings as the failed post (the server reuses a
  // TikTok post's choices), instead of waiting for the next publish run.
  const retry = useAction(
    async (accountId: string) => {
      const [queued] = await queuePublications({ videoId: video.id, platforms: [{ platform, accountId, scheduledFor: new Date().toISOString() }] });
      if (!queued) throw new Error(`Could not send the video to ${name} again.`);
      const publication = await publishNow(queued.id);
      if (publication.status === "failed") throw new Error(postFailedLine(name, platform, publication.error));
      return publication;
    },
    {
      success: (p) => (p.status === "posted" ? `Posted to ${name}` : `${name}: uploading`),
      onSuccess: () => void onChanged(),
      onError: () => void onChanged(),
    },
  );
  const cancel = useAction((publicationId: string) => cancelPublication(publicationId), {
    success: `Cancelled the post to ${name}`,
    onSuccess: () => void onChanged(),
  });
  const unrecord = useAction((manualId: string) => deleteManualPost(manualId), {
    success: `Removed the ${label} post recorded by hand`,
    onSuccess: (v) => void onChanged(v),
  });
  const busy = postNow.pending || retry.pending || cancel.pending || unrecord.pending;

  const askPostNow = async () => {
    if (!c.publicationId) return;
    if (
      await confirm(
        "Post now",
        `Upload "${video.title}" to ${name} on ${label} now? It goes live publicly on the channel. Taking it down later is done on ${label}.`,
        false,
      )
    )
      void postNow.run(c.publicationId);
  };
  const askRetry = async () => {
    if (!c.accountId) return;
    if (await confirm("Try again now", `Upload "${video.title}" to ${name} on ${label} again now, with the same settings?`, false)) void retry.run(c.accountId);
  };
  const askCancel = async () => {
    if (!c.publicationId) return;
    if (await confirm("Cancel post", `Cancel the post to ${name}? Nothing is uploaded, and you can send the video again later.`))
      void cancel.run(c.publicationId);
  };
  const askUnrecord = async () => {
    if (!c.manualId) return;
    if (await confirm("Remove record", `Remove the ${label} post recorded by hand from the dashboard? The post itself stays on ${label}.`))
      void unrecord.run(c.manualId);
  };

  return (
    <li className="pchannel" aria-busy={busy || undefined}>
      <span className={`pdot s-${c.state}`} aria-hidden="true" />
      <span className="pch-name">{c.accountName || "Posted by hand"}</span>
      <span className={`pch-what pstate-text s-${c.state}`} title={c.state === "posted" && c.at ? `Posted ${teamTime(c.at)}` : undefined}>
        {stateLine(c)}
      </span>
      <span className="pch-actions">
        {c.url ? (
          <a className="pch-open" href={c.url} target="_blank" rel="noreferrer">
            Open ↗
          </a>
        ) : null}
        {c.state === "scheduled" && c.publicationId ? (
          <>
            <Button variant="ghost" size="sm" pending={postNow.pending} disabled={busy && !postNow.pending} onClick={() => void askPostNow()}>
              Post now
            </Button>
            <Button variant="soft" size="sm" pending={cancel.pending} disabled={busy && !cancel.pending} onClick={() => void askCancel()}>
              Cancel
            </Button>
          </>
        ) : null}
        {c.state === "failed" && c.accountId ? (
          <Button variant="ghost" size="sm" pending={retry.pending} disabled={busy && !retry.pending} onClick={() => void askRetry()}>
            Try again now
          </Button>
        ) : null}
        {c.manualId ? (
          <Button variant="danger" size="sm" pending={unrecord.pending} disabled={busy && !unrecord.pending} onClick={() => void askUnrecord()}>
            Remove
          </Button>
        ) : null}
      </span>
      {c.error ? <PublishError raw={c.error} platform={platform} /> : null}
    </li>
  );
}
