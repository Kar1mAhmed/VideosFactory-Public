// "Update token": paste a new access token for an account connected by hand.
import { useId, useState, type FormEvent } from "react";
import type { SocialAccountView } from "../../../../../shared/contracts/publishing";
import { useAction } from "../../../lib/hooks";
import { invalidate } from "../../../lib/query";
import { Button, Field, Input, Modal } from "../../../ui";
import { ACCOUNTS_KEY, saveSocialTokens } from "../api";
import { PLATFORM_LABELS } from "../labels";

export interface TokenDialogProps {
  account: SocialAccountView;
  onClose: () => void;
}

export function TokenDialog({ account, onClose }: TokenDialogProps) {
  const [token, setToken] = useState("");
  const save = useAction(() => saveSocialTokens(account.id, { accessToken: token.trim() }), {
    success: "Token updated",
    onSuccess: () => {
      void invalidate(ACCOUNTS_KEY);
      onClose();
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (token.trim()) void save.run();
  };
  const label = PLATFORM_LABELS[account.platform];
  const formId = useId();
  return (
    <Modal
      title={`Update token: ${account.displayName || label}`}
      size="sm"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={save.pending}>
            Cancel
          </Button>
          <Button type="submit" form={formId} pending={save.pending} disabled={!token.trim()}>
            Save token
          </Button>
        </>
      }
    >
      <form id={formId} className="stack" onSubmit={submit}>
        <Field label={`New ${label} access token`} help="Shown only while you type. It replaces the stored token.">
          <Input type="password" required autoFocus autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}
