// A proposed rule change from the weekly watcher (or a person through Claude): why, the evidence
// (source and quote), what approving would change, and Approve / Reject for admins. Nothing the
// gate does changes until it is approved.
import type { PlatformRuleView } from "../../../../../shared/contracts/publishing";
import { when } from "../../../lib/format";
import { useAction } from "../../../lib/hooks";
import { invalidate } from "../../../lib/query";
import { Button, Card, Chip, useConfirm } from "../../../ui";
import { PLATFORM_RULES_KEY, approvePlatformRule, rejectPlatformRule } from "../api";
import { RULE_PLATFORM_LABEL } from "../labels";
import { proposalChanges } from "../rule-list";

export interface ProposalCardProps {
  proposal: PlatformRuleView;
  /** The rule as it is now, if the id is known. */
  current: PlatformRuleView | undefined;
  isAdmin: boolean;
  /** Opens the edit dialog on the proposal, to adjust it before approving. */
  onEdit: (rule: PlatformRuleView) => void;
}

export function ProposalCard({ proposal: p, current, isAdmin, onEdit }: ProposalCardProps) {
  const confirm = useConfirm();
  const refresh = () => void invalidate(PLATFORM_RULES_KEY);
  const approve = useAction(() => approvePlatformRule(p.uid), {
    success: (r) => `${p.id} approved. ${r.rechecked} video${r.rechecked === 1 ? "" : "s"} in review checked again.`,
    onSuccess: refresh,
  });
  const reject = useAction(() => rejectPlatformRule(p.uid), { success: `Proposal for ${p.id} rejected`, onSuccess: refresh });
  const changes = proposalChanges(current, p);
  const title = `${p.id} · ${p.title || current?.title || "New rule"}`;
  return (
    <Card
      variant="outline"
      title={title}
      actions={
        isAdmin ? (
          <>
            <Button variant="ghost" size="sm" onClick={() => onEdit(p)} disabled={approve.pending || reject.pending}>
              Edit
            </Button>
            <Button
              variant="ghost"
              size="sm"
              pending={reject.pending}
              disabled={approve.pending}
              onClick={async () => {
                if (await confirm(`Reject the proposal for ${p.id}`, "The rule keeps working as it is. The proposal is kept as rejected, for the record."))
                  void reject.run();
              }}
            >
              Reject
            </Button>
            <Button size="sm" pending={approve.pending} disabled={reject.pending} onClick={() => void approve.run()}>
              Approve
            </Button>
          </>
        ) : null
      }
    >
      <div className="stack rule-proposal">
        <p className="small muted">
          {RULE_PLATFORM_LABEL[p.platform]} · proposed by {p.createdBy || "someone"}, {when(p.createdAt)}
          {current ? null : " · new rule"}
        </p>
        <p>{p.reason}</p>
        {p.sourceQuote ? <blockquote className="rule-quote">{p.sourceQuote}</blockquote> : null}
        <p className="small">
          <a href={p.sourceUrl} target="_blank" rel="noopener noreferrer">
            Source
          </a>
        </p>
        <ul className="rule-changes">
          {changes.map((c) => (
            <li key={c.field}>
              <span className="rule-change-field">{c.field}</span> {c.from ? <s>{c.from}</s> : null} {c.to}
            </li>
          ))}
        </ul>
        {!p.hasCheck && !p.retire ? (
          <Chip tone="warn">The gate has no check for {p.id} yet: approving records the rule, and a developer adds its check.</Chip>
        ) : null}
      </div>
    </Card>
  );
}
