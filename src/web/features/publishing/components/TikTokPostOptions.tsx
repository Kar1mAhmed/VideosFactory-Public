// A TikTok channel's settings in the send dialog, as TikTok's posting rules ask: the account it
// posts as, who can see the post (no default: the person picks), comments, Duet and Stitch (off
// until ticked; greyed out when the account has turned them off) and commercial content. It
// reports why the post cannot go yet (onProblem), so the dialog can refuse to send.
import { useEffect, useRef } from "react";
import {
  TIKTOK_PRIVACY_LABELS,
  tiktokCommercialLabel,
  tiktokPostProblem,
  type TikTokCreator,
  type TikTokPostDraft,
} from "../../../../../shared/domain/tiktok-post";
import { Avatar, Checkbox, Select, Spinner, Switch } from "../../../ui";
import { useTikTokCreator } from "../hooks";

export interface TikTokPostOptionsProps {
  accountId: string;
  draft: TikTokPostDraft;
  onChange: (draft: TikTokPostDraft) => void;
  /** The video's length, checked against the account's longest allowed post. */
  durationMs: number | null;
  /** Why this channel cannot post yet (TikTok refused, or a choice is missing), or null. */
  onProblem: (problem: string | null) => void;
}

/** Why the account cannot post at all right now, before any choice. */
const accountProblem = (creator: TikTokCreator | undefined, error: string | null, loading: boolean): string | null =>
  loading
    ? "Reading the TikTok account…"
    : error
      ? `TikTok: ${error}`
      : creator && !creator.privacyOptions.length
        ? "TikTok allows this account no audience now."
        : null;

export function TikTokPostOptions({ accountId, draft, onChange, durationMs, onProblem }: TikTokPostOptionsProps) {
  const { data: creator, error, loading } = useTikTokCreator(accountId);
  const blocked = accountProblem(creator, error, loading);
  const problem = blocked ?? tiktokPostProblem(draft, creator, durationMs);
  const report = useRef(onProblem);
  report.current = onProblem;
  useEffect(() => report.current(problem), [problem]);

  if (loading)
    return (
      <div className="tiktok-options">
        <Spinner size="sm" /> <span className="small muted">Reading the TikTok account…</span>
      </div>
    );
  if (!creator)
    return (
      <div className="tiktok-options">
        <p className="small text-danger" role="alert">
          {blocked}
        </p>
      </div>
    );

  const set = (patch: TikTokPostDraft) => onChange({ ...draft, ...patch });
  const name = creator.nickname || creator.username || "TikTok account";
  const brandedPrivate = draft.privacy === "SELF_ONLY";
  const commercial = tiktokCommercialLabel(draft);
  // Shown at once, before any choice: the length check alone, with an audience that always passes.
  const durationProblem =
    creator.maxDurationSec && durationMs && durationMs / 1000 > creator.maxDurationSec
      ? tiktokPostProblem({ privacy: creator.privacyOptions[0] }, creator, durationMs)
      : null;

  return (
    <div className="tiktok-options">
      <div className="tiktok-creator">
        <Avatar name={name} src={creator.avatarUrl || null} size="sm" decorative />
        <span className="small">
          Posting to TikTok as <strong>{name}</strong>
          {creator.username ? <span className="muted"> @{creator.username}</span> : null}
        </span>
      </div>
      {durationProblem ? (
        <p className="small text-danger" role="alert">
          {durationProblem}
        </p>
      ) : null}

      <label className="tiktok-field">
        <span className="small">Who can see this video</span>
        <Select
          size="sm"
          value={draft.privacy ?? ""}
          invalid={!draft.privacy}
          onChange={(e) => set({ privacy: (e.target.value || undefined) as TikTokPostDraft["privacy"] })}
          options={[
            { value: "", label: "Choose…", disabled: true },
            ...creator.privacyOptions.map((p) => ({
              value: p,
              label: TIKTOK_PRIVACY_LABELS[p],
              disabled: p === "SELF_ONLY" && draft.disclose === true && draft.brandedContent === true,
            })),
          ]}
        />
      </label>

      <div className="tiktok-field">
        <span className="small">Allow people to</span>
        <div className="tiktok-checks">
          <Checkbox
            label={creator.commentDisabled ? "Comment (off in this account's settings)" : "Comment"}
            checked={!creator.commentDisabled && draft.allowComments === true}
            disabled={creator.commentDisabled}
            onChange={(allowComments) => set({ allowComments })}
          />
          <Checkbox
            label={creator.duetDisabled ? "Duet (off in this account's settings)" : "Duet"}
            checked={!creator.duetDisabled && draft.allowDuet === true}
            disabled={creator.duetDisabled}
            onChange={(allowDuet) => set({ allowDuet })}
          />
          <Checkbox
            label={creator.stitchDisabled ? "Stitch (off in this account's settings)" : "Stitch"}
            checked={!creator.stitchDisabled && draft.allowStitch === true}
            disabled={creator.stitchDisabled}
            onChange={(allowStitch) => set({ allowStitch })}
          />
        </div>
      </div>

      <div className="tiktok-field">
        <Switch
          label="Disclose commercial content"
          checked={draft.disclose === true}
          onChange={(disclose) => set(disclose ? { disclose } : { disclose, yourBrand: false, brandedContent: false })}
        />
        <span className="small muted">Turn on if this video promotes a brand, a product or a service.</span>
        {draft.disclose ? (
          <div className="tiktok-checks">
            <Checkbox
              label="Your brand: you are promoting yourself or your own business"
              checked={draft.yourBrand === true}
              onChange={(yourBrand) => set({ yourBrand })}
            />
            <Checkbox
              label={
                brandedPrivate
                  ? 'Branded content: a paid partnership (not with "Only me")'
                  : "Branded content: you are promoting another brand or a third party"
              }
              checked={draft.brandedContent === true}
              disabled={brandedPrivate}
              onChange={(brandedContent) => set({ brandedContent })}
            />
            {commercial ? <span className="small">{commercial}</span> : <span className="small pwarn">Tick at least one.</span>}
          </div>
        ) : null}
      </div>
    </div>
  );
}
