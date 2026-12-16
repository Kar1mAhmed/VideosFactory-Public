// The accounts of every project, or of one: the list, an Add button and the edit dialog for
// admins, and the password log under it (admins).
import { useState } from "react";
import type { ChannelAccountView } from "../../../../../shared/contracts/channel-accounts";
import { useQuery } from "../../../lib/query";
import { Button, EmptyState, QueryState, SkeletonRows, Toolbar } from "../../../ui";
import { useAuth } from "../../auth";
import { PROJECTS_KEY, listProjects } from "../../projects";
import { accountsKey, listAccounts } from "../api";
import { AccountDialog } from "./AccountDialog";
import { AccountsTable } from "./AccountsTable";
import { AuditLog } from "./AuditLog";

export interface AccountsViewProps {
  /** One project's accounts; none for every account. */
  projectId?: string;
}

export function AccountsView({ projectId }: AccountsViewProps) {
  const { user } = useAuth();
  const isAdmin = user.role === "admin";
  const key = accountsKey(projectId);
  const list = useQuery(key, () => listAccounts(key));
  const projects = useQuery(PROJECTS_KEY, listProjects);
  // "new" for the add dialog, an account to edit, or null when closed.
  const [open, setOpen] = useState<ChannelAccountView | "new" | null>(null);

  return (
    <div className="stack">
      {isAdmin ? (
        <Toolbar>
          <Button onClick={() => setOpen("new")}>Add account</Button>
        </Toolbar>
      ) : null}
      <QueryState query={list} skeleton={<SkeletonRows rows={4} />}>
        {(data) => (
          <>
            <AccountsTable
              accounts={data.accounts}
              isAdmin={isAdmin}
              showProject={!projectId}
              onEdit={setOpen}
              empty={
                <EmptyState title="No accounts yet">
                  {isAdmin ? "Add the email, username, password and phone number each channel is signed up with." : "An admin adds them here."}
                </EmptyState>
              }
            />
            {open ? (
              <AccountDialog
                account={open === "new" ? undefined : open}
                fixedProjectId={projectId}
                projects={projects.data ?? []}
                channels={data.channels}
                onClose={() => setOpen(null)}
              />
            ) : null}
          </>
        )}
      </QueryState>
      {isAdmin ? <AuditLog projectId={projectId} /> : null}
    </div>
  );
}
