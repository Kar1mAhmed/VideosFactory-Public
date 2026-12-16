// The project's connect links: who each is for, how often it was used, and Cancel while open.
import type { ConnectLinkView } from "../../../../../shared/contracts/publishing";
import { calendarDate, plural, when } from "../../../lib/format";
import { StatusChip, Table, type Column } from "../../../ui";
import { CancelLinkButton } from "./CancelLinkButton";

export interface ConnectLinksProps {
  links: ConnectLinkView[];
}

const columns: Column<ConnectLinkView>[] = [
  {
    id: "for",
    header: "For",
    main: true,
    cell: (l) => (
      <>
        <span className="t-name account-name">{l.label || <span className="muted">No label</span>}</span>
        <span className="t-sub">
          by {l.createdBy} {when(l.createdAt)}
        </span>
      </>
    ),
  },
  { id: "used", header: "Used", cell: (l) => (l.useCount ? plural(l.useCount, "channel") : <span className="muted">Not yet</span>) },
  {
    id: "status",
    header: "Status",
    cell: (l) =>
      l.active ? (
        <StatusChip variant="chip" tone="info">
          Open until {calendarDate(l.expiresAt)}
        </StatusChip>
      ) : (
        <StatusChip variant="chip" tone="neutral">
          {l.revokedAt ? "Cancelled" : "Expired"}
        </StatusChip>
      ),
  },
  {
    id: "act",
    header: <span className="sr">Actions</span>,
    label: "",
    className: "account-col-actions",
    cell: (l) => (l.active ? <CancelLinkButton link={l} /> : null),
  },
];

export function ConnectLinks({ links }: ConnectLinksProps) {
  const shown = links.filter((l) => l.active || l.useCount > 0);
  if (!shown.length) return null;
  return (
    <div className="connect-links">
      <span className="label">Connect links</span>
      <Table caption="Connect links" className="accounts-table" rows={shown} columns={columns} rowKey={(l) => l.id} />
    </div>
  );
}
