// Channel health (docs/platforms/FRAMEWORK.md, part 5): per connected channel, what it earns,
// what could hurt it, and green, amber or red. The numbers are computed on every read from
// publications, video_checks and the videos' scripts; the facts no API gives (monetization,
// strikes, warnings, an own pace limit) are entered by a person. When a channel's status
// changes it is stored, and a turn to amber or red (or back to green) is logged once.
import {
  INCIDENT_DAYS,
  INCIDENT_KINDS,
  MAX_DAILY_LIMIT,
  MONETIZATION_STATES,
  ORIGINALITY_WINDOW,
  PAYOUT,
  WARN_SHARE_WINDOW,
  averageOverlap,
  evaluateHealth,
  incidentActive,
  paceLimits,
  type HealthResult,
  type MonetizationState,
} from "../../../../shared/domain/channel-health";
import { PLATFORM_LABELS } from "../../../../shared/domain/platforms";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { newId } from "../../platform/ids";
import { now } from "../../platform/time";
import { text } from "../../platform/validate";
import { logActivity } from "../activity";
import { videoScripts } from "../media";
import {
  type ChannelHealthRow,
  type ChannelIncidentRow,
  countRecentUploads,
  findChannelIncident,
  insertChannelIncident,
  listChannelHealthRows,
  listChannelIncidentRows,
  listNewestPostedVideos,
  recordHealthStatus,
  resolveChannelIncidentRow,
  upsertDailyLimit,
  upsertMonetization,
} from "./health.repo";
import { type SocialAccountRow, findSocialAccountById, listActiveSocialAccounts, listProjectSocialAccounts } from "./social.repo";

export type { ChannelIncidentRow } from "./health.repo";

/** Everything the view and the MCP tool show for one channel. */
export interface ChannelHealth {
  account: SocialAccountRow;
  stored: ChannelHealthRow | null;
  result: HealthResult;
  statusSince: string | null;
  uploads24h: number;
  uploads7d: number;
  limits: { daily: number; weekly: number };
  originality: { videos: number; averageOverlap: number | null };
  warnShare: { published: number; warned: number };
  incidents: (ChannelIncidentRow & { active: boolean })[];
}

const HEALTH_ACTOR: Actor = { kind: "system", id: null, name: "Channel health" };
const DAY_MS = 86_400_000;
const isoAgo = (at: string, ms: number) => new Date(Date.parse(at) - ms).toISOString();
const channelName = (a: SocialAccountRow) => `${PLATFORM_LABELS[a.platform]} channel ${a.display_name || a.id}`;

// The health of the given channels, all read in a fixed number of queries whatever their count.
async function healthOf(env: Env, accounts: SocialAccountRow[]): Promise<ChannelHealth[]> {
  if (!accounts.length) return [];
  const at = now();
  const today = at.slice(0, 10);
  const [stored, incidents, uploads, posted] = await Promise.all([
    listChannelHealthRows(env.DB),
    listChannelIncidentRows(env.DB, isoAgo(at, INCIDENT_DAYS * DAY_MS)),
    countRecentUploads(env.DB, isoAgo(at, DAY_MS), isoAgo(at, 7 * DAY_MS)),
    listNewestPostedVideos(env.DB, WARN_SHARE_WINDOW),
  ]);
  // Each channel's newest posted videos, newest first (the query orders them).
  const byAccount = new Map<string, typeof posted>();
  for (const p of posted) byAccount.set(p.account_id, [...(byAccount.get(p.account_id) ?? []), p]);
  const postedOf = (id: string) => byAccount.get(id) ?? [];
  // The scripts of the asked channels' newest posted videos, read once for all of them.
  const scriptIds = [
    ...new Set(
      accounts.flatMap((a) =>
        postedOf(a.id)
          .slice(0, ORIGINALITY_WINDOW)
          .map((p) => p.video_id),
      ),
    ),
  ];
  const scripts = new Map((await videoScripts(env, scriptIds)).map((v) => [v.id, `${v.title}\n${v.script}`]));

  return accounts.map((account) => {
    const row = stored.find((s) => s.account_id === account.id) ?? null;
    const own = incidents
      .filter((i) => i.account_id === account.id)
      .map((i) => ({ ...i, active: incidentActive({ happenedOn: i.happened_on, resolvedAt: i.resolved_at }, today) }));
    own.sort((a, b) => Number(b.active) - Number(a.active));
    const counts = uploads.find((u) => u.account_id === account.id);
    const mine = postedOf(account.id);
    const texts = mine.slice(0, ORIGINALITY_WINDOW).flatMap((p) => scripts.get(p.video_id) ?? []);
    const overlap = averageOverlap(texts);
    const warned = mine.filter((p) => p.verdict === "warn").length;
    const monetization: MonetizationState = PAYOUT[account.platform] === "reach_only" ? "unknown" : (row?.monetization ?? "unknown");
    const result = evaluateHealth({
      platform: account.platform,
      connection: account.status,
      monetization,
      activeStrikes: own.filter((i) => i.active && i.kind === "strike").length,
      activeWarnings: own.filter((i) => i.active && i.kind === "warning").length,
      uploads24h: counts?.day ?? 0,
      uploads7d: counts?.week ?? 0,
      dailyLimit: row?.daily_limit ?? null,
      overlap,
      published: mine.length,
      warned,
    });
    return {
      account,
      stored: row,
      result,
      statusSince: row?.status_since ?? null,
      uploads24h: counts?.day ?? 0,
      uploads7d: counts?.week ?? 0,
      limits: paceLimits(account.platform, row?.daily_limit ?? null),
      originality: { videos: texts.length, averageOverlap: overlap },
      warnShare: { published: mine.length, warned },
      incidents: own,
    };
  });
}

// Stores each status that changed, and logs a turn to amber or red, or back to green, once.
async function recordChanges(env: Env, list: ChannelHealth[]): Promise<ChannelHealth[]> {
  const at = now();
  for (const h of list) {
    const before = h.stored?.status_since ? h.stored.last_status : null;
    if (before === h.result.status) continue;
    const changed = await recordHealthStatus(env.DB, h.account.id, { status: h.result.status, reason: h.result.reasons.join(" "), at });
    if (!changed) continue;
    h.statusSince = at;
    // The first reading of a green channel is not news.
    if (h.result.status === "green" && before == null) continue;
    await logActivity(env, HEALTH_ACTOR, {
      action: h.result.status === "green" ? "recovered" : h.result.status,
      entityType: "channel",
      entityId: h.account.id,
      projectId: h.account.project_id,
      summary:
        h.result.status === "green"
          ? `${channelName(h.account)} is green again`
          : `${channelName(h.account)} turned ${h.result.status}: ${h.result.reasons[0]}`,
    });
  }
  return list;
}

/** Every connected channel's health, of one project when its id is given. Records status changes. */
export async function listChannelHealth(env: Env, projectId?: string): Promise<ChannelHealth[]> {
  const accounts = projectId ? await listProjectSocialAccounts(env.DB, projectId) : await listActiveSocialAccounts(env.DB);
  return recordChanges(env, await healthOf(env, accounts));
}

/** One channel's health. Records a status change. */
export async function getChannelHealth(env: Env, accountId: string): Promise<ChannelHealth> {
  const account = await findSocialAccountById(env.DB, accountId);
  if (!account || account.status === "revoked") throw fail(404, `No connected channel with id "${accountId}".`);
  const [h] = await recordChanges(env, await healthOf(env, [account]));
  return h;
}

/** The cron after the stats sync: computes every channel so a change is logged even when nobody looks. */
export const refreshChannelHealth = async (env: Env): Promise<number> => (await listChannelHealth(env)).length;

const isMonetization = (v: unknown): v is MonetizationState => MONETIZATION_STATES.some((s) => s === v);

/** PATCH: monetization (with a note) and the channel's own daily limit; only what is sent changes. */
export async function updateChannelHealth(
  env: Env,
  accountId: string,
  input: { monetization?: unknown; monetizationNote?: unknown; dailyLimit?: unknown },
  actor: Actor,
): Promise<ChannelHealth> {
  const current = await getChannelHealth(env, accountId);
  const account = current.account;
  const at = now();
  const done: string[] = [];
  if (input.monetization !== undefined) {
    if (!isMonetization(input.monetization)) throw fail(400, `Monetization must be one of: ${MONETIZATION_STATES.join(", ")}.`);
    if (PAYOUT[account.platform] === "reach_only")
      throw fail(400, `${PLATFORM_LABELS[account.platform]} does not pay our channels (reach only); there is no monetization status to set.`);
    const note = input.monetizationNote === undefined ? (current.stored?.monetization_note ?? "") : text(input.monetizationNote, 500);
    await upsertMonetization(env.DB, accountId, { state: input.monetization, note, by: actor.name, at });
    done.push(`monetization to ${input.monetization.replace("_", " ")}`);
  }
  if (input.dailyLimit !== undefined) {
    const limit = input.dailyLimit;
    if (limit !== null && (typeof limit !== "number" || !Number.isInteger(limit) || limit < 1 || limit > MAX_DAILY_LIMIT))
      throw fail(400, `The daily limit is a whole number from 1 to ${MAX_DAILY_LIMIT}, or null for the platform's default.`);
    await upsertDailyLimit(env.DB, accountId, limit, at);
    done.push(limit === null ? "the platform's default pace" : `a pace of ${limit} a day`);
  }
  if (!done.length) throw fail(400, "Send monetization or dailyLimit.");
  await logActivity(env, actor, {
    action: "saved",
    entityType: "channel",
    entityId: accountId,
    projectId: account.project_id,
    summary: `Set ${channelName(account)} ${done.join(" and ")}`,
  });
  return getChannelHealth(env, accountId);
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A strike or policy warning a person copies from the platform's notice. */
export async function addChannelIncident(
  env: Env,
  accountId: string,
  input: { kind?: unknown; happenedOn?: unknown; note?: unknown },
  actor: Actor,
): Promise<ChannelHealth> {
  const { account } = await getChannelHealth(env, accountId);
  const kind = INCIDENT_KINDS.find((k) => k === input.kind);
  if (!kind) throw fail(400, "Kind must be strike or warning.");
  const happenedOn = text(input.happenedOn, 10);
  if (!DAY.test(happenedOn) || Number.isNaN(Date.parse(`${happenedOn}T00:00:00Z`))) throw fail(400, "Give the date on the notice as YYYY-MM-DD.");
  const at = now();
  if (happenedOn > at.slice(0, 10)) throw fail(400, "The date on the notice cannot be in the future.");
  await insertChannelIncident(env.DB, {
    id: newId("inc"),
    account_id: accountId,
    kind,
    happened_on: happenedOn,
    note: text(input.note, 1000),
    created_by: actor.name,
    created_at: at,
  });
  await logActivity(env, actor, {
    action: "created",
    entityType: "channel",
    entityId: accountId,
    projectId: account.project_id,
    summary: `Recorded a ${kind === "strike" ? "strike" : "policy warning"} on ${channelName(account)} (${happenedOn})`,
  });
  return getChannelHealth(env, accountId);
}

/** A strike or warning that expired, was appealed or was removed stops counting. */
export async function resolveChannelIncident(env: Env, id: string, actor: Actor): Promise<ChannelHealth> {
  const incident = await findChannelIncident(env.DB, id);
  if (!incident) throw fail(404, `No strike or warning with id "${id}".`);
  if (incident.resolved_at) throw fail(409, "That strike or warning is already resolved.");
  const { account } = await getChannelHealth(env, incident.account_id);
  await resolveChannelIncidentRow(env.DB, id, actor.name, now());
  await logActivity(env, actor, {
    action: "saved",
    entityType: "channel",
    entityId: account.id,
    projectId: account.project_id,
    summary: `Resolved a ${incident.kind === "strike" ? "strike" : "policy warning"} on ${channelName(account)}`,
  });
  return getChannelHealth(env, account.id);
}
