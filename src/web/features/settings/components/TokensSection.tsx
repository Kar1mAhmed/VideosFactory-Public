// Step 2 on the Claude page: access tokens. Admins create one by name (shown once, in a dialog) and
// revoke one, which leaves the list at once and comes back if the server refuses. Each token can name
// the person it works for: what Claude makes with it then shows that person's name. A creator
// creates and revokes their own tokens, which always work for them.
import { useState, type FormEvent } from "react";
import type { AccessTokenView, ClaudeConnectionView } from "../../../../../shared/contracts/settings";
import { when } from "../../../lib/format";
import { useAction } from "../../../lib/hooks";
import { invalidate, optimisticUpdate } from "../../../lib/query";
import { Button, EmptyState, Field, Input, List, ListRow, Select, useConfirm } from "../../../ui";
import { useQuery } from "../../../lib/query";
import { TEAM_KEY, listTeam } from "../../team";
import { CLAUDE_KEY, createAccessToken, revokeAccessToken, setAccessTokenOwner } from "../api";
import { TokenCreatedModal } from "./TokenCreatedModal";

export interface TokensSectionProps {
  tokens: AccessTokenView[];
  isAdmin: boolean;
  /** A creator: their own tokens only, without the owner choice. */
  isCreator?: boolean;
}

export function TokensSection({ tokens, isAdmin, isCreator = false }: TokensSectionProps) {
  const confirm = useConfirm();
  const people = useQuery(isAdmin ? TEAM_KEY : null, listTeam, { staleTime: 60_000 });
  const setOwner = useAction((t: AccessTokenView, ownerId: string) => setAccessTokenOwner(t.id, ownerId || null), {
    success: "Owner saved",
    onSuccess: () => void invalidate(CLAUDE_KEY),
  });
  const [name, setName] = useState("");
  const [fresh, setFresh] = useState<string | null>(null);
  const create = useAction(() => createAccessToken(name), {
    onSuccess: (r) => {
      setFresh(r.token);
      setName("");
      void invalidate(CLAUDE_KEY);
    },
  });
  const revoke = useAction(
    (t: AccessTokenView) =>
      optimisticUpdate<ClaudeConnectionView, unknown>(
        CLAUDE_KEY,
        (old) => (old ? { ...old, tokens: old.tokens.filter((x) => x.id !== t.id) } : { mcpUrl: "", instructions: "", defaultInstructions: "", tokens: [] }),
        () => revokeAccessToken(t.id),
        // Only this token comes back; another revoked meanwhile stays gone.
        (cur) =>
          !cur
            ? { mcpUrl: "", instructions: "", defaultInstructions: "", tokens: [t] }
            : cur.tokens.some((x) => x.id === t.id)
              ? cur
              : { ...cur, tokens: [...cur.tokens, t] },
      ),
    { success: "Token revoked" },
  );
  const askRevoke = async (t: AccessTokenView) => {
    if (await confirm("Revoke token", `Any Claude session using "${t.name}" stops working at once. This cannot be undone.`, true)) void revoke.run(t);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void create.run();
  };

  return (
    <section className="stack" aria-labelledby="tokens-title">
      <h2 className="h2" id="tokens-title">
        2. Access tokens
      </h2>
      {isAdmin || isCreator ? (
        <form className="row settings-token-form" onSubmit={submit}>
          <Field label="New token name" className="grow">
            <Input required placeholder="e.g. Daily production session" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Button type="submit" pending={create.pending} pendingLabel="Creating…">
            Create token
          </Button>
        </form>
      ) : (
        <p className="muted">Only an admin can create or revoke tokens.</p>
      )}
      {tokens.length ? (
        <List label="Access tokens">
          {tokens.map((t) => (
            <ListRow
              key={t.id}
              title={t.name}
              sub={
                <>
                  <span className="mono">{t.prefix}…</span> · created {when(t.created_at)} ·{" "}
                  {t.last_used_at ? `last used ${when(t.last_used_at)}` : "never used"}
                </>
              }
              end={
                isAdmin ? (
                  <div className="row">
                    <Select
                      size="sm"
                      aria-label={`Who ${t.name} works for`}
                      value={t.owner_id ?? ""}
                      disabled={setOwner.pending}
                      onChange={(e) => void setOwner.run(t, e.target.value)}
                      options={[
                        { value: "", label: "Shown as Claude" },
                        ...(people.data?.users ?? [])
                          .filter((u) => u.is_active || u.id === t.owner_id)
                          .map((u) => ({ value: u.id, label: `Works for ${u.name}` })),
                      ]}
                    />
                    // One revoke at a time: the others wait instead of being dropped without a word.
                    <Button variant="danger" size="sm" disabled={revoke.pending} onClick={() => void askRevoke(t)}>
                      Revoke
                    </Button>
                  </div>
                ) : isCreator ? (
                  <Button variant="danger" size="sm" disabled={revoke.pending} onClick={() => void askRevoke(t)}>
                    Revoke
                  </Button>
                ) : t.owner_name ? (
                  <span className="muted">Works for {t.owner_name}</span>
                ) : null
              }
            />
          ))}
        </List>
      ) : (
        <EmptyState compact title="No access tokens yet">
          <p className="muted">Create one to let a Claude session connect.</p>
        </EmptyState>
      )}
      {fresh ? <TokenCreatedModal token={fresh} onClose={() => setFresh(null)} /> : null}
    </section>
  );
}
