// One channel's health: every reason, the numbers behind them, and the strikes and warnings on
// record. Admins set the monetization status and the pace limit, record a strike or a policy
// warning from the platform's notice, and resolve one that expired or was removed.
import { useState } from "react";
import type { ChannelHealthView } from "../../../../../shared/contracts/publishing";
import { INCIDENT_KINDS, MONETIZATION_STATES, type IncidentKind, type MonetizationState } from "../../../../../shared/domain/channel-health";
import { useAction } from "../../../lib/hooks";
import { Button, Field, Input, Modal, Select, StatusChip, Textarea } from "../../../ui";
import { useAuth } from "../../auth";
import { addChannelIncident, resolveChannelIncident, updateChannelHealth } from "../api";
import { HEALTH_LABEL, HEALTH_TONE, INCIDENT_LABEL, PAYOUT_LABEL, PLATFORM_LABELS, monetizationLabel } from "../labels";

export interface ChannelHealthModalProps {
  channel: ChannelHealthView;
  /** The channel as the server answered after a change. */
  onChange: (next: ChannelHealthView) => void;
  onClose: () => void;
}

const today = () => new Date().toISOString().slice(0, 10);

export function ChannelHealthModal({ channel: c, onChange, onClose }: ChannelHealthModalProps) {
  const { user } = useAuth();
  const admin = user.role === "admin";
  const paid = c.monetization.payout !== "reach_only";

  const [state, setState] = useState<MonetizationState>(c.monetization.state);
  const [note, setNote] = useState(c.monetization.note);
  const [limit, setLimit] = useState(c.pace.ownLimit ? String(c.pace.dailyLimit) : "");
  const [kind, setKind] = useState<IncidentKind>("strike");
  const [day, setDay] = useState(today());
  const [incidentNote, setIncidentNote] = useState("");

  const saveMoney = useAction(() => updateChannelHealth(c.accountId, { monetization: state, monetizationNote: note }), {
    success: "Monetization saved.",
    onSuccess: onChange,
  });
  const saveLimit = useAction(() => updateChannelHealth(c.accountId, { dailyLimit: limit.trim() ? Number(limit) : null }), {
    success: "Pace limit saved.",
    onSuccess: onChange,
  });
  const record = useAction(() => addChannelIncident(c.accountId, { kind, happenedOn: day, note: incidentNote }), {
    success: (r) => `${INCIDENT_LABEL[kind]} recorded. The channel is ${HEALTH_LABEL[r.status].toLowerCase()}.`,
    onSuccess: (r) => {
      setIncidentNote("");
      onChange(r);
    },
  });
  const resolve = useAction((id: string) => resolveChannelIncident(id), { success: "Resolved.", onSuccess: onChange });

  return (
    <Modal title={`${PLATFORM_LABELS[c.platform]} · ${c.displayName || "Unnamed channel"}`} size="lg" onClose={onClose}>
      <div className="stack health-modal">
        <section className="stack" aria-label="Status">
          <StatusChip tone={HEALTH_TONE[c.status]} variant="chip">
            {HEALTH_LABEL[c.status]}
          </StatusChip>
          <ul className="health-reasons">
            {c.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          <p className="small muted">
            {c.pace.uploads24h} uploads in 24 h (limit {c.pace.dailyLimit}
            {c.pace.ownLimit ? ", this channel's own" : ""}), {c.pace.uploads7d} in 7 days (limit {c.pace.weeklyLimit}).{" "}
            {c.originality.averageOverlap == null
              ? "Too few posted videos to judge script overlap."
              : `Script overlap ${Math.round(c.originality.averageOverlap * 100)}% over the last ${c.originality.videos} posted videos.`}{" "}
            {c.warnShare.published ? `${c.warnShare.warned} of the last ${c.warnShare.published} posted videos went out with WARN verdicts.` : ""}
          </p>
        </section>

        <section className="stack" aria-labelledby="health-money">
          <h3 className="h3" id="health-money">
            Monetization · {PAYOUT_LABEL[c.monetization.payout]}
          </h3>
          {paid ? (
            <>
              <p className="small muted">
                {c.platform === "youtube"
                  ? "The YouTube API does not say whether a channel is in YPP: set it from YouTube Studio, Earn."
                  : "Facebook Content Monetization is by invitation: set it from the Professional dashboard, Monetization."}
                {c.monetization.setAt ? ` Last set by ${c.monetization.setBy} on ${c.monetization.setAt.slice(0, 10)}.` : ""}
              </p>
              {admin ? (
                <div className="health-form">
                  <Field label="Status">
                    <Select
                      value={state}
                      onChange={(e) => setState(e.target.value as MonetizationState)}
                      options={MONETIZATION_STATES.map((s) => ({ value: s, label: monetizationLabel(c.platform, s) }))}
                    />
                  </Field>
                  <Field label="Note">
                    <Input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="e.g. applied 3 Dec, 1.2k subs" />
                  </Field>
                  <Button size="sm" pending={saveMoney.pending} onClick={() => void saveMoney.run()}>
                    Save
                  </Button>
                </div>
              ) : (
                <p>
                  {monetizationLabel(c.platform, c.monetization.state)}
                  {c.monetization.note ? ` · ${c.monetization.note}` : ""}
                </p>
              )}
            </>
          ) : (
            <p className="small muted">{PLATFORM_LABELS[c.platform]} does not pay Egypt-based channels: this channel is for reach and audience only.</p>
          )}
        </section>

        {admin ? (
          <section className="stack" aria-labelledby="health-pace">
            <h3 className="h3" id="health-pace">
              Pace limit
            </h3>
            <div className="health-form">
              <Field label="Uploads a day" help="Empty uses the platform's default. The week's limit is 7 times it.">
                <Input type="number" min={1} max={50} value={limit} onChange={(e) => setLimit(e.target.value)} />
              </Field>
              <Button size="sm" pending={saveLimit.pending} onClick={() => void saveLimit.run()}>
                Save
              </Button>
            </div>
          </section>
        ) : null}

        <section className="stack" aria-labelledby="health-incidents">
          <h3 className="h3" id="health-incidents">
            Strikes and policy warnings
          </h3>
          <p className="small muted">No platform API reports these: copy them from the platform&apos;s notice. Each counts for 90 days from its date.</p>
          {c.incidents.length ? (
            <ul className="health-incidents">
              {c.incidents.map((i) => (
                <li key={i.id}>
                  <StatusChip tone={i.active ? (i.kind === "strike" ? "danger" : "warn") : "neutral"}>
                    {INCIDENT_LABEL[i.kind]} · {i.happenedOn}
                  </StatusChip>
                  <span className="small">
                    {i.note || "No note"}
                    {i.resolvedAt ? ` · resolved by ${i.resolvedBy ?? "someone"}` : i.active ? "" : " · expired"}
                  </span>
                  {admin && !i.resolvedAt ? (
                    <Button size="sm" variant="ghost" pending={resolve.pending} onClick={() => void resolve.run(i.id)}>
                      Resolve
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="small">None on record.</p>
          )}
          {admin ? (
            <div className="health-form">
              <Field label="Kind">
                <Select
                  value={kind}
                  onChange={(e) => setKind(e.target.value as IncidentKind)}
                  options={INCIDENT_KINDS.map((k) => ({ value: k, label: INCIDENT_LABEL[k] }))}
                />
              </Field>
              <Field label="Date on the notice">
                <Input type="date" value={day} max={today()} onChange={(e) => setDay(e.target.value)} />
              </Field>
              <Field label="What the notice says">
                <Textarea rows={2} maxLength={1000} value={incidentNote} onChange={(e) => setIncidentNote(e.target.value)} />
              </Field>
              <Button size="sm" variant="soft" pending={record.pending} onClick={() => void record.run()}>
                Record
              </Button>
            </div>
          ) : null}
        </section>
      </div>
    </Modal>
  );
}
