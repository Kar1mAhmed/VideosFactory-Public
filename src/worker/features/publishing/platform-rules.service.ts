// The rules registry (docs/platforms/FRAMEWORK.md, part 1): list the rules, let a person edit them
// (admins, on the Rules page), let the weekly watcher propose changes, and approve or reject a
// proposal. The watcher never activates a rule; only approve does. Whenever the active rules
// change, the checks of every video in review run again so the review cards show the new rules.
import { parseJson } from "../../platform/db";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { newId } from "../../platform/ids";
import { now } from "../../platform/time";
import { logActivity } from "../activity";
import { recheckVideosInReview } from "./checks.service";
import {
  type RuleRow,
  approveProposal,
  findActiveRule,
  findLatestRule,
  findRuleRow,
  insertRule,
  listRuleRows,
  markRulesVerified,
  setRuleStatus,
  updateRule,
} from "./platform-rules.repo";
import { type RuleFields, readProposal, readRuleEdit } from "./platform-rules.rules";

export type { RuleRow } from "./platform-rules.repo";

/** Every row of the registry: active, proposed, retired and rejected. */
export const listRules = (env: Env): Promise<RuleRow[]> => listRuleRows(env.DB);

async function getRule(env: Env, uid: string): Promise<RuleRow> {
  const row = await findRuleRow(env.DB, uid);
  if (!row) throw fail(404, "That rule row does not exist.");
  return row;
}

const fieldsOf = (r: RuleRow): RuleFields => ({
  platform: r.platform as RuleFields["platform"],
  kind: r.kind as RuleFields["kind"],
  level: r.level as RuleFields["level"],
  title: r.title,
  params: parseJson(r.params_json, {}),
  message: r.message,
  sourceUrl: r.source_url,
  sourceQuote: r.source_quote,
});

const log = (env: Env, actor: Actor, action: string, rule: RuleRow, summary: string) =>
  logActivity(env, actor, { action, entityType: "platform_rule", entityId: rule.uid, summary });

/**
 * A person edits a row in place (admins; the route checks the role). An active or retired row may
 * be switched on or off with `status`; a proposal keeps its status (approve or reject it). Answers
 * the row and how many videos in review were checked again (only when an active rule changed).
 */
export async function editRule(env: Env, uid: string, body: Record<string, unknown>, actor: Actor): Promise<{ rule: RuleRow; rechecked: number }> {
  const row = await getRule(env, uid);
  const read = readRuleEdit(row.id, body);
  if ("problem" in read) throw fail(400, read.problem);
  const edit = read.ok;
  if (row.status === "rejected") throw fail(409, "A rejected proposal is kept for the record and cannot be edited.");
  if (edit.status && row.status === "proposed") throw fail(409, "A proposal is switched on by approving it, not by setting its status.");
  if (edit.status === "active" && row.status !== "active") {
    const other = await findActiveRule(env.DB, row.id);
    if (other) throw fail(409, `${row.id} already has an active row. Edit that one instead.`);
  }
  const at = now();
  const next = {
    uid,
    level: edit.level ?? row.level,
    title: edit.title ?? row.title,
    params_json: edit.params ? JSON.stringify(edit.params) : row.params_json,
    message: edit.message ?? row.message,
    source_url: edit.sourceUrl ?? row.source_url,
    source_quote: edit.sourceQuote ?? row.source_quote,
    verified_at: edit.verified ? at : row.verified_at,
    status: edit.status ?? row.status,
    updated_by: actor.name,
    updated_at: at,
  };
  await updateRule(env.DB, next);
  const changed = Object.keys(edit).filter((k) => k !== "verified");
  const what =
    edit.status && edit.status !== row.status
      ? edit.status === "active"
        ? "switched on"
        : "switched off"
      : changed.length
        ? `changed ${changed.join(", ")}`
        : "confirmed";
  await log(env, actor, "saved", row, `${row.id} ${what}`);
  // The gate reads active and retired rows: re-check only when one of those changed in a way it sees.
  const gateSees = row.status !== "proposed" && changed.some((k) => ["level", "params", "message", "sourceUrl", "status"].includes(k));
  const rechecked = gateSees ? await recheckVideosInReview(env) : 0;
  return { rule: await getRule(env, uid), rechecked };
}

/**
 * The watcher (or a person through Claude) proposes a change: a new rule, new numbers or words for
 * an existing one, or `retire` to switch it off. It is stored as `proposed` with its source, quote
 * and reason, and changes nothing the gate does until a person approves it.
 */
export async function proposeRuleChange(env: Env, input: Record<string, unknown>, actor: Actor): Promise<RuleRow> {
  const id = typeof input.rule_id === "string" ? input.rule_id.trim().toUpperCase() : "";
  const base = id ? await findLatestRule(env.DB, id) : null;
  const read = readProposal(input, base ? fieldsOf(base) : null);
  if ("problem" in read) throw fail(400, read.problem);
  const p = read.ok;
  const at = now();
  const row: RuleRow = {
    uid: newId("rule"),
    id: p.id,
    platform: p.platform,
    kind: p.kind,
    level: p.level,
    title: p.title,
    params_json: JSON.stringify(p.params),
    message: p.message,
    source_url: p.sourceUrl,
    source_quote: p.sourceQuote,
    reason: p.reason,
    retire: p.retire ? 1 : 0,
    verified_at: at,
    status: "proposed",
    created_by: actor.name,
    created_at: at,
    updated_by: actor.name,
    updated_at: at,
  };
  await insertRule(env.DB, row);
  await log(env, actor, "proposed", row, `Proposed ${p.retire ? "retiring" : base ? "a change to" : "a new rule"} ${p.id}: ${p.reason.slice(0, 160)}`);
  return row;
}

/** A person approves a proposal: it replaces the rule's active row (or retires the rule), and every video in review is checked again. */
export async function approveRule(env: Env, uid: string, actor: Actor): Promise<{ rule: RuleRow; rechecked: number }> {
  const row = await getRule(env, uid);
  if (row.status !== "proposed") throw fail(409, `Only a proposal can be approved; this row is ${row.status}.`);
  await approveProposal(env.DB, { uid, id: row.id, retire: row.retire === 1 }, actor.name, now());
  await log(env, actor, "approved", row, `Approved ${row.retire ? "retiring" : "the change to"} ${row.id}`);
  const rechecked = await recheckVideosInReview(env);
  return { rule: await getRule(env, uid), rechecked };
}

/** A person turns a proposal down. It stays in the table as `rejected`, for the record. */
export async function rejectRule(env: Env, uid: string, actor: Actor): Promise<{ rule: RuleRow; rechecked: number }> {
  const row = await getRule(env, uid);
  if (row.status !== "proposed") throw fail(409, `Only a proposal can be rejected; this row is ${row.status}.`);
  await setRuleStatus(env.DB, uid, "rejected", actor.name, now());
  await log(env, actor, "rejected", row, `Rejected the proposed change to ${row.id}`);
  return { rule: await getRule(env, uid), rechecked: 0 };
}

/** The watcher found a rule unchanged at its source: its verified date moves to now. Answers how many rules were confirmed. */
export async function confirmRules(env: Env, ids: unknown, actor: Actor): Promise<number> {
  if (!Array.isArray(ids) || !ids.length || !ids.every((x) => typeof x === "string"))
    throw fail(400, 'Give rule_ids: the ids of the active rules you confirmed, e.g. ["YT-M2"].');
  const n = await markRulesVerified(env.DB, [...new Set(ids.map((x: string) => x.trim().toUpperCase()))].slice(0, 200), actor.name, now());
  if (n)
    await logActivity(env, actor, {
      action: "confirmed",
      entityType: "platform_rule",
      summary: `Confirmed ${n} platform rule${n === 1 ? "" : "s"} unchanged at the source`,
    });
  return n;
}
