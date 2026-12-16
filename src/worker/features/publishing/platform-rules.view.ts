// A row of the rules registry as the Rules page and Claude see it (PlatformRuleView in shared/contracts/publishing.ts).
import type { PlatformRuleView } from "../../../../shared/contracts/publishing";
import { DEFAULT_RULE_BY_ID, isRuleStale } from "../../../../shared/domain/platform-rules";
import { parseJson } from "../../platform/db";
import type { RuleRow } from "./platform-rules.repo";

export const platformRuleView = (r: RuleRow, at: Date = new Date()): PlatformRuleView => ({
  uid: r.uid,
  id: r.id,
  platform: r.platform as PlatformRuleView["platform"],
  kind: r.kind as PlatformRuleView["kind"],
  level: r.level as PlatformRuleView["level"],
  title: r.title,
  params: parseJson(r.params_json, {}),
  message: r.message,
  sourceUrl: r.source_url,
  sourceQuote: r.source_quote,
  reason: r.reason,
  retire: r.retire === 1,
  status: r.status as PlatformRuleView["status"],
  verifiedAt: r.verified_at,
  stale: isRuleStale(r.verified_at, at),
  hasCheck: DEFAULT_RULE_BY_ID.has(r.id),
  createdBy: r.created_by,
  createdAt: r.created_at,
  updatedBy: r.updated_by,
  updatedAt: r.updated_at,
});
