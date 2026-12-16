// "Posted it by hand? Record it": a link to the post (optional), saved on the video so the
// dashboard counts it as live on that platform.
import { useState, type FormEvent } from "react";
import type { Platform } from "../../../../../shared/domain/platforms";
import type { VideoWithPublishState } from "../../../../../shared/contracts/media";
import { useAction } from "../../../lib/hooks";
import { Button, Input } from "../../../ui";
import { recordManualPost } from "../api";
import { PLATFORM_LABELS } from "../labels";

export interface ManualPostFormProps {
  videoId: string;
  platform: Platform;
  /** Already live there: the prompt offers to record another post. */
  posted: boolean;
  onSaved: (video: VideoWithPublishState) => void;
}

export function ManualPostForm({ videoId, platform, posted, onSaved }: ManualPostFormProps) {
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState("");
  const label = PLATFORM_LABELS[platform];
  const save = useAction(() => recordManualPost(videoId, { platform, url: link.trim() }), {
    success: `Recorded: on ${label}`,
    onSuccess: (video) => {
      setOpen(false);
      setLink("");
      onSaved(video);
    },
  });

  if (!open)
    return (
      // Opening starts from an empty link, not the one typed before Cancel.
      <Button
        variant="soft"
        size="sm"
        className="pself-start"
        onClick={() => {
          setLink("");
          setOpen(true);
        }}
      >
        {posted ? "Record another post made by hand" : `Posted it on ${label} by hand? Record it`}
      </Button>
    );

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void save.run();
  };
  return (
    <form className="prec" onSubmit={submit}>
      <Input
        type="url"
        size="sm"
        autoFocus
        aria-label={`Link to the ${label} post`}
        placeholder={`Link to the ${label} post (optional)`}
        value={link}
        onChange={(e) => setLink(e.target.value)}
      />
      <Button type="submit" size="sm" pending={save.pending}>
        Record post
      </Button>
      <Button variant="soft" size="sm" disabled={save.pending} onClick={() => setOpen(false)}>
        Cancel
      </Button>
    </form>
  );
}
