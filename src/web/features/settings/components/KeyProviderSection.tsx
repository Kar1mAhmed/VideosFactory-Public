// One service on the Configuration page: what it is for, its keys, Add, and for ElevenLabs
// Refresh credits (asks the service again for every key's credits). A Modal section adds the total left.
import type { KeyProviderView, KeyView } from "../../../../../shared/contracts/settings";
import { plural } from "../../../lib/format";
import { useAction } from "../../../lib/hooks";
import { invalidate } from "../../../lib/query";
import { Button, EmptyState, List } from "../../../ui";
import { KEYS_KEY, refreshAllCredits } from "../api";
import { KeyRow } from "./KeyRow";

export interface KeyProviderSectionProps {
  provider: KeyProviderView;
  keys: KeyView[];
  isAdmin: boolean;
  onAdd: () => void;
  onEdit: (key: KeyView) => void;
}

/** What is missing while a service has no key. */
const withoutKey = (p: KeyProviderView) =>
  p.hasServerSecret
    ? "Until you add one, the key set as a server secret is used for every project."
    : p.id === "gdrive"
      ? "Without it, library sounds stored in Google Drive do not play or download."
      : p.id === "modal"
        ? "Without one, English and German voiceovers cannot be generated."
        : "Without a key, voice search is off and Claude cannot make voiceovers.";

export function KeyProviderSection({ provider: p, keys, isAdmin, onAdd, onEdit }: KeyProviderSectionProps) {
  const titleId = `keys-${p.id}`;
  const tracksCredit = keys.some((k) => k.credit);
  const credits = keys.flatMap((k) => (k.credit ? [k.credit] : []));
  const readable = credits.filter((c) => c.level !== "error" && c.left != null);
  const attention = credits.filter((c) => c.level === "out" || c.level === "low" || c.level === "error").length;
  const refresh = useAction(refreshAllCredits, {
    success: (r) => `Checked ${plural(r.checked, p.id === "modal" ? "account" : "key")}${r.failed ? `, ${r.failed} failed` : ""}`,
    onSuccess: () => void invalidate(KEYS_KEY),
  });
  return (
    <section className="settings-section" aria-labelledby={titleId}>
      <div className="settings-section-head">
        <div>
          <h2 className="h2" id={titleId}>
            {p.label}
          </h2>
          <p className="small muted">
            {p.use}.
            {p.serverOnly
              ? ` Used by the server only; Claude sessions cannot read it.${p.id === "modal" ? " Usage is read from each account every 6 hours and when you press Refresh." : ""}`
              : " A project chooses its key on its Voice tab. Credits are checked every 6 hours and whenever a session reads a key."}
          </p>
        </div>
        <span className="row nowrap">
          {tracksCredit ? (
            <Button variant="ghost" size="sm" pending={refresh.pending} pendingLabel="Checking…" onClick={() => void refresh.run()}>
              Refresh credits
            </Button>
          ) : null}
          {isAdmin && keys.length ? (
            <Button variant="ghost" size="sm" onClick={onAdd}>
              Add {p.label} key
            </Button>
          ) : null}
        </span>
      </div>
      {p.id === "modal" && credits.length ? (
        <p className="small" role="status">
          <strong>{`$${readable.reduce((sum, c) => sum + Math.max(0, c.left ?? 0), 0).toFixed(2)}`}</strong> of Modal credit left across{" "}
          {plural(readable.length, "account")} this month
          {attention ? (
            <>
              {" "}
              · <strong>{plural(attention, "account")}</strong> low, out of credit or unreadable
            </>
          ) : null}
          .
        </p>
      ) : null}
      {keys.length ? (
        <List label={`${p.label} keys`}>
          {keys.map((k) => (
            <KeyRow key={k.id} apiKey={k} provider={p} isAdmin={isAdmin} onEdit={() => onEdit(k)} />
          ))}
        </List>
      ) : (
        <EmptyState
          compact
          title={`No ${p.label} keys yet`}
          action={
            isAdmin ? (
              <Button variant="ghost" size="sm" onClick={onAdd}>
                Add the first key
              </Button>
            ) : (
              <p className="small muted">An admin adds keys.</p>
            )
          }
        >
          <p className="muted prose">{withoutKey(p)}</p>
        </EmptyState>
      )}
    </section>
  );
}
