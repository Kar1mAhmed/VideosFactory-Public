// One channel in the send dialog: tick it, then post now or pick a time. Posts are public, except a TikTok post, whose
// audience and settings the person chooses here (TikTokPostOptions). A channel the video is
// already live on, or a platform whose check says it cannot work, cannot be ticked.
import type { CheckView, SocialAccountView } from "../../../../../shared/contracts/publishing";
import type { ChannelPost } from "../../../../../shared/domain/publishing";
import type { TikTokPostDraft } from "../../../../../shared/domain/tiktok-post";
import { TEAM_TZ_LABEL } from "../../../lib/format";
import { Checkbox, Input, RadioGroup, StatusChip } from "../../../ui";
import { PLATFORM_LABELS } from "../labels";
import { TikTokPostOptions } from "./TikTokPostOptions";

export interface ScheduleChoice {
  enabled: boolean;
  /** Post as soon as it is sent, or at `scheduledFor`. */
  when: "now" | "later";
  /** datetime-local value, in Cairo time (lib/format TEAM_TZ). Used when `when` is "later". */
  scheduledFor: string;
  /** A TikTok channel's settings, as the person has chosen them so far. */
  tiktok?: TikTokPostDraft;
}

export interface ScheduleRowProps {
  account: SocialAccountView;
  choice: ScheduleChoice;
  onChange: (choice: ScheduleChoice) => void;
  /** Where this channel stands for the video now. */
  now: ChannelPost | undefined;
  check: CheckView | undefined;
  /** The channel belongs to another project than the video: name the project. */
  otherProject: boolean;
  /** The video's length, for TikTok's per-account limit. */
  durationMs: number | null;
  /** Why this channel cannot post yet (TikTok only), or null. */
  onProblem: (problem: string | null) => void;
}

/** Channels that cannot be sent to: already live or uploading there (a second send would post twice), or the platform check fails. */
export const isBlocked = (now: ChannelPost | undefined, check: CheckView | undefined) =>
  check?.verdict === "fail" || now?.state === "posted" || now?.state === "posting";

export function ScheduleRow({ account: a, choice, onChange, now, check, otherProject, durationMs, onProblem }: ScheduleRowProps) {
  const blocked = isBlocked(now, check);
  const on = choice.enabled && !blocked;
  const label = PLATFORM_LABELS[a.platform];
  return (
    <div className={`schedule-row${blocked ? " blocked" : ""}`}>
      <div className="schedule-row-head">
        <Checkbox
          checked={on}
          disabled={blocked}
          onChange={(enabled) => onChange({ ...choice, enabled })}
          label={
            <>
              <strong>{a.displayName || label}</strong> <span className="small muted">{otherProject ? `${label} · ${a.projectName}` : label}</span>
            </>
          }
        />
        {now?.state === "posted" ? (
          <StatusChip variant="chip" tone="ok">
            Already posted
            {now.url ? (
              <>
                {" · "}
                <a href={now.url} target="_blank" rel="noreferrer">
                  open ↗
                </a>
              </>
            ) : null}
          </StatusChip>
        ) : check?.verdict === "fail" ? (
          <StatusChip variant="chip" tone="danger">
            Not workable: skipped
          </StatusChip>
        ) : now?.state === "scheduled" ? (
          <StatusChip variant="chip" tone="warn">
            Already scheduled: sending again replaces it
          </StatusChip>
        ) : now?.state === "posting" ? (
          <StatusChip variant="chip" tone="warn">
            Uploading now
          </StatusChip>
        ) : now?.state === "failed" ? (
          <StatusChip variant="chip" tone="danger">
            Last attempt failed
          </StatusChip>
        ) : null}
      </div>
      {on ? (
        <div className="schedule-row-when">
          <RadioGroup
            label={`When to post to ${a.displayName || label}`}
            value={choice.when}
            onChange={(when) => onChange({ ...choice, when })}
            options={[
              { value: "now", label: "Post now" },
              { value: "later", label: "Schedule" },
            ]}
          />
          {choice.when === "later" ? (
            <>
              <Input
                type="datetime-local"
                size="sm"
                aria-label={`Date and time to post to ${a.displayName || label}`}
                value={choice.scheduledFor}
                onChange={(e) => onChange({ ...choice, scheduledFor: e.target.value })}
              />
              <span className="small muted">{TEAM_TZ_LABEL} (Egypt)</span>
            </>
          ) : (
            <span className="small muted">Uploads as soon as you send it.</span>
          )}
        </div>
      ) : null}
      {on && a.platform === "tiktok" ? (
        <TikTokPostOptions
          accountId={a.id}
          draft={choice.tiktok ?? {}}
          onChange={(tiktok) => onChange({ ...choice, tiktok })}
          durationMs={durationMs}
          onProblem={onProblem}
        />
      ) : null}
    </div>
  );
}
