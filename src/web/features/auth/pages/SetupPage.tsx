// First run: the person holding the setup code creates the admin account, then the starter styles
// and skills are installed one by one while they wait.
import { useState } from "react";
import type { SetupInput } from "../../../../../shared/contracts/auth";
import { Button, Field, FormError, Input, Spinner } from "../../../ui";
import { installStarterLibrary } from "../../settings";
import { setUpAdmin } from "../api";
import { AuthCard } from "../components/AuthCard";
import { useAuthSubmit } from "../hooks";

export interface SetupPageProps {
  onDone: () => Promise<void>;
}

export function SetupPage({ onDone }: SetupPageProps) {
  const [f, setF] = useState<SetupInput>({ code: "", name: "", email: "", password: "" });
  const [progress, setProgress] = useState<string | null>(null);
  const { onSubmit, pending, refused } = useAuthSubmit(async () => {
    await setUpAdmin(f);
    setProgress("Installing the starter library…");
    try {
      await installStarterLibrary(setProgress);
    } catch {
      // The account exists; the library can be installed later from the Styles page.
    }
    await onDone();
  });
  const set = (k: keyof SetupInput) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  // Which field a refusal is about: the code (403) or the password (a 400 that names it).
  const badCode = refused?.status === 403;
  const badPassword = refused?.status === 400 && /password/i.test(refused.message);

  return (
    <AuthCard
      title="Set up VideosFactory"
      documentTitle="Set up"
      lead="Create the first admin account. You need the setup code that was generated when the site was deployed."
    >
      {progress ? (
        <div className="stack" role="status">
          <div className="row">
            <Spinner label={null} />
            <strong>{progress}</strong>
          </div>
          <p className="small muted">This takes a few seconds. Keep this page open.</p>
        </div>
      ) : (
        <form className="form" onSubmit={onSubmit}>
          <Field label="Setup code">
            <Input className="mono" required autoComplete="off" value={f.code} onChange={set("code")} invalid={badCode} />
          </Field>
          <Field label="Your name">
            <Input required autoComplete="name" value={f.name} onChange={set("name")} />
          </Field>
          <Field label="Email">
            <Input type="email" required autoComplete="username" value={f.email} onChange={set("email")} />
          </Field>
          <Field label="Password" help="At least 10 characters.">
            <Input type="password" required minLength={10} autoComplete="new-password" value={f.password} onChange={set("password")} invalid={badPassword} />
          </Field>
          <FormError message={refused?.message ?? null} />
          <Button type="submit" block pending={pending} pendingLabel="Creating…">
            Create admin account
          </Button>
        </form>
      )}
    </AuthCard>
  );
}
