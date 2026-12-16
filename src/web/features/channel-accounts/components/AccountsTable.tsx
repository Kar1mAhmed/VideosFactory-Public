// The accounts as a table: platform, channel (and the connected channel it is linked to), email,
// username, password (hidden, with Reveal for admins), phone, project and notes. An admin opens an
// account to edit it.
import type { ReactNode } from "react";
import type { ChannelAccountView } from "../../../../../shared/contracts/channel-accounts";
import { PLATFORMS, type Platform } from "../../../../../shared/domain/platforms";
import { Button, CopyButton, PlatformLogo, Table, type Column } from "../../../ui";
import { PLATFORM_WORDS } from "../labels";
import { PasswordCell } from "./PasswordCell";

export interface AccountsTableProps {
  accounts: ChannelAccountView[];
  isAdmin: boolean;
  /** Show the project column (the all-projects page). */
  showProject: boolean;
  onEdit: (account: ChannelAccountView) => void;
  empty: ReactNode;
}

const isPublishingPlatform = (p: string): p is Platform => (PLATFORMS as string[]).includes(p);

const withCopy = (value: string) =>
  value ? (
    <span className="channel-account-copyable">
      <span className="channel-account-value">{value}</span>
      <CopyButton text={value} />
    </span>
  ) : (
    <span className="muted">—</span>
  );

export function AccountsTable({ accounts, isAdmin, showProject, onEdit, empty }: AccountsTableProps) {
  const columns: Column<ChannelAccountView>[] = [
    {
      id: "platform",
      header: "Platform",
      sortValue: (a) => PLATFORM_WORDS[a.platform],
      cell: (a) => (
        <span className="channel-account-platform">
          {isPublishingPlatform(a.platform) ? <PlatformLogo platform={a.platform} size={16} /> : null}
          {PLATFORM_WORDS[a.platform]}
        </span>
      ),
    },
    {
      id: "channel",
      header: "Channel",
      main: true,
      sortValue: (a) => a.channel.toLowerCase(),
      cell: (a) => (
        <div className="stack tight">
          <strong>{a.channel || "—"}</strong>
          {a.socialAccount ? <span className="small muted">Linked to {a.socialAccount.displayName}</span> : null}
        </div>
      ),
    },
    { id: "email", header: "Email", sortValue: (a) => a.email, cell: (a) => withCopy(a.email) },
    { id: "username", header: "Username", sortValue: (a) => a.username.toLowerCase(), cell: (a) => withCopy(a.username) },
    { id: "password", header: "Password", cell: (a) => <PasswordCell account={a} canReveal={isAdmin} /> },
    { id: "phone", header: "Phone", sortValue: (a) => a.phone, cell: (a) => withCopy(a.phone) },
    ...(showProject
      ? [
          {
            id: "project",
            header: "Project",
            sortValue: (a: ChannelAccountView) => a.project?.name ?? "",
            cell: (a: ChannelAccountView) => a.project?.name ?? <span className="muted">—</span>,
          },
        ]
      : []),
    { id: "notes", header: "Notes", cell: (a) => (a.notes ? <span className="small channel-account-notes">{a.notes}</span> : null) },
    ...(isAdmin
      ? [
          {
            id: "actions",
            header: "",
            label: " ",
            cell: (a: ChannelAccountView) => (
              <Button size="sm" variant="ghost" onClick={() => onEdit(a)} aria-label={`Edit ${a.channel || a.username || a.email}`}>
                Edit
              </Button>
            ),
          },
        ]
      : []),
  ];
  return <Table caption="Channel accounts" rows={accounts} columns={columns} rowKey={(a) => a.id} empty={empty} />;
}
