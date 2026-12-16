// An account row's actions: Reconnect (a sign-in round trip) in view, the rest under More.
// Disconnecting is confirmed in words and shows its progress in the row.
import { useState } from "react";
import type { SocialAccountView } from "../../../../../shared/contracts/publishing";
import { useAction } from "../../../lib/hooks";
import { invalidate } from "../../../lib/query";
import { Menu, Spinner, buttonClass, useConfirm, type MenuItem } from "../../../ui";
import { ACCOUNTS_KEY, disconnectSocialAccount, googleConnectUrl, providerConnectUrl } from "../api";
import { signInFor, type OAuthReady } from "../connect";
import { PLATFORM_LABELS } from "../labels";
import { MoveAccountDialog } from "./MoveAccountDialog";
import { TokenDialog } from "./TokenDialog";

export interface AccountActionsProps {
  account: SocialAccountView;
  projects: { id: string; name: string }[];
  googleReady: boolean;
  oauthReady: OAuthReady;
}

export function AccountActions({ account: a, projects, googleReady, oauthReady }: AccountActionsProps) {
  const confirm = useConfirm();
  const [dialog, setDialog] = useState<"token" | "move" | null>(null);
  const label = PLATFORM_LABELS[a.platform];
  const disconnect = useAction(() => disconnectSocialAccount(a.id), {
    success: `${a.displayName || label} disconnected`,
    onSuccess: () => void invalidate(ACCOUNTS_KEY),
  });

  const via = a.platform === "youtube" ? null : signInFor(a.platform, oauthReady, a);
  const reconnect = a.platform === "youtube" ? (googleReady ? googleConnectUrl(a.projectId) : null) : via ? providerConnectUrl(via, a.projectId) : null;

  const askDisconnect = async () => {
    if (
      await confirm(
        "Disconnect account",
        `Disconnect ${label} account "${a.displayName}"? Its stored tokens are deleted and posts waiting for it will fail. Videos already posted stay on ${label}.`,
      )
    )
      void disconnect.run();
  };

  const items: MenuItem[] = [
    ...(a.platform !== "youtube" ? [{ label: "Update token", onSelect: () => setDialog("token") }] : []),
    ...(projects.length > 1 ? [{ label: "Move to another project", onSelect: () => setDialog("move") }] : []),
    { label: "Disconnect", tone: "danger", onSelect: () => void askDisconnect() },
  ];

  return (
    <div className="account-actions">
      {reconnect ? (
        <a
          className={buttonClass({ variant: "ghost", size: "sm" })}
          href={reconnect}
          title={
            a.platform === "youtube" ? "Sign in again with the account that owns this channel" : `Sign in again with ${PLATFORM_LABELS[via ?? a.platform]}`
          }
        >
          Reconnect
        </a>
      ) : null}
      {disconnect.pending ? (
        <span className="account-busy" role="status">
          <Spinner size="sm" label={null} /> Disconnecting…
        </span>
      ) : (
        <Menu label="More" ariaLabel={`More actions for ${a.displayName || label}`} items={items} />
      )}
      {dialog === "token" ? <TokenDialog account={a} onClose={() => setDialog(null)} /> : null}
      {dialog === "move" ? <MoveAccountDialog account={a} projects={projects} onClose={() => setDialog(null)} /> : null}
    </div>
  );
}
