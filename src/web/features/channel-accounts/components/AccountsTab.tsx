// A project's Accounts tab: only that project's channel accounts.
import { AccountsView } from "./AccountsView";

export interface AccountsTabProps {
  project: { id: string; name: string };
}

export function AccountsTab({ project }: AccountsTabProps) {
  return <AccountsView projectId={project.id} />;
}
