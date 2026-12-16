// Add or edit a channel account (admins): platform, channel, email, username, phone, notes, the
// project and the connected channel it belongs to, and the password. The saved password is never
// loaded here: a new one replaces it, "Remove the saved password" clears it, and leaving the field
// empty keeps it. Only the fields that changed are sent. Remove sits at the bottom left.
import { useState, type FormEvent } from "react";
import {
  CHANNEL_ACCOUNT_LIMITS,
  CHANNEL_ACCOUNT_PLATFORMS,
  type ChannelAccountPlatform,
  type ChannelAccountUpdateInput,
  type ChannelAccountView,
  type LinkableChannelView,
} from "../../../../../shared/contracts/channel-accounts";
import { useAction } from "../../../lib/hooks";
import { invalidate } from "../../../lib/query";
import { Button, Checkbox, Field, Input, Modal, Select, Textarea, useConfirm } from "../../../ui";
import { CHANNEL_ACCOUNTS_KEY, createAccount, deleteAccount, updateAccount } from "../api";
import { PLATFORM_WORDS } from "../labels";

export interface AccountDialogProps {
  /** The account to edit; none to add a new one. */
  account?: ChannelAccountView;
  /** Set on a project's tab: the account belongs to this project and the choice is hidden. */
  fixedProjectId?: string;
  projects: { id: string; name: string }[];
  channels: LinkableChannelView[];
  onClose: () => void;
}

export function AccountDialog({ account, fixedProjectId, projects, channels, onClose }: AccountDialogProps) {
  const confirm = useConfirm();
  const start = {
    platform: account?.platform ?? ("youtube" as ChannelAccountPlatform),
    channel: account?.channel ?? "",
    email: account?.email ?? "",
    username: account?.username ?? "",
    phone: account?.phone ?? "",
    notes: account?.notes ?? "",
    projectId: account ? (account.project?.id ?? "") : (fixedProjectId ?? ""),
    socialAccountId: account?.socialAccount?.id ?? "",
  };
  const [v, setV] = useState(start);
  const [password, setPassword] = useState("");
  const [removePassword, setRemovePassword] = useState(false);
  const set = <K extends keyof typeof start>(k: K, value: (typeof start)[K]) => setV((old) => ({ ...old, [k]: value }));
  const changed = (Object.keys(start) as (keyof typeof start)[]).filter((k) => v[k] !== start[k]);
  const dirty = changed.length > 0 || password !== "" || removePassword;
  const ready = Boolean(v.channel.trim() || v.email.trim() || v.username.trim()) && (!account || dirty);

  const done = () => {
    void invalidate(CHANNEL_ACCOUNTS_KEY);
    onClose();
  };
  const send = () => {
    if (!account)
      return createAccount({
        ...v,
        projectId: v.projectId || null,
        socialAccountId: v.socialAccountId || null,
        ...(password ? { password } : {}),
      });
    const input: ChannelAccountUpdateInput = {};
    for (const k of changed) {
      if (k === "projectId" || k === "socialAccountId") input[k] = v[k] || null;
      else if (k === "platform") input.platform = v.platform;
      else input[k] = v[k];
    }
    if (removePassword) input.password = null;
    else if (password) input.password = password;
    return updateAccount(account.id, input);
  };
  const save = useAction(send, { success: account ? "Account saved" : "Account added", onSuccess: done });
  const remove = useAction(() => deleteAccount(account?.id ?? ""), { success: "Account removed", onSuccess: done });

  const close = async () => {
    if (!dirty || (await confirm("Discard changes?", "What you changed in this account is not saved.", true))) onClose();
  };
  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (ready && !save.pending) void save.run();
  };
  const askRemove = async () => {
    const name = account?.channel || account?.username || account?.email || "This account";
    if (account && (await confirm("Remove account", `${name} and its saved password are removed for everyone.`, true))) void remove.run();
  };

  // A connected channel of the chosen project (or of any, when none is chosen).
  const linkable = channels.filter((c) => !v.projectId || c.projectId === v.projectId);
  const channelOptions = [{ value: "", label: "Not linked" }, ...linkable.map((c) => ({ value: c.id, label: `${c.displayName || c.id} (${c.platform})` }))];
  if (account?.socialAccount && !linkable.some((c) => c.id === account.socialAccount?.id))
    channelOptions.push({ value: account.socialAccount.id, label: account.socialAccount.displayName });
  const pickChannel = (id: string) => {
    const picked = channels.find((c) => c.id === id);
    setV((old) => ({ ...old, socialAccountId: id, projectId: picked ? picked.projectId : old.projectId }));
  };

  return (
    <Modal
      title={account ? "Account" : "New account"}
      size="lg"
      onClose={() => void close()}
      footer={
        <>
          {account ? (
            <Button variant="danger" className="modal-foot-start" onClick={askRemove} pending={remove.pending}>
              Remove
            </Button>
          ) : (
            <span className="modal-foot-start" />
          )}
          <Button variant="ghost" onClick={() => void close()}>
            Cancel
          </Button>
          <Button type="submit" form="channel-account-form" disabled={!ready} pending={save.pending}>
            {account ? "Save changes" : "Add account"}
          </Button>
        </>
      }
    >
      <form id="channel-account-form" className="channel-account-form" onSubmit={submit} autoComplete="off">
        <Field label="Platform">
          <Select
            value={v.platform}
            onChange={(e) => set("platform", e.target.value as ChannelAccountPlatform)}
            options={CHANNEL_ACCOUNT_PLATFORMS.map((p) => ({ value: p, label: PLATFORM_WORDS[p] }))}
          />
        </Field>
        <Field label="Channel">
          <Input
            value={v.channel}
            onChange={(e) => set("channel", e.target.value)}
            placeholder="Channel name or @handle"
            maxLength={CHANNEL_ACCOUNT_LIMITS.channel}
          />
        </Field>
        <Field label="Email">
          <Input type="email" value={v.email} onChange={(e) => set("email", e.target.value)} maxLength={CHANNEL_ACCOUNT_LIMITS.email} />
        </Field>
        <Field label="Username">
          <Input value={v.username} onChange={(e) => set("username", e.target.value)} maxLength={CHANNEL_ACCOUNT_LIMITS.username} />
        </Field>
        <Field label="Phone number">
          <Input type="tel" value={v.phone} onChange={(e) => set("phone", e.target.value)} maxLength={CHANNEL_ACCOUNT_LIMITS.phone} />
        </Field>
        <Field
          label={account?.hasPassword ? "New password" : "Password"}
          help={
            account?.hasPassword
              ? "Leave empty to keep the saved one. Saved encrypted; only admins can reveal it."
              : "Saved encrypted; only admins can reveal it."
          }
        >
          <Input
            type="password"
            autoComplete="new-password"
            value={password}
            disabled={removePassword}
            onChange={(e) => setPassword(e.target.value)}
            maxLength={CHANNEL_ACCOUNT_LIMITS.password}
          />
        </Field>
        {account?.hasPassword ? (
          <Checkbox className="channel-account-form-wide" label="Remove the saved password" checked={removePassword} onChange={setRemovePassword} />
        ) : null}
        {fixedProjectId ? null : (
          <Field label="Project">
            <Select
              value={v.projectId}
              onChange={(e) => setV((old) => ({ ...old, projectId: e.target.value, socialAccountId: "" }))}
              options={[{ value: "", label: "No project" }, ...projects.map((p) => ({ value: p.id, label: p.name }))]}
            />
          </Field>
        )}
        <Field label="Connected channel" help="The channel in Distribution this account signs in to, if any.">
          <Select value={v.socialAccountId} onChange={(e) => pickChannel(e.target.value)} options={channelOptions} />
        </Field>
        <Field label="Notes" className="channel-account-form-wide">
          <Textarea
            value={v.notes}
            onChange={(e) => set("notes", e.target.value)}
            rows={3}
            maxLength={CHANNEL_ACCOUNT_LIMITS.notes}
            placeholder="Recovery email, who has the phone, 2FA…"
          />
        </Field>
      </form>
    </Modal>
  );
}
