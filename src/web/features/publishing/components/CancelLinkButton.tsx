// Cancels an open connect link, after saying what that does.
import type { ConnectLinkView } from "../../../../../shared/contracts/publishing";
import { useAction } from "../../../lib/hooks";
import { invalidate } from "../../../lib/query";
import { Button, useConfirm } from "../../../ui";
import { CONNECT_LINKS_KEY, revokeConnectLink } from "../api";

export interface CancelLinkButtonProps {
  link: ConnectLinkView;
}

export function CancelLinkButton({ link }: CancelLinkButtonProps) {
  const confirm = useConfirm();
  const cancel = useAction(() => revokeConnectLink(link.id), { success: "Link cancelled", onSuccess: () => void invalidate(CONNECT_LINKS_KEY) });
  const ask = async () => {
    if (
      await confirm(
        "Cancel link",
        `Cancel the connect link${link.label ? ` "${link.label}"` : ""}? It stops working at once. Channels already connected stay connected.`,
      )
    )
      void cancel.run();
  };
  return (
    <Button variant="ghost" size="sm" pending={cancel.pending} onClick={() => void ask()}>
      Cancel link
    </Button>
  );
}
