// The review and send dialog. "review": approve a video in review, edit its captions, and
// schedule it on channels (or send it back for changes). "publish": the video is approved
// already; only send it to channels. Sending is outward, so a post due within minutes is
// confirmed in words first. A TikTok channel carries the person's own choices (TikTok's posting
// rules: audience, interactions, commercial content) and TikTok's music and branded-content terms
// are shown next to the button.
import { useCallback, useMemo, useRef, useState } from "react";
import type { Captions } from "../../../../../shared/domain/captions";
import type { PublicationTargetInput, SocialAccountView } from "../../../../../shared/contracts/publishing";
import type { VideoWithPublishState } from "../../../../../shared/contracts/media";
import { EMPTY_TIKTOK_DRAFT, parseTikTokPostOptions, tiktokPostProblem } from "../../../../../shared/domain/tiktok-post";
import { fromTeamInput, plural, teamInputValue } from "../../../lib/format";
import { useAction } from "../../../lib/hooks";
import { invalidate } from "../../../lib/query";
import { Button, Modal, ScrollText, useConfirm, useToast } from "../../../ui";
import { VIDEOS_KEY, saveVideo, videoFileUrl, videoPosterUrl } from "../../media";
import { publishNow, queuePublications } from "../api";
import { captionErrors } from "../captions";
import { useChecks } from "../hooks";
import { PLATFORM_LABELS } from "../labels";
import { postFailedLine } from "../errors";
import { CaptionsEditor } from "./CaptionsEditor";
import { PlatformChecks } from "./PlatformChecks";
import { RequestChangesForm } from "./RequestChangesForm";
import { ScheduleChannels } from "./ScheduleChannels";
import { isBlocked, type ScheduleChoice } from "./ScheduleRow";

export interface ReviewModalProps {
  video: VideoWithPublishState;
  /** Every channel that is not revoked. */
  accounts: SocialAccountView[];
  onClose: (changed: boolean) => void;
  mode?: "review" | "publish";
}

/** A post due within this long counts as "now" and is confirmed first. */
const SOON_MS = 5 * 60 * 1000;

/** "Our channel (TikTok)", or the platform's name when the channel has none. */
const channelName = (a: SocialAccountView) => (a.displayName ? `${a.displayName} (${PLATFORM_LABELS[a.platform]})` : PLATFORM_LABELS[a.platform]);

export function ReviewModal({ video, accounts, onClose, mode = "review" }: ReviewModalProps) {
  const toast = useToast();
  const confirm = useConfirm();
  const changed = useRef(false);
  const [requestOpen, setRequestOpen] = useState(false);
  const checks = useChecks(video.id).data ?? [];
  const connected = useMemo(() => accounts.filter((a) => a.status === "connected"), [accounts]);
  const channelState = (accountId: string) => video.platforms?.flatMap((p) => p.channels).find((c) => c.accountId === accountId);

  // One choice per connected channel. The video's own project's channels start ticked. A channel
  // that arrives after the dialog opened (the channels still loading) gets its default too.
  const [defaultAt] = useState(() => teamInputValue(new Date(Date.now() + 60 * 60 * 1000)));
  const [edited, setChoices] = useState<Record<string, ScheduleChoice>>({});
  const choices: Record<string, ScheduleChoice> = Object.fromEntries(
    connected.map((a) => [
      a.id,
      edited[a.id] ?? {
        enabled: a.projectId === video.projectId && !isBlocked(channelState(a.id), undefined),
        // Posting now is the usual case; a time is picked only for a later post.
        when: "now",
        scheduledFor: defaultAt,
        // TikTok: nothing chosen and every interaction off until the person ticks it.
        ...(a.platform === "tiktok" ? { tiktok: EMPTY_TIKTOK_DRAFT } : {}),
      },
    ]),
  );
  const [captions, setCaptions] = useState<Captions>(() => video.captions ?? {});
  const [captionsDirty, setCaptionsDirty] = useState(false);

  const picked = connected.filter(
    (a) =>
      choices[a.id]?.enabled &&
      !isBlocked(
        channelState(a.id),
        checks.find((c) => c.platform === a.platform),
      ),
  );
  const pickedPlatforms = [...new Set(picked.map((a) => a.platform))];
  const pickedTikTok = picked.filter((a) => a.platform === "tiktok");
  const brandedTikTok = pickedTikTok.some((a) => choices[a.id]?.tiktok?.disclose && choices[a.id]?.tiktok?.brandedContent);

  // Why each TikTok channel cannot post yet, as its settings panel reports it (TikTok refused, a
  // choice is missing, the video is too long for the account).
  const [tiktokProblems, setTiktokProblems] = useState<Record<string, string | null>>({});
  const reportProblem = useCallback(
    (accountId: string, problem: string | null) => setTiktokProblems((prev) => (prev[accountId] === problem ? prev : { ...prev, [accountId]: problem })),
    [],
  );

  const storeCaptions = async () => {
    if (!captionsDirty) return;
    await saveVideo(video.id, { captions });
    setCaptionsDirty(false);
    changed.current = true;
  };

  const targets = (): PublicationTargetInput[] =>
    picked.map((a) => ({
      platform: a.platform,
      accountId: a.id,
      scheduledFor: (choices[a.id].when === "now" ? new Date() : fromTeamInput(choices[a.id].scheduledFor)).toISOString(),
      ...(a.platform === "tiktok" ? { tiktok: parseTikTokPostOptions(choices[a.id].tiktok) ?? undefined } : {}),
    }));

  const submit = useAction(
    async (list: PublicationTargetInput[]) => {
      await storeCaptions();
      if (mode === "review") {
        await saveVideo(video.id, { status: "approved" });
        changed.current = true;
      }
      if (list.length) {
        const queued = await queuePublications({ videoId: video.id, platforms: list });
        changed.current = true;
        // A post due now uploads right away, as "Post now" does, instead of waiting up to 5
        // minutes for the publish cron. The upload runs while this request stays open.
        // A failure is told in plain words (publish-errors.ts); the row keeps the details.
        for (const p of queued)
          if (Date.parse(p.scheduledFor ?? "") <= Date.now())
            void publishNow(p.id)
              .then((pub) => {
                if (pub.status === "failed")
                  toast(postFailedLine(pub.accountName || PLATFORM_LABELS[pub.platform], pub.platform, pub.error), { tone: "danger" });
              })
              .catch(() => null)
              .then(() => invalidate(VIDEOS_KEY));
      }
      return list.length;
    },
    {
      success: (n) =>
        (mode === "review"
          ? n
            ? `Video approved. Publishing to ${plural(n, "channel")}.`
            : "Video approved"
          : `Sent to ${plural(n, "channel")}. The Scheduled view shows when each post goes out.`) +
        (n && pickedTikTok.length ? " TikTok can take a few minutes to process a video before it shows on the profile." : ""),
      onSuccess: () => {
        void invalidate(VIDEOS_KEY);
        onClose(true);
      },
    },
  );

  const start = async () => {
    const errors = captionErrors(captions, pickedPlatforms);
    if (errors.length) {
      toast(`Fix the captions first: ${errors[0]}`, { tone: "danger" });
      return;
    }
    const undated = picked.find((a) => choices[a.id].when === "later" && Number.isNaN(fromTeamInput(choices[a.id].scheduledFor).getTime()));
    if (undated) {
      toast(`Pick a date and time for ${channelName(undated)}.`, { tone: "danger" });
      return;
    }
    for (const a of pickedTikTok) {
      const problem = tiktokProblems[a.id] ?? tiktokPostProblem(choices[a.id].tiktok);
      if (problem) {
        toast(`${channelName(a)}: ${problem}`, { tone: "danger" });
        return;
      }
    }
    const list = targets();
    const soon = list.filter((t) => Date.parse(t.scheduledFor ?? "") - Date.now() < SOON_MS);
    if (soon.length) {
      const names = soon
        .map((t) => connected.find((a) => a.id === t.accountId))
        .map((a) => (a ? channelName(a) : ""))
        .filter(Boolean)
        .join(", ");
      const ok = await confirm(
        mode === "review" ? "Approve and post now" : "Post now",
        `"${video.title}" goes live on ${names} within 5 minutes. Taking a post down later is done on the platform.`,
        false,
      );
      if (!ok) return;
    }
    void submit.run(list);
  };

  // "Post now" when every picked channel posts now, "Schedule" when every one waits, "Send" for a mix.
  const nowCount = picked.filter((a) => choices[a.id]?.when === "now").length;
  const verb = !picked.length ? "" : nowCount === picked.length ? "post now" : nowCount === 0 ? "schedule" : "send";
  const posts = picked.length > 1 ? ` (${picked.length})` : "";
  const label =
    mode === "publish"
      ? picked.length
        ? `${verb[0].toUpperCase()}${verb.slice(1)}${posts}`
        : "Post now"
      : picked.length
        ? `Approve and ${verb}${posts}`
        : "Approve";

  return (
    <Modal title={video.title} size="lg" onClose={() => onClose(changed.current)}>
      <div className="review-modal-body">
        <div className="stack">
          {video.hasFile ? (
            <video
              className="review-video"
              controls
              playsInline
              preload="metadata"
              poster={video.hasPoster ? videoPosterUrl(video.id, video.updatedAt) : undefined}
              src={videoFileUrl(video.id, false, video.updatedAt)}
            />
          ) : (
            <div className="review-video-missing muted">File not uploaded yet.</div>
          )}
          {video.script ? (
            <div>
              <span className="label">Script</span>
              <ScrollText>{video.script}</ScrollText>
            </div>
          ) : null}
          {video.description ? (
            <p className="prose small muted" dir="auto">
              {video.description}
            </p>
          ) : null}
          <CaptionsEditor
            video={video}
            captions={captions}
            onChange={(next) => {
              setCaptions(next);
              setCaptionsDirty(true);
            }}
            highlight={pickedPlatforms}
            dirty={captionsDirty}
            onSave={storeCaptions}
          />
        </div>

        <div className="stack">
          <PlatformChecks video={video} />
          <ScheduleChannels
            video={video}
            accounts={connected}
            choices={choices}
            onChange={(id, c) => setChoices((prev) => ({ ...prev, [id]: c }))}
            onProblem={reportProblem}
            checks={checks}
            pickedCount={picked.length}
            mode={mode}
          />
          <div className="review-actions">
            {mode === "review" ? (
              <Button variant="ghost" disabled={submit.pending} aria-expanded={requestOpen} onClick={() => setRequestOpen((v) => !v)}>
                Request changes
              </Button>
            ) : null}
            <Button pending={submit.pending} disabled={mode === "publish" && !picked.length} onClick={() => void start()}>
              {label}
            </Button>
          </div>
          {pickedTikTok.length ? (
            <p className="small muted review-terms">
              By posting to TikTok, you agree to TikTok&apos;s{" "}
              {brandedTikTok ? (
                <>
                  <a href="https://www.tiktok.com/legal/page/global/bc-policy/en" target="_blank" rel="noreferrer">
                    Branded Content Policy
                  </a>{" "}
                  and{" "}
                </>
              ) : null}
              <a href="https://www.tiktok.com/legal/page/global/music-usage-confirmation/en" target="_blank" rel="noreferrer">
                Music Usage Confirmation
              </a>
              .
            </p>
          ) : null}
          {requestOpen ? (
            <RequestChangesForm
              videoId={video.id}
              onSent={() => {
                void invalidate(VIDEOS_KEY);
                onClose(true);
              }}
            />
          ) : null}
        </div>
      </div>
    </Modal>
  );
}
