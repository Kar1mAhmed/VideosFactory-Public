// "Send to channels" on a video's Platforms tab. The team goes to the Publishing page with the send
// dialog open there; a creator has no Publishing page (app/nav.ts, CREATOR_PAGES), so for them the
// same dialog opens in place, with the channels of the video's project.
import { useMemo, useState } from "react";
import type { VideoWithPublishState } from "../../../../../shared/contracts/media";
import { useQuery } from "../../../lib/query";
import { Button, LinkButton } from "../../../ui";
import { useIsCreator } from "../../auth";
import { accountsKey, listSocialAccounts } from "../api";
import { ReviewModal } from "./ReviewModal";

export interface SendToChannelsProps {
  video: VideoWithPublishState;
  /** After the dialog posted or scheduled something. */
  onSent: () => void;
}

export function SendToChannels({ video, onSent }: SendToChannelsProps) {
  const creator = useIsCreator();
  const [open, setOpen] = useState(false);
  const accounts = useQuery(creator ? accountsKey(video.projectId) : null, () => listSocialAccounts(video.projectId));
  const channels = useMemo(() => (accounts.data?.accounts ?? []).filter((a) => a.status !== "revoked"), [accounts.data]);

  if (!creator)
    return (
      <LinkButton size="sm" to={`/publishing?view=ready&send=${video.id}`}>
        Send to channels
      </LinkButton>
    );
  return (
    <>
      <Button size="sm" pending={open && !accounts.data && !accounts.error} onClick={() => setOpen(true)}>
        Send to channels
      </Button>
      {open && accounts.error && !accounts.data ? <span className="small pub-error">Could not load the channels: {accounts.error}</span> : null}
      {open && accounts.data ? (
        <ReviewModal
          video={video}
          accounts={channels}
          mode="publish"
          onClose={(changed) => {
            setOpen(false);
            if (changed) onSent();
          }}
        />
      ) : null}
    </>
  );
}
