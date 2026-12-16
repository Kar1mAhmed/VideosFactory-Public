// Sign in with email and password. Accounts are made by an invite link, not here. A refused
// sign-in stays above the button, the password marked, while the person types it again.
import { useState } from "react";
import { clearQueryCache } from "../../../lib/query";
import { Button, Field, FormError, Input } from "../../../ui";
import { signIn } from "../api";
import { AuthCard } from "../components/AuthCard";
import { useAuthSubmit } from "../hooks";

export interface LoginPageProps {
  onDone: () => Promise<void>;
}

export function LoginPage({ onDone }: LoginPageProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { onSubmit, pending, refused } = useAuthSubmit(async () => {
    await signIn({ email, password });
    // Whoever used this tab before (a session that ran out, another account) leaves nothing cached.
    clearQueryCache();
    await onDone();
  });
  const wrong = refused?.status === 401;
  return (
    <AuthCard title="VideosFactory" documentTitle="Sign in" lead="Sign in to your Videos Factory account.">
      <form className="form" onSubmit={onSubmit}>
        <Field label="Email">
          <Input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} invalid={wrong} />
        </Field>
        <Field label="Password">
          <Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} invalid={wrong} />
        </Field>
        <FormError message={refused?.message ?? null} />
        <Button type="submit" block pending={pending} pendingLabel="Signing in…">
          Sign in
        </Button>
        <p className="small muted">
          No account yet? Accounts are by invitation: ask your team's admin for an invite link, or <a href="/">request access</a>.
        </p>
      </form>
    </AuthCard>
  );
}
