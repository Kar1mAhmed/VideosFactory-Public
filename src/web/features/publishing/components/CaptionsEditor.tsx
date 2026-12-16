// Per-platform captions in the review screen: what each platform will show for the video (title,
// text, hashtags), with live counters against that platform's limits. The rules live in
// shared/domain/captions.ts, so this screen, the save and the post agree.
import { useState } from "react";
import {
  CAPTION_LIMITS,
  captionFor,
  captionLength,
  captionProblems,
  cleanHashtags,
  type Captions,
  type PlatformCaption,
} from "../../../../../shared/domain/captions";
import { PLATFORMS, type Platform } from "../../../../../shared/domain/platforms";
import type { VideoWithPublishState } from "../../../../../shared/contracts/media";
import { useAction } from "../../../lib/hooks";
import { Button, Input, Tabs, Textarea } from "../../../ui";
import { PLATFORM_LABELS } from "../labels";
import { CaptionCounter } from "./CaptionCounter";

export interface CaptionsEditorProps {
  video: Pick<VideoWithPublishState, "title" | "description">;
  captions: Captions;
  onChange: (next: Captions) => void;
  /** Platforms ticked for posting: shown first and marked. */
  highlight: Platform[];
  dirty: boolean;
  /** Saves the captions; throws to show the error. */
  onSave: () => void | Promise<void>;
}

export function CaptionsEditor({ video, captions, onChange, highlight, dirty, onSave }: CaptionsEditorProps) {
  const order = [...highlight, ...PLATFORMS.filter((p) => !highlight.includes(p))];
  const [active, setActive] = useState<Platform>(order[0]);
  // The hashtag box is typed as text; it is turned into the list as it changes.
  const [tagDrafts, setTagDrafts] = useState<Partial<Record<Platform, string>>>({});
  const save = useAction(async () => onSave(), { success: "Captions saved" });

  const own = captions[active];
  const shown: PlatformCaption = captionFor(captions, active, video);
  const lim = CAPTION_LIMITS[active];
  const len = captionLength(active, shown);
  const problems = captionProblems(active, shown);
  const set = (patch: Partial<PlatformCaption>) => onChange({ ...captions, [active]: { ...shown, ...patch } });
  const tagText = tagDrafts[active] ?? shown.hashtags.map((t) => `#${t}`).join(" ");

  return (
    <div className="captions">
      <div className="captions-head">
        <span className="label">Captions</span>
        <Button variant="ghost" size="sm" disabled={!dirty} pending={save.pending} onClick={() => void save.run()}>
          {dirty ? "Save captions" : "Saved"}
        </Button>
      </div>
      <Tabs
        label="Captions for"
        size="sm"
        value={active}
        onChange={setActive}
        items={order.map((p) => {
          const bad = !!captions[p] && captionProblems(p, captions[p] as PlatformCaption).errors.length > 0;
          return {
            id: p,
            label: (
              <>
                {PLATFORM_LABELS[p]}
                {highlight.includes(p) ? <span title="Will be posted"> •</span> : null}
                {bad ? <span className="caption-tab-danger"> ✗</span> : null}
              </>
            ),
            title: bad ? "This caption has an error" : highlight.includes(p) ? "Will be posted" : undefined,
          };
        })}
      />
      {!own ? (
        <p className="small muted">
          No {PLATFORM_LABELS[active]} caption was written: it will use the video&apos;s title and description, as below. Edit it to write one.
        </p>
      ) : null}
      {lim.title > 0 ? (
        <label className="caption-field">
          <span className="caption-field-head">
            <span>Title</span>
            <CaptionCounter used={len.title} max={lim.title} unit="characters" />
          </span>
          <Input dir="auto" value={shown.title} invalid={len.title > lim.title} onChange={(e) => set({ title: e.target.value })} />
        </label>
      ) : null}
      <label className="caption-field">
        <span className="caption-field-head">
          <span>{lim.title ? "Description" : "Caption"}</span>
          <CaptionCounter used={len.text} max={lim.text} unit={lim.textUnit === "bytes" ? "bytes" : "characters"} />
        </span>
        <Textarea dir="auto" rows={4} value={shown.text} invalid={len.text > lim.text} onChange={(e) => set({ text: e.target.value })} />
      </label>
      <label className="caption-field">
        <span className="caption-field-head">
          <span>Hashtags</span>
          <span className="caption-count">
            {shown.hashtags.length} · {lim.suggestedHashtags} or fewer works best
          </span>
        </span>
        <Input
          dir="auto"
          placeholder="#Shorts #cats"
          value={tagText}
          onChange={(e) => {
            setTagDrafts((d) => ({ ...d, [active]: e.target.value }));
            set({ hashtags: cleanHashtags(e.target.value) });
          }}
        />
      </label>
      {lim.textUnit === "bytes" ? (
        <p className="small muted">YouTube counts the description in bytes: an Arabic letter counts as 2. Hashtags are part of it.</p>
      ) : null}
      {problems.errors.map((e) => (
        <p key={e} className="caption-error">
          ✗ {e}
        </p>
      ))}
      {problems.warnings.map((w) => (
        <p key={w} className="caption-warning">
          ! {w}
        </p>
      ))}
    </div>
  );
}
