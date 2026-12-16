// What the Rules page shows from the registry's rows: the rules in force (one row per rule id: its
// active row, or its newest retired row when the rule is switched off), the proposals, and what a
// proposal would change compared with the rule as it is.
import type { PlatformRuleEditInput, PlatformRuleView } from "../../../../shared/contracts/publishing";
import type { RuleLevel } from "../../../../shared/domain/platform-rules";

/** One row per rule id: the active one, else the newest retired one (the rule is off). Proposals and rejected rows are left out. */
export function rulesInForce(rows: PlatformRuleView[]): PlatformRuleView[] {
  const byId = new Map<string, PlatformRuleView>();
  for (const r of rows) {
    if (r.status !== "active" && r.status !== "retired") continue;
    const had = byId.get(r.id);
    if (!had || (had.status !== "active" && (r.status === "active" || r.updatedAt > had.updatedAt))) byId.set(r.id, r);
  }
  return [...byId.values()];
}

/** The proposals waiting for a person, oldest first. */
export const openProposals = (rows: PlatformRuleView[]) => rows.filter((r) => r.status === "proposed").sort((a, b) => a.createdAt.localeCompare(b.createdAt));

export interface RuleChange {
  field: string;
  from: string;
  to: string;
}

const paramText = (v: number | undefined) => (v === undefined ? "none" : String(v));

/** What approving `proposal` would change in `current` (the rule in force), field by field. A new rule lists its fields from nothing. */
export function proposalChanges(current: PlatformRuleView | undefined, proposal: PlatformRuleView): RuleChange[] {
  if (proposal.retire) return [{ field: "status", from: current?.status === "retired" ? "off" : "on", to: "off" }];
  const out: RuleChange[] = [];
  const was = current && current.status === "active" ? current : undefined;
  if (!was || was.level !== proposal.level) out.push({ field: "level", from: was?.level ?? "", to: proposal.level });
  const names = new Set([...Object.keys(was?.params ?? {}), ...Object.keys(proposal.params)]);
  for (const name of names) {
    const a = was?.params[name];
    const b = proposal.params[name];
    if (a !== b) out.push({ field: name, from: was ? paramText(a) : "", to: paramText(b) });
  }
  if (!was || was.message !== proposal.message) out.push({ field: "message", from: was?.message ?? "", to: proposal.message });
  if (!was || was.sourceUrl !== proposal.sourceUrl) out.push({ field: "source", from: was?.sourceUrl ?? "", to: proposal.sourceUrl });
  if (current?.status === "retired") out.unshift({ field: "status", from: "off", to: "on" });
  return out;
}

/** "maxSeconds 180 · minSeconds 3", or an empty string for a rule without numbers. */
export const paramsLine = (params: Record<string, number>) =>
  Object.entries(params)
    .map(([k, v]) => `${k} ${v}`)
    .join(" · ");

// ---- the edit dialog's draft ----

/** The fields of the draft that differ from the rule as loaded: what the dialog sends. */
export function ruleEdit(rule: PlatformRuleView, draft: Draft): PlatformRuleEditInput {
  const out: PlatformRuleEditInput = {};
  if (draft.level !== rule.level) out.level = draft.level;
  if (draft.title.trim() !== rule.title) out.title = draft.title.trim();
  const params = Object.fromEntries(Object.entries(draft.params).map(([k, v]) => [k, Number(v)]));
  if (Object.entries(params).some(([k, v]) => v !== rule.params[k])) out.params = params;
  if (draft.message.trim() !== rule.message) out.message = draft.message.trim();
  if (draft.sourceUrl.trim() !== rule.sourceUrl) out.sourceUrl = draft.sourceUrl.trim();
  if (draft.sourceQuote.trim() !== rule.sourceQuote) out.sourceQuote = draft.sourceQuote.trim();
  if (draft.on !== (rule.status === "active")) out.status = draft.on ? "active" : "retired";
  if (draft.verified) out.verified = true;
  return out;
}

export interface Draft {
  level: RuleLevel;
  title: string;
  params: Record<string, string>;
  message: string;
  sourceUrl: string;
  sourceQuote: string;
  on: boolean;
  verified: boolean;
}

export const draftOf = (r: PlatformRuleView): Draft => ({
  level: r.level,
  title: r.title,
  params: Object.fromEntries(Object.entries(r.params).map(([k, v]) => [k, String(v)])),
  message: r.message,
  sourceUrl: r.sourceUrl,
  sourceQuote: r.sourceQuote,
  on: r.status === "active",
  verified: false,
});
