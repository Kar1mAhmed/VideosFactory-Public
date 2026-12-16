// An account's password in the table: hidden by default. An admin reveals it with a click (the
// server logs who and when), copies it, and hides it again; it is kept only in this cell's state,
// never in the query cache, and is hidden again when the account changes. Others see only whether
// one is saved.
import { useState } from "react";
import type { ChannelAccountView } from "../../../../../shared/contracts/channel-accounts";
import { useAction } from "../../../lib/hooks";
import { invalidate } from "../../../lib/query";
import { Button, CopyButton } from "../../../ui";
import { CHANNEL_ACCOUNTS_KEY, revealPassword } from "../api";

export interface PasswordCellProps {
  account: ChannelAccountView;
  canReveal: boolean;
}

export function PasswordCell({ account, canReveal }: PasswordCellProps) {
  const [shown, setShown] = useState<{ updatedAt: string; password: string } | null>(null);
  const reveal = useAction(() => revealPassword(account.id), {
    onSuccess: (password) => {
      setShown({ updatedAt: account.updatedAt, password });
      // The log now has this reveal.
      void invalidate(`${CHANNEL_ACCOUNTS_KEY}/audit`);
    },
  });
  const label = account.channel || account.username || account.email;

  if (!account.hasPassword) return <span className="muted">None</span>;
  if (!canReveal) return <span className="muted">Saved</span>;
  if (shown && shown.updatedAt === account.updatedAt) {
    return (
      <span className="channel-account-password">
        <code className="channel-account-password-value">{shown.password}</code>
        <CopyButton text={shown.password} />
        <Button size="sm" variant="ghost" onClick={() => setShown(null)} aria-label={`Hide the password of ${label}`}>
          Hide
        </Button>
      </span>
    );
  }
  return (
    <span className="channel-account-password">
      <span className="channel-account-password-mask" aria-label="Password hidden">
        ••••••••
      </span>
      <Button size="sm" variant="ghost" onClick={() => void reveal.run()} pending={reveal.pending} aria-label={`Reveal the password of ${label}`}>
        Reveal
      </Button>
    </span>
  );
}
