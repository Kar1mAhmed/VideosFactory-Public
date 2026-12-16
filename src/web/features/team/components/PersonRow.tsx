// One person on the Team page: who they are, their role and state, and (for admins) a link to send
// them and More (photo, role, access, and Claude for a creator). Role and access changes show at once
// and roll back on failure.
// An admin, or the person themself, changes the photo by clicking it or through More.
import type { TeamListView, TeamUserView, UserUpdateInput } from "../../../../../shared/contracts/team";
import { when } from "../../../lib/format";
import { useAction } from "../../../lib/hooks";
import { optimisticUpdate } from "../../../lib/query";
import { Avatar, Button, Chip, FileInput, ListRow, Menu, Pressable, StatusChip, useConfirm, type MenuItem } from "../../../ui";
import { TEAM_KEY, newInviteLink, setClaudeAccess, updatePerson } from "../api";
import { PHOTO_ACCEPT, usePhoto } from "../hooks";
import type { InviteLink } from "./InviteLinkModal";

export interface PersonRowProps {
  person: TeamUserView;
  isMe: boolean;
  isAdmin: boolean;
  onLink: (link: InviteLink) => void;
  /** A creator's new password, chosen by an admin. */
  onSetPassword: (person: TeamUserView) => void;
}

export function PersonRow({ person: u, isMe, isAdmin, onLink, onSetPassword }: PersonRowProps) {
  const confirm = useConfirm();
  const link = useAction(() => newInviteLink(u.id), { onSuccess: (r) => onLink({ name: u.name, url: r.inviteUrl }) });
  const change = useAction(
    async (input: UserUpdateInput, patch: Partial<TeamUserView>, done: string) => {
      // The undo puts back only the fields this change set, on this person.
      const was = Object.fromEntries(Object.keys(patch).map((f) => [f, u[f as keyof TeamUserView]])) as Partial<TeamUserView>;
      const set = (fields: Partial<TeamUserView>) => (old: TeamListView | undefined) => ({
        users: (old?.users ?? []).map((x) => (x.id === u.id ? { ...x, ...fields } : x)),
      });
      await optimisticUpdate<TeamListView, unknown>(TEAM_KEY, set(patch), () => updatePerson(u.id, input), set(was));
      return done;
    },
    { success: (done) => done },
  );
  const claude = useAction(
    async (on: boolean) => {
      const set = (claudeAccess: boolean) => (old: TeamListView | undefined) => ({
        users: (old?.users ?? []).map((x) => (x.id === u.id ? { ...x, claudeAccess } : x)),
      });
      await optimisticUpdate<TeamListView, unknown>(TEAM_KEY, set(on), () => setClaudeAccess(u.id, on), set(!on));
      return on ? `${u.name} can use Claude now` : `${u.name} can no longer use Claude`;
    },
    { success: (done) => done },
  );
  const photo = usePhoto(u);
  const mayEditPhoto = isAdmin || isMe;
  const admin = u.role === "admin";
  const creator = u.kind === "creator";
  const active = Boolean(u.is_active);
  const deactivate = async () => {
    if (await confirm("Deactivate", `${u.name} is signed out at once and can no longer sign in. Their work stays; you can reactivate them later.`))
      void change.run({ isActive: false }, { is_active: 0 }, `${u.name} can no longer sign in`);
  };
  const photoItems: MenuItem[] = mayEditPhoto
    ? [
        { label: u.avatarUrl ? "Change photo" : "Add photo", onSelect: photo.choose },
        ...(u.avatarUrl ? [{ label: "Remove photo", onSelect: () => void photo.remove.run() }] : []),
      ]
    : [];
  const accessItems: MenuItem[] =
    isAdmin && !isMe
      ? [
          // A creator stays a creator: they cannot be made an admin. Claude is off for them until an admin turns it on.
          ...(creator
            ? [{ label: u.claudeAccess ? "Turn off Claude" : "Turn on Claude", onSelect: () => void claude.run(!u.claudeAccess) }]
            : [
                {
                  label: admin ? "Make member" : "Make admin",
                  onSelect: () =>
                    void change.run(
                      { role: admin ? "member" : "admin" },
                      { role: admin ? "member" : "admin" },
                      `${u.name} is now ${admin ? "a member" : "an admin"}`,
                    ),
                },
              ]),
          {
            label: active ? "Deactivate" : "Reactivate",
            tone: active ? "danger" : undefined,
            onSelect: () => (active ? void deactivate() : void change.run({ isActive: true }, { is_active: 1 }, `${u.name} can sign in again`)),
          },
        ]
      : [];
  const avatar = <Avatar name={u.name} src={u.avatarUrl} decorative />;

  return (
    <ListRow
      className={active ? undefined : "person-row-inactive"}
      start={
        mayEditPhoto ? (
          <>
            <Pressable
              className="person-photo"
              aria-label={u.avatarUrl ? `Change ${isMe ? "your" : `${u.name}'s`} photo` : `Add ${isMe ? "your" : `${u.name}'s`} photo`}
              title={u.avatarUrl ? "Change photo" : "Add photo"}
              disabled={photo.pending}
              onClick={photo.choose}
            >
              {avatar}
            </Pressable>
            <FileInput ref={photo.inputRef} accept={PHOTO_ACCEPT} aria-label={`Photo for ${u.name}`} onChange={photo.onFile} />
          </>
        ) : (
          avatar
        )
      }
      title={
        <span className="person-row-name">
          {u.name}
          {isMe ? <Chip tone="soft">You</Chip> : null}
        </span>
      }
      sub={`${u.email} · joined ${when(u.created_at)}`}
      end={
        <span className="row person-row-end">
          <Chip tone={admin ? "ink" : "soft"}>{creator ? "Creator" : admin ? "Admin" : "Member"}</Chip>
          {creator && u.claudeAccess ? <Chip tone="soft">Claude on</Chip> : null}
          {!active ? <StatusChip tone="neutral">Deactivated</StatusChip> : !u.has_password ? <StatusChip tone="warn">Invite not used yet</StatusChip> : null}
          {isAdmin && creator ? (
            <Button variant="ghost" size="sm" onClick={() => onSetPassword(u)}>
              Set password
            </Button>
          ) : isAdmin ? (
            <Button variant="ghost" size="sm" pending={link.pending} onClick={() => void link.run()}>
              {u.has_password ? "Reset link" : "New invite link"}
            </Button>
          ) : null}
          {mayEditPhoto ? <Menu label="More" ariaLabel={`More actions for ${u.name}`} items={[...photoItems, ...accessItems]} /> : null}
        </span>
      }
    />
  );
}
