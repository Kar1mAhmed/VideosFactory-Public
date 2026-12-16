// Your account: who you are, your photo, sign out, the password, and how the dashboard looks.
import { useState, type FormEvent } from "react";
import { useAuth } from "../../auth";
import { useAction } from "../../../lib/hooks";
import { clearQueryCache } from "../../../lib/query";
import { Button, Card, Field, Input, PageHead } from "../../../ui";
import { changePassword, signOut } from "../api";
import { AppearanceSection } from "../components/AppearanceSection";
import { PhotoSection } from "../components/PhotoSection";

export function AccountPage() {
  const { user, refresh } = useAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const leave = useAction(async () => {
    await signOut();
    // Nothing of this account may show to the next person signing in on this tab.
    clearQueryCache();
    await refresh();
  });
  const save = useAction(() => changePassword({ current, next }), {
    success: "Password changed",
    onSuccess: () => {
      setCurrent("");
      setNext("");
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void save.run();
  };
  return (
    <div className="page">
      <PageHead
        title="Your account"
        lead={`${user.name} · ${user.email} · ${user.kind === "creator" ? "Creator" : user.role === "admin" ? "Admin" : "Member"}`}
      >
        <Button variant="ghost" pending={leave.pending} onClick={() => void leave.run()}>
          Sign out
        </Button>
      </PageHead>
      <PhotoSection />
      <AppearanceSection />
      <Card as="form" className="form account-form" onSubmit={submit}>
        <h2 className="h2">Change password</h2>
        <Field label="Current password">
          <Input id="pw-current" type="password" required autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        </Field>
        <Field label="New password" help="At least 10 characters.">
          <Input id="pw-next" type="password" required minLength={10} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        </Field>
        <Button type="submit" className="self-start" pending={save.pending} pendingLabel="Saving…">
          Change password
        </Button>
      </Card>
    </div>
  );
}
