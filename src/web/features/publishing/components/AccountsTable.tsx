// A project's accounts on one platform: name and link, status and token, actions.
import type { SocialAccountView } from "../../../../../shared/contracts/publishing";
import { when } from "../../../lib/format";
import { StatusChip, Table, type Column } from "../../../ui";
import { ACCOUNT_STATUS_LABEL, channelUrl, type OAuthReady } from "../connect";
import { PLATFORM_LABELS } from "../labels";
import { AccountActions } from "./AccountActions";
import { TokenState } from "./TokenState";

export interface AccountsTableProps {
  accounts: SocialAccountView[];
  projects: { id: string; name: string }[];
  googleReady: boolean;
  oauthReady: OAuthReady;
}

const tone = (a: SocialAccountView) => (a.status === "connected" ? "ok" : a.status === "error" ? "danger" : "neutral");

export function AccountsTable({ accounts, projects, googleReady, oauthReady }: AccountsTableProps) {
  const columns: Column<SocialAccountView>[] = [
    {
      id: "account",
      header: "Account",
      main: true,
      cell: (a) => {
        const url = channelUrl(a);
        return (
          <>
            {url ? (
              <a className="t-name" href={url} target="_blank" rel="noreferrer">
                {a.displayName || a.platformAccountId} ↗
              </a>
            ) : (
              <span className="t-name account-name">{a.displayName || <span className="muted">Unnamed</span>}</span>
            )}
            <span className="t-sub">
              {a.connectedAt ? `Connected ${when(a.connectedAt)}` : "Not connected yet"}
              {a.connectedBy ? ` · ${a.connectedBy}` : ""}
            </span>
          </>
        );
      },
    },
    {
      id: "status",
      header: "Status",
      className: "account-col-status",
      cell: (a) => (
        <span className="account-status">
          <StatusChip variant="chip" tone={tone(a)}>
            {ACCOUNT_STATUS_LABEL[a.status]}
          </StatusChip>
          <TokenState account={a} />
          {a.errorMessage ? <span className="token-danger">{a.errorMessage}</span> : null}
        </span>
      ),
    },
    {
      id: "actions",
      header: <span className="sr">Actions</span>,
      label: "",
      className: "account-col-actions",
      cell: (a) => <AccountActions account={a} projects={projects} googleReady={googleReady} oauthReady={oauthReady} />,
    },
  ];
  return (
    <Table
      caption={`${PLATFORM_LABELS[accounts[0]?.platform ?? "youtube"]} accounts`}
      className="accounts-table"
      rows={accounts}
      columns={columns}
      rowKey={(a) => a.id}
    />
  );
}
