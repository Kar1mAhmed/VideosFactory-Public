// Publishing > Rules: the rules registry (docs/platforms/FRAMEWORK.md, part 1). Everyone reads the
// rules the video gate applies, each with its official source and when it was last confirmed;
// a rule not confirmed for 45 days shows as stale. Admins edit a rule, switch it on or off, and
// approve or reject the changes the weekly rule watcher proposes.
import { useMemo, useState } from "react";
import type { PlatformRuleView } from "../../../../../shared/contracts/publishing";
import { RULE_PLATFORMS, type RulePlatform } from "../../../../../shared/domain/platform-rules";
import { calendarDate } from "../../../lib/format";
import { useUrlState } from "../../../lib/hooks";
import { useQuery } from "../../../lib/query";
import { Chip, PageHead, QueryState, SkeletonRows, StatusChip, Table, Tabs, TextButton, type Column } from "../../../ui";
import { useAuth } from "../../auth";
import { PLATFORM_RULES_KEY, listPlatformRules } from "../api";
import { ProposalCard } from "../components/ProposalCard";
import { RuleDialog } from "../components/RuleDialog";
import { RULE_LEVEL_LABEL, RULE_LEVEL_TONE, RULE_PLATFORM_LABEL, RULE_STATUS_LABEL } from "../labels";
import { openProposals, paramsLine, rulesInForce } from "../rule-list";

type PlatformFilter = RulePlatform | "any";
const FILTERS: PlatformFilter[] = ["any", ...RULE_PLATFORMS.filter((p) => p !== "all")];

export function RulesPage() {
  const { user } = useAuth();
  const isAdmin = user.role === "admin";
  const [platformParam, setPlatform] = useUrlState("platform", "any");
  const platform = (FILTERS as string[]).includes(platformParam) ? (platformParam as PlatformFilter) : "any";
  const [ruleParam] = useUrlState("rule", "");
  const query = useQuery(PLATFORM_RULES_KEY, listPlatformRules);
  const [editing, setEditing] = useState<PlatformRuleView | null>(null);

  const columns = useMemo<Column<PlatformRuleView>[]>(
    () => [
      {
        id: "rule",
        header: "Rule",
        main: true,
        sortValue: (r) => r.id,
        cell: (r) => (
          <div className={r.id === ruleParam ? "rule-cell rule-focus" : "rule-cell"}>
            {isAdmin ? <TextButton onClick={() => setEditing(r)}>{r.title || r.id}</TextButton> : <strong>{r.title || r.id}</strong>}{" "}
            <span className="small muted">{r.id}</span>
            <p className="small muted rule-message">{r.message}</p>
          </div>
        ),
      },
      { id: "platform", header: "Platform", sortValue: (r) => r.platform, cell: (r) => RULE_PLATFORM_LABEL[r.platform] },
      {
        id: "level",
        header: "Level",
        sortValue: (r) => r.level,
        cell: (r) =>
          r.status === "active" ? (
            <StatusChip tone={RULE_LEVEL_TONE[r.level]}>{RULE_LEVEL_LABEL[r.level]}</StatusChip>
          ) : (
            <StatusChip tone="neutral">{RULE_STATUS_LABEL[r.status]}</StatusChip>
          ),
      },
      { id: "numbers", header: "Numbers", cell: (r) => <span className="small">{paramsLine(r.params)}</span> },
      {
        id: "verified",
        header: "Verified",
        sortValue: (r) => r.verifiedAt,
        cell: (r) => (
          <span className="rule-verified">
            {r.verifiedAt ? calendarDate(r.verifiedAt) : "never"}
            {r.stale ? (
              <Chip tone="warn" size="xs" title="Not confirmed at the source for over 45 days">
                Stale
              </Chip>
            ) : null}
          </span>
        ),
      },
      {
        id: "source",
        header: "Source",
        cell: (r) =>
          r.sourceUrl ? (
            <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer" title={r.sourceQuote || undefined}>
              Source
            </a>
          ) : (
            "–"
          ),
      },
    ],
    [isAdmin, ruleParam],
  );

  return (
    <div className="page">
      <PageHead
        title="Platform rules"
        back={{ to: "/publishing", label: "Publishing" }}
        lead="What the video gate checks on each platform, and where each rule comes from. The weekly rule watcher proposes changes; a person approves them before the gate uses them."
      />
      <Tabs
        label="Platform"
        value={platform}
        onChange={(p) => setPlatform(p)}
        items={FILTERS.map((p) => ({ id: p, label: p === "any" ? "All" : RULE_PLATFORM_LABEL[p] }))}
      />
      <QueryState query={query} skeleton={<SkeletonRows rows={8} />}>
        {(rows) => {
          const shown = rows.filter((r) => platform === "any" || r.platform === platform || r.platform === "all");
          const inForce = rulesInForce(shown);
          const byId = new Map(rulesInForce(rows).map((r) => [r.id, r]));
          const proposals = openProposals(shown);
          return (
            <div className="stack">
              {proposals.length ? (
                <section className="stack" aria-label="Proposed changes">
                  <h2 className="h3">Waiting for approval ({proposals.length})</h2>
                  {proposals.map((p) => (
                    <ProposalCard key={p.uid} proposal={p} current={byId.get(p.id)} isAdmin={isAdmin} onEdit={setEditing} />
                  ))}
                </section>
              ) : null}
              <Table
                caption="Platform rules"
                rows={inForce}
                columns={columns}
                rowKey={(r) => r.uid}
                defaultSort={{ id: "rule", dir: "asc" }}
                empty={<p className="muted">No rules for this platform.</p>}
              />
            </div>
          );
        }}
      </QueryState>
      {editing ? <RuleDialog rule={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}
