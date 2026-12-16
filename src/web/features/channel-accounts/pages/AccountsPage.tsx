// Accounts: every channel account in one place, with the email, username, password and phone number
// it is signed up with, its notes and its project. Passwords stay hidden; admins reveal one at a
// time, and each reveal is logged.
import { PageHead } from "../../../ui";
import { AccountsView } from "../components/AccountsView";

export function AccountsPage() {
  return (
    <div className="page">
      <PageHead
        title="Accounts"
        lead="The email, username, password and phone number each channel is signed up with. Passwords are stored encrypted; only admins can reveal them, and every reveal is logged."
      />
      <AccountsView />
    </div>
  );
}
