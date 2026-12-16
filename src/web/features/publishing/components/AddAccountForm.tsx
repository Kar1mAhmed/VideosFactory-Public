// Add a Facebook, Instagram or TikTok account by hand: its name, its id and a pasted token.
import { useState, type FormEvent } from "react";
import type { Platform } from "../../../../../shared/domain/platforms";
import { useAction } from "../../../lib/hooks";
import { invalidate } from "../../../lib/query";
import { Button, Field, Input } from "../../../ui";
import { ACCOUNTS_KEY, addSocialAccount, saveSocialTokens } from "../api";
import { PLATFORM_LABELS } from "../labels";

export interface AddAccountFormProps {
  platform: Platform;
  projectId: string;
  onDone: () => void;
}

export function AddAccountForm({ platform, projectId, onDone }: AddAccountFormProps) {
  const [displayName, setDisplayName] = useState("");
  const [platformAccountId, setPlatformAccountId] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const label = PLATFORM_LABELS[platform];
  const save = useAction(
    async () => {
      const account = await addSocialAccount({ projectId, platform, displayName, platformAccountId });
      if (accessToken.trim()) await saveSocialTokens(account.id, { accessToken: accessToken.trim() });
    },
    {
      success: `${label} connected`,
      onSuccess: () => {
        void invalidate(ACCOUNTS_KEY);
        onDone();
      },
      // The account may exist without its token: show it either way.
      onError: () => void invalidate(ACCOUNTS_KEY),
    },
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void save.run();
  };
  return (
    <form onSubmit={submit} className="stack add-channel">
      <Field label="Display name" help={`E.g. "My ${label} account"`}>
        <Input required autoFocus value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
      </Field>
      <Field label="Account or Page ID" help="The platform's own id for the account.">
        <Input required value={platformAccountId} onChange={(e) => setPlatformAccountId(e.target.value)} />
      </Field>
      <Field label="Access token" help="Paste the token now, or add it later with Update token.">
        <Input type="password" autoComplete="off" value={accessToken} onChange={(e) => setAccessToken(e.target.value)} />
      </Field>
      <div className="row">
        <Button type="submit" size="sm" pending={save.pending}>
          Add {label} account
        </Button>
        <Button variant="soft" size="sm" disabled={save.pending} onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
