// One platform in a video's Platforms tab: a closed row that says where it stands, and inside it
// the channels with their actions, recording a post made by hand, and the platform check.
import { Link } from "react-router-dom";
import type { CheckView } from "../../../../../shared/contracts/publishing";
import type { PlatformPublish } from "../../../../../shared/domain/publishing";
import type { Platform } from "../../../../../shared/domain/platforms";
import type { VideoWithPublishState } from "../../../../../shared/contracts/media";
import { Disclosure, StatusChip } from "../../../ui";
import { PLATFORM_LABELS, STATE_LABEL, VERDICT_LABEL, platformLine } from "../labels";
import { ChannelPostRow } from "./ChannelPostRow";
import { CheckDetails } from "./CheckDetails";
import { ManualPostForm } from "./ManualPostForm";

export interface PlatformPostsRowProps {
  p: PlatformPublish;
  video: VideoWithPublishState;
  check: CheckView | undefined;
  onChanged: (video?: VideoWithPublishState) => Promise<void> | void;
  onAcknowledge: (platform: Platform) => void;
  acknowledging: boolean;
}

export function PlatformPostsRow({ p, video, check, onChanged, onAcknowledge, acknowledging }: PlatformPostsRowProps) {
  const label = PLATFORM_LABELS[p.platform];
  const acked = check?.verdict === "warn" && !!check.acknowledgedBy;
  const showVerdict = check && (p.state === "none" || p.state === "failed");
  return (
    <Disclosure
      variant="row"
      className={`prow ps-${p.state}`}
      summary={
        <>
          <span className={`pdot s-${p.state}`} aria-hidden="true" />
          <strong>{label}</strong>
          <span className="small muted pmeta">{platformLine(p)}</span>
          {showVerdict ? (
            <StatusChip variant="chip" tone={check.verdict === "pass" || acked ? "ok" : check.verdict === "warn" ? "warn" : "danger"}>
              {acked ? "Warnings accepted" : VERDICT_LABEL[check.verdict]}
            </StatusChip>
          ) : null}
          <span className={`pstate s-${p.state}`}>{STATE_LABEL[p.state]}</span>
        </>
      }
    >
      {p.channels.length ? (
        <ul className="pchannels">
          {p.channels.map((c) => (
            <ChannelPostRow key={c.publicationId ?? c.manualId ?? c.accountId} channel={c} platform={p.platform} video={video} onChanged={onChanged} />
          ))}
        </ul>
      ) : (
        <p className="small muted">
          No {label} channel is connected for {video.projectName}. Connect one on the project&apos;s{" "}
          <Link to={`/projects/${video.projectId}/distribution`}>Distribution tab</Link>, or record a post made by hand.
        </p>
      )}
      <ManualPostForm videoId={video.id} platform={p.platform} posted={p.state === "posted"} onSaved={(v) => void onChanged(v)} />
      {check ? <CheckDetails check={check} heading="Platform check" pending={acknowledging} onAcknowledge={onAcknowledge} /> : null}
    </Disclosure>
  );
}
