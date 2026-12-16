// Pure rules of the rules registry: reading a person's edit and the watcher's proposal into the
// fields a row stores. No env, no I/O; each answers the first problem as a sentence, or the fields.
import {
  RULE_KINDS,
  RULE_LEVELS,
  RULE_PLATFORMS,
  type RuleKind,
  type RuleLevel,
  type RuleParams,
  type RulePlatform,
  paramsProblem,
} from "../../../../shared/domain/platform-rules";

/** The fields of a rule a person or the watcher can change. */
export interface RuleFields {
  platform: RulePlatform;
  kind: RuleKind;
  level: RuleLevel;
  title: string;
  params: RuleParams;
  message: string;
  sourceUrl: string;
  sourceQuote: string;
}

export type Read<T> = { ok: T } | { problem: string };

const RULE_ID = /^[A-Z]{2,4}-[A-Z0-9]{1,8}$/;
const MAX_MESSAGE = 600;
const MAX_QUOTE = 400;
const MAX_REASON = 1000;

const isOneOf = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === "string" && (list as readonly string[]).includes(v);

/** An official page: an https URL. */
export function sourceUrlProblem(v: unknown): string | null {
  if (typeof v !== "string" || !v.trim()) return "Give the source_url: the official page the rule comes from.";
  try {
    const u = new URL(v.trim());
    return u.protocol === "https:" ? null : "source_url must be an https address.";
  } catch {
    return "source_url is not a web address.";
  }
}

export const ruleIdProblem = (id: unknown): string | null =>
  typeof id === "string" && RULE_ID.test(id) ? null : "A rule id looks like YT-M2: a platform prefix (YT, TT, IG, FB, ALL), a dash, then the rules-matrix id.";

/** What PATCH /api/platform-rules/:uid may change, read from the body. Only the fields sent are kept. */
export interface RuleEdit extends Partial<Omit<RuleFields, "platform" | "kind">> {
  status?: "active" | "retired";
  verified?: boolean;
}

export function readRuleEdit(id: string, body: Record<string, unknown>): Read<RuleEdit> {
  const out: RuleEdit = {};
  if (body.level !== undefined) {
    if (!isOneOf(RULE_LEVELS, body.level)) return { problem: `level must be one of ${RULE_LEVELS.join(", ")}.` };
    out.level = body.level;
  }
  if (body.title !== undefined) {
    if (typeof body.title !== "string") return { problem: "title must be text." };
    out.title = body.title.trim().slice(0, 80);
  }
  if (body.params !== undefined) {
    const p = paramsProblem(id, body.params);
    if (p) return { problem: p };
    out.params = body.params as RuleParams;
  }
  if (body.message !== undefined) {
    if (typeof body.message !== "string" || !body.message.trim()) return { problem: "message must be the sentence the reviewer reads." };
    out.message = body.message.trim().slice(0, MAX_MESSAGE);
  }
  if (body.sourceUrl !== undefined) {
    const p = sourceUrlProblem(body.sourceUrl);
    if (p) return { problem: p };
    out.sourceUrl = (body.sourceUrl as string).trim();
  }
  if (body.sourceQuote !== undefined) {
    if (typeof body.sourceQuote !== "string") return { problem: "sourceQuote must be text." };
    out.sourceQuote = body.sourceQuote.trim().slice(0, MAX_QUOTE);
  }
  if (body.status !== undefined) {
    if (body.status !== "active" && body.status !== "retired") return { problem: "status must be active (rule on) or retired (rule off)." };
    out.status = body.status;
  }
  if (body.verified !== undefined) {
    if (typeof body.verified !== "boolean") return { problem: "verified must be true or false." };
    out.verified = body.verified;
  }
  if (!Object.keys(out).length) return { problem: "Nothing to change: send level, title, params, message, sourceUrl, sourceQuote, status or verified." };
  return { ok: out };
}

/** A proposal from the watcher (or a person through Claude): the rule as it should be, and why. */
export interface RuleProposal extends RuleFields {
  id: string;
  reason: string;
  retire: boolean;
}

/**
 * Reads a proposal. `base` is the rule as it stands (its newest non-proposed row), or null for a new
 * rule: then platform, kind, level and message are required. Source, quote and reason always are,
 * so the person approving sees the evidence.
 */
export function readProposal(input: Record<string, unknown>, base: RuleFields | null): Read<RuleProposal> {
  const id = typeof input.rule_id === "string" ? input.rule_id.trim().toUpperCase() : "";
  const idProblem = ruleIdProblem(id);
  if (idProblem) return { problem: idProblem };
  const urlProblem = sourceUrlProblem(input.source_url);
  if (urlProblem) return { problem: urlProblem };
  const quote = typeof input.source_quote === "string" ? input.source_quote.trim() : "";
  if (!quote) return { problem: "Give the source_quote: the exact sentence on the source page (short) that the change rests on." };
  const reason = typeof input.reason === "string" ? input.reason.trim() : "";
  if (!reason) return { problem: "Give the reason: what changed on the platform and what it means for our videos." };
  const retire = input.retire === true;
  if (retire && !base) return { problem: `${id} is not in the registry, so there is nothing to retire.` };

  const platform = input.platform ?? base?.platform;
  if (!isOneOf(RULE_PLATFORMS, platform)) return { problem: `platform must be one of ${RULE_PLATFORMS.join(", ")}.` };
  const kind = input.kind ?? base?.kind;
  if (!isOneOf(RULE_KINDS, kind)) return { problem: `kind must be one of ${RULE_KINDS.join(", ")}.` };
  const level = input.level ?? base?.level;
  if (!isOneOf(RULE_LEVELS, level)) return { problem: `level must be one of ${RULE_LEVELS.join(", ")}.` };
  const message = typeof input.message === "string" && input.message.trim() ? input.message.trim().slice(0, MAX_MESSAGE) : (base?.message ?? "");
  if (!message) return { problem: "Give the message: the sentence the reviewer will read when the rule applies." };
  const params = input.params ?? base?.params ?? {};
  const pProblem = paramsProblem(id, params);
  if (pProblem) return { problem: pProblem };
  const title = typeof input.title === "string" && input.title.trim() ? input.title.trim().slice(0, 80) : (base?.title ?? "");

  return {
    ok: {
      id,
      platform,
      kind,
      level,
      title,
      params: params as RuleParams,
      message,
      sourceUrl: (input.source_url as string).trim(),
      sourceQuote: quote.slice(0, MAX_QUOTE),
      reason: reason.slice(0, MAX_REASON),
      retire,
    },
  };
}
