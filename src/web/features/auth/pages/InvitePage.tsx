// A one-time link: a new person chooses their password, or someone resets theirs.
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "../../../lib/query";
import { Button, Field, FormError, Input, QueryState, SkeletonText } from "../../../ui";
import { acceptInvite, getInvite, inviteKey } from "../api";
import { AuthCard } from "../components/AuthCard";
import { useAuthSubmit } from "../hooks";

export interface InvitePageProps {
  onDone: () => Promise<void>;
}

export function InvitePage({ onDone }: InvitePageProps) {
  const { token = "" } = useParams();
  const nav = useNavigate();
  const invite = useQuery(inviteKey(token), () => getInvite(token));
  const [password, setPassword] = useState("");
  const { onSubmit, pending, refused } = useAuthSubmit(async () => {
    await acceptInvite(token, { password });
    nav("/", { replace: true });
    await onDone();
  });
  const data = invite.data;
  const title = !data ? "Invite link" : data.purpose === "reset" ? "Choose a new password" : `Welcome, ${data.name}`;

  return (
    <AuthCard title={title} lead={data ? `This sets the password for ${data.email}.` : undefined}>
      <QueryState query={invite} skeleton={<SkeletonText lines={3} />}>
        {() => (
          <form className="form" onSubmit={onSubmit}>
            <Field label="Password" help="At least 10 characters.">
              <Input
                type="password"
                required
                minLength={10}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                invalid={refused?.status === 400}
              />
            </Field>
            <FormError message={refused?.message ?? null} />
            <Button type="submit" block pending={pending} pendingLabel="Saving…">
              Save and sign in
            </Button>
          </form>
        )}
      </QueryState>
    </AuthCard>
  );
}
