// "Upload to" in the review and send dialog: the video's own project's channels (ticked), and
// other projects' channels on request.
import { useState } from "react";
import { Link } from "react-router-dom";
import type { CheckView, SocialAccountView } from "../../../../../shared/contracts/publishing";
import type { ChannelPost } from "../../../../../shared/domain/publishing";
import type { VideoWithPublishState } from "../../../../../shared/contracts/media";
import { plural } from "../../../lib/format";
import { Button } from "../../../ui";
import { ScheduleRow, type ScheduleChoice } from "./ScheduleRow";

export interface ScheduleChannelsProps {
  video: VideoWithPublishState;
  /** Connected channels. */
  accounts: SocialAccountView[];
  choices: Record<string, ScheduleChoice>;
  onChange: (accountId: string, choice: ScheduleChoice) => void;
  /** A TikTok channel says why it cannot post yet, or null when it can. */
  onProblem: (accountId: string, problem: string | null) => void;
  checks: CheckView[];
  pickedCount: number;
  mode: "review" | "publish";
}

export function ScheduleChannels({ video, accounts, choices, onChange, onProblem, checks, pickedCount, mode }: ScheduleChannelsProps) {
  const [showOthers, setShowOthers] = useState(false);
  const own = accounts.filter((a) => a.projectId === video.projectId);
  const others = accounts.filter((a) => a.projectId !== video.projectId);
  const distribution = `/projects/${video.projectId}/distribution`;
  const channelState = (accountId: string): ChannelPost | undefined => video.platforms?.flatMap((p) => p.channels).find((c) => c.accountId === accountId);

  if (!accounts.length)
    return (
      <p className="small muted">
        No connected channels. Connect one on the project&apos;s <Link to={distribution}>Distribution tab</Link> to schedule publishing.
      </p>
    );

  const rows = (list: SocialAccountView[]) => (
    <div className="schedule-list">
      {list.map((a) =>
        choices[a.id] ? (
          <ScheduleRow
            key={a.id}
            account={a}
            choice={choices[a.id]}
            onChange={(c) => onChange(a.id, c)}
            now={channelState(a.id)}
            check={checks.find((c) => c.platform === a.platform)}
            otherProject={a.projectId !== video.projectId}
            durationMs={video.durationMs}
            onProblem={(problem) => onProblem(a.id, problem)}
          />
        ) : null,
      )}
    </div>
  );

  return (
    <div className="stack tight">
      <span className="label">Upload to</span>
      {own.length ? (
        rows(own)
      ) : (
        <p className="small pwarn">
          {video.projectName} has no connected channel. Pick one below, or connect one on the project&apos;s <Link to={distribution}>Distribution tab</Link>.
        </p>
      )}
      {others.length ? (
        <>
          {own.length ? (
            <Button variant="soft" size="sm" className="pself-start" aria-expanded={showOthers} onClick={() => setShowOthers((v) => !v)}>
              {showOthers ? "Hide" : "Show"} other projects&apos; channels ({others.length})
            </Button>
          ) : null}
          {showOthers || !own.length ? rows(others) : null}
        </>
      ) : null}
      <p className="small muted">
        {pickedCount
          ? `Will upload to ${plural(pickedCount, "channel")}.`
          : mode === "publish"
            ? "Pick at least one channel."
            : "No channel picked: the video is approved without publishing."}
      </p>
    </div>
  );
}
