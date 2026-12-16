// The password log (admins): who revealed, saved, changed or removed which account's password, and
// when, newest first.
import { exactTime, when } from "../../../lib/format";
import { useQuery } from "../../../lib/query";
import { Card, EmptyState, QueryState, SkeletonRows, StatusChip } from "../../../ui";
import { auditKey, listPasswordAudit } from "../api";
import { AUDIT_WORDS, PLATFORM_WORDS } from "../labels";

export function AuditLog({ projectId }: { projectId?: string }) {
  const key = auditKey(projectId);
  const log = useQuery(key, () => listPasswordAudit(key));
  return (
    <Card variant="outline" title="Password log">
      <QueryState query={log} skeleton={<SkeletonRows rows={3} />}>
        {(data) =>
          data.entries.length ? (
            <ul className="channel-account-audit">
              {data.entries.map((e) => (
                <li key={e.id} className="channel-account-audit-row">
                  <StatusChip tone={AUDIT_WORDS[e.action].tone}>{AUDIT_WORDS[e.action].label}</StatusChip>
                  <span>
                    <strong>{e.user.name}</strong> · {PLATFORM_WORDS[e.account.platform]} · {e.account.label}
                  </span>
                  <time className="small muted" dateTime={e.at} title={exactTime(e.at)}>
                    {when(e.at)}
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState compact title="Nothing logged yet">
              Every time someone reveals, saves, changes or removes a password, it shows here.
            </EmptyState>
          )
        }
      </QueryState>
    </Card>
  );
}
