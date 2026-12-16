// What Claude's analytics tools read: one video's figures on each platform with their history,
// a filtered list of posted videos, a video's public comments, and the channels' own figures.
// Everything comes from what the stats cron stored (collect.service.ts); nothing here calls a
// platform. Read-only.
import { PLATFORMS, type Platform } from "../../../../shared/domain/platforms";
import type { Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import {
  STATS_SORTS,
  findPublicationVideoId,
  findVideoTitleRow,
  listChannelHistoryRows,
  listChannelStatsRows,
  listCommentReadRows,
  listCommentRows,
  listPublicationStatsRows,
  listStatsHistoryRows,
  type ChannelHistoryRow,
  type ChannelStatsRow,
  type CommentReadRow,
  type CommentRow,
  type PublicationStatsRow,
  type StatsHistoryRow,
  type StatsSort,
} from "./video-stats.repo";

export type { ChannelHistoryRow, ChannelStatsRow, CommentReadRow, CommentRow, PublicationStatsRow, StatsHistoryRow, StatsSort } from "./video-stats.repo";
export { STATS_SORTS } from "./video-stats.repo";

export interface VideoRef {
  id: string;
  title: string;
  project_id: string;
  project_name: string;
}

export interface VideoStatsData {
  video: VideoRef;
  /** Its posted publications (only the one asked for, when a publication id was given). */
  rows: PublicationStatsRow[];
  history: StatsHistoryRow[];
  days: number;
}

export interface VideoCommentsData {
  video: VideoRef;
  rows: PublicationStatsRow[];
  comments: CommentRow[];
  reads: CommentReadRow[];
}

export interface ChannelStatsData {
  channels: ChannelStatsRow[];
  history: ChannelHistoryRow[];
  days: number;
}

export interface VideoStatsListInput {
  projectId?: string;
  channel?: string;
  platform?: string;
  from?: string;
  to?: string;
  sort?: string;
  limit?: number;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const clamp = (n: number | undefined, min: number, max: number, fallback: number) =>
  typeof n === "number" && Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

function platformOf(value: string | undefined): Platform | undefined {
  if (!value) return undefined;
  const p = PLATFORMS.find((x) => x === value.toLowerCase());
  if (!p) throw fail(400, `Platform must be ${PLATFORMS.join(", ")}.`);
  return p;
}

function dayOf(value: string | undefined, name: string): string | undefined {
  if (!value) return undefined;
  if (!DAY.test(value) || Number.isNaN(Date.parse(value))) throw fail(400, `Give ${name} as a date like 2026-12-01.`);
  return value;
}

// One video's publications in a fixed platform order, so a comparison always reads the same way.
const byPlatform = (rows: PublicationStatsRow[]) =>
  [...rows].sort(
    (a, b) =>
      PLATFORMS.indexOf(a.platform as Platform) - PLATFORMS.indexOf(b.platform as Platform) || (a.account_name ?? "").localeCompare(b.account_name ?? ""),
  );

// The video a tool asks about, by video id or by publication id.
async function videoOf(env: Env, ref: { video?: string; publication?: string }): Promise<VideoRef> {
  if (!ref.video && !ref.publication) throw fail(400, "Say which video: pass its video id or a publication id.");
  const videoId = ref.video || (await findPublicationVideoId(env.DB, ref.publication ?? ""));
  if (!videoId) throw fail(404, `There is no publication with id ${ref.publication}. list_publications or list_video_stats give the ids.`);
  const video = await findVideoTitleRow(env.DB, videoId);
  if (!video) throw fail(404, `There is no video with id ${videoId}. list_videos or list_video_stats give the ids.`);
  return video;
}

/** One video's figures on each platform it is posted on, with `days` days of daily history. */
export async function getVideoStats(env: Env, input: { video?: string; publication?: string; days?: number }): Promise<VideoStatsData> {
  const video = await videoOf(env, input);
  const days = clamp(input.days, 1, 365, 30);
  const rows = byPlatform(await listPublicationStatsRows(env.DB, { videoId: video.id, publicationId: input.publication || undefined }, "posted", 50));
  const history = rows.length
    ? await listStatsHistoryRows(
        env.DB,
        rows.map((r) => r.publication_id),
        daysAgo(days),
      )
    : [];
  return { video, rows, history, days };
}

/** Posted publications with their latest figures, filtered and sorted. */
export async function listVideoStats(env: Env, input: VideoStatsListInput): Promise<PublicationStatsRow[]> {
  const sort = (input.sort || "views") as StatsSort;
  if (!STATS_SORTS.includes(sort)) throw fail(400, `Sort by ${STATS_SORTS.join(", ")}.`);
  const from = dayOf(input.from, "from");
  const to = dayOf(input.to, "to");
  if (from && to && from > to) throw fail(400, "from is after to: give the earlier date first.");
  return listPublicationStatsRows(
    env.DB,
    { projectId: input.projectId, accountId: input.channel || undefined, platform: platformOf(input.platform), from, to },
    sort,
    clamp(input.limit, 1, 200, 50),
  );
}

/** A video's stored public comments (newest first, at most `limit`) and when each publication's were read. */
export async function getVideoComments(env: Env, input: { video?: string; publication?: string; limit?: number }): Promise<VideoCommentsData> {
  const video = await videoOf(env, input);
  const rows = byPlatform(await listPublicationStatsRows(env.DB, { videoId: video.id, publicationId: input.publication || undefined }, "posted", 50));
  const ids = rows.map((r) => r.publication_id);
  const comments = ids.length ? await listCommentRows(env.DB, ids, clamp(input.limit, 1, 200, 50)) : [];
  const reads = ids.length ? await listCommentReadRows(env.DB, ids) : [];
  return { video, rows, comments, reads };
}

/** Channels (all, one project's or one) with their latest figures and `days` days of history. */
export async function getChannelStats(env: Env, input: { projectId?: string; channel?: string; days?: number }): Promise<ChannelStatsData> {
  const days = clamp(input.days, 1, 365, 30);
  const channels = await listChannelStatsRows(env.DB, { projectId: input.projectId, accountId: input.channel || undefined });
  if (input.channel && !channels.length) throw fail(404, `There is no channel with id ${input.channel}. get_channel_stats with a project lists the ids.`);
  const history = channels.length
    ? await listChannelHistoryRows(
        env.DB,
        channels.map((c) => c.account_id),
        daysAgo(days),
      )
    : [];
  return { channels, history, days };
}
