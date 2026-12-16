// Channel health: one row per connected channel with what it earns, what could hurt it, and green,
// amber or red with the reason (docs/platforms/FRAMEWORK.md, part 5). A row opens the channel, where
// an admin sets its monetization and pace limit and records strikes and policy warnings.
import { useState } from "react";
import type { ChannelHealthView } from "../../../../../shared/contracts/publishing";
import { useUrlState } from "../../../lib/hooks";
import { setQueryData, useQuery } from "../../../lib/query";
import { EmptyState, Field, LinkButton, PageHead, Pressable, QueryState, Select, SkeletonRows, StatusChip, Table, type Column } from "../../../ui";
import { PROJECTS_KEY, listProjects } from "../../projects";
import { channelHealthKey, listChannelHealth } from "../api";
import { ChannelHealthModal } from "../components/ChannelHealthModal";
import { HEALTH_LABEL, HEALTH_TONE, PAYOUT_LABEL, PLATFORM_LABELS, monetizationLabel } from "../labels";

const STATUS_ORDER = { red: 0, amber: 1, green: 2 } as const;
const pct = (n: number | null) => (n == null ? "–" : `${Math.round(n * 100)}%`);

function moneyCell(c: ChannelHealthView): string {
  if (c.monetization.payout === "reach_only") return PAYOUT_LABEL.reach_only;
  return `${monetizationLabel(c.platform, c.monetization.state)} · ${PAYOUT_LABEL[c.monetization.payout]}`;
}

export function ChannelHealthPage() {
  const [project, setProject] = useUrlState("project");
  const [openId, setOpenId] = useState<string | null>(null);
  const projects = useQuery(PROJECTS_KEY, listProjects, { staleTime: 60_000 });
  const key = channelHealthKey(project || undefined);
  const health = useQuery(key, () => listChannelHealth(project || undefined), { keepPreviousData: true });
  const open = health.data?.find((c) => c.accountId === openId) ?? null;

  const columns: Column<ChannelHealthView>[] = [
    {
      id: "channel",
      header: "Channel",
      main: true,
      sortValue: (c) => c.displayName.toLowerCase(),
      cell: (c) => (
        <Pressable className="health-channel" onClick={() => setOpenId(c.accountId)}>
          <strong>{c.displayName || "Unnamed channel"}</strong>
          <span className="small muted">
            {PLATFORM_LABELS[c.platform]} · {c.projectName}
          </span>
        </Pressable>
      ),
    },
    {
      id: "status",
      header: "Status",
      sortValue: (c) => STATUS_ORDER[c.status],
      cell: (c) => (
        <span className="health-status">
          <StatusChip tone={HEALTH_TONE[c.status]}>{HEALTH_LABEL[c.status]}</StatusChip>
          <span className="small muted">{c.reasons[0]}</span>
        </span>
      ),
    },
    { id: "money", header: "Monetization", sortValue: (c) => moneyCell(c), cell: moneyCell },
    {
      id: "incidents",
      header: "Strikes · warnings",
      numeric: true,
      sortValue: (c) => c.incidents.filter((i) => i.active).length,
      cell: (c) => {
        const active = c.incidents.filter((i) => i.active);
        return `${active.filter((i) => i.kind === "strike").length} · ${active.filter((i) => i.kind === "warning").length}`;
      },
    },
    {
      id: "pace",
      header: "24 h · 7 days",
      numeric: true,
      hint: "Uploads posted in the last 24 hours and 7 days, against the channel's limit",
      sortValue: (c) => c.pace.uploads7d / c.pace.weeklyLimit,
      cell: (c) => `${c.pace.uploads24h}/${c.pace.dailyLimit} · ${c.pace.uploads7d}/${c.pace.weeklyLimit}`,
    },
    {
      id: "overlap",
      header: "Script overlap",
      numeric: true,
      hint: "Average overlap of each of the last 10 posted scripts with its closest match among them",
      sortValue: (c) => c.originality.averageOverlap,
      cell: (c) => pct(c.originality.averageOverlap),
    },
    {
      id: "warn",
      header: "Posted with WARN",
      numeric: true,
      hint: "Of the last 30 posted videos, the share whose platform check was WARN",
      sortValue: (c) => (c.warnShare.published ? c.warnShare.warned / c.warnShare.published : null),
      cell: (c) => (c.warnShare.published ? `${c.warnShare.warned} of ${c.warnShare.published}` : "–"),
    },
  ];

  return (
    <div className="page">
      <PageHead
        title="Channel health"
        back={{ to: "/publishing", label: "Back to Publishing" }}
        lead="Is any channel drifting into a strike, a demonetization or a reach penalty? Red means stop publishing to it until the reason is fixed. Computed from what was posted; strikes and monetization are entered by hand."
      />
      <div className="health-filters">
        <Field label="Project">
          <Select
            value={project}
            onChange={(e) => setProject(e.target.value)}
            options={[{ value: "", label: "All projects" }, ...(projects.data ?? []).map((p) => ({ value: p.id, label: p.name }))]}
          />
        </Field>
      </div>
      <QueryState query={health} skeleton={<SkeletonRows rows={4} />}>
        {(channels) =>
          channels.length ? (
            <Table
              caption="Channel health"
              rows={channels}
              columns={columns}
              rowKey={(c) => c.accountId}
              defaultSort={{ id: "status", dir: "asc" }}
              onRowClick={(c) => setOpenId(c.accountId)}
            />
          ) : (
            <EmptyState title="No connected channels" action={<LinkButton to="/publishing?view=channels">Connect a channel</LinkButton>}>
              Channel health starts once a project has a connected channel.
            </EmptyState>
          )
        }
      </QueryState>
      {open ? (
        <ChannelHealthModal
          channel={open}
          onChange={(next) => setQueryData<ChannelHealthView[]>(key, (old) => (old ?? []).map((c) => (c.accountId === next.accountId ? next : c)))}
          onClose={() => setOpenId(null)}
        />
      ) : null}
    </div>
  );
}
