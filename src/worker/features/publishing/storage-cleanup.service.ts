// The storage cleanup: a daily job that deletes the file of a video from R2 once the video is
// posted on every platform it is meant for (storage-cleanup.rules.ts says when). It keeps the
// video row, its published links, script and every other piece of data. It runs in dry-run mode
// unless an admin switched it to delete (Settings, Configuration): a dry run only lists what it
// would delete and keeps the list as the last run. A real run deletes at most MAX_DELETES_PER_RUN
// videos, checks each one again right before deleting, and logs every deletion.
import {
  CLEANUP_MODES,
  DEFAULT_CLEANUP_WAIT_DAYS,
  MAX_CLEANUP_WAIT_DAYS,
  type CleanupCandidateView,
  type CleanupKeptView,
  type CleanupMode,
  type CleanupRunView,
  type CleanupTrigger,
  type StorageCleanupView,
} from "../../../../shared/contracts/storage-cleanup";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { sizeInBytes } from "../../platform/format";
import { parseJson } from "../../platform/db";
import { logActivity } from "../activity";
import { type VideoRow, deleteVideoObjectsAfterPublishing, getVideoRow, listPublishedVideosWithFiles } from "../media";
import { getSetting, putSetting } from "../settings";
import { type PublicationRow, publicationsByVideo } from "./publications.service";
import { listManualPostsOfVideos } from "./publish-state.repo";
import { type AccountBriefRow, listPostableAccounts } from "./social.repo";
import { findKeysUsedElsewhere } from "./storage-cleanup.repo";
import { type CleanupFacts, type CleanupVerdict, judgeVideo, keysToDelete, objectKeysOf } from "./storage-cleanup.rules";

export const MODE_KEY = "r2_cleanup_mode";
export const WAIT_DAYS_KEY = "r2_cleanup_wait_days";
export const LAST_RUN_KEY = "r2_cleanup_last_run";

/** Most videos whose files one run deletes; the rest wait for the next run. */
export const MAX_DELETES_PER_RUN = 25;
/** Most published videos one run looks at. */
const MAX_CHECKED = 500;
const LISTED_CANDIDATES = 100;
const LISTED_KEPT = 50;

const SYSTEM: Actor = { kind: "system", id: null, name: "Storage cleanup" };

// ---- settings ----

/** The saved mode; anything but an explicit "delete" is a dry run. */
async function readMode(env: Env): Promise<CleanupMode> {
  return (await getSetting(env, MODE_KEY)) === "delete" ? "delete" : "dry-run";
}

async function readWaitDays(env: Env): Promise<number> {
  const saved = await getSetting(env, WAIT_DAYS_KEY);
  const n = saved === null || saved.trim() === "" ? NaN : Number(saved); // no setting is the default wait, never 0 days
  return Number.isInteger(n) && n >= 0 && n <= MAX_CLEANUP_WAIT_DAYS ? n : DEFAULT_CLEANUP_WAIT_DAYS;
}

export async function storageCleanupView(env: Env): Promise<StorageCleanupView> {
  const [mode, waitDays, lastRun] = await Promise.all([readMode(env), readWaitDays(env), getSetting(env, LAST_RUN_KEY)]);
  return { mode, waitDays, maxPerRun: MAX_DELETES_PER_RUN, lastRun: parseJson<CleanupRunView | null>(lastRun, null) };
}

/** Admin: switch between dry-run and delete, and set the wait in days. Logged. */
export async function saveStorageCleanupSettings(env: Env, input: { mode?: unknown; waitDays?: unknown }, actor: Actor): Promise<StorageCleanupView> {
  const before = await storageCleanupView(env);
  if (input.mode !== undefined) {
    if (!(CLEANUP_MODES as readonly unknown[]).includes(input.mode)) throw fail(400, `The mode must be one of: ${CLEANUP_MODES.join(", ")}.`);
    await putSetting(env, MODE_KEY, input.mode as string, actor.id);
  }
  if (input.waitDays !== undefined) {
    const n = Number(input.waitDays);
    if (!Number.isInteger(n) || n < 0 || n > MAX_CLEANUP_WAIT_DAYS)
      throw fail(400, `The wait must be a whole number of days from 0 to ${MAX_CLEANUP_WAIT_DAYS}.`);
    await putSetting(env, WAIT_DAYS_KEY, String(n), actor.id);
  }
  const after = await storageCleanupView(env);
  await logActivity(env, actor, {
    action: "saved",
    entityType: "settings",
    summary: `Storage cleanup: mode ${before.mode} to ${after.mode}, wait ${before.waitDays} to ${after.waitDays} days`,
  });
  return after;
}

// ---- looking at the videos ----

interface Context {
  publications: Map<string, PublicationRow[]>;
  manual: Map<string, { platform: string; url: string; createdAt: string }[]>;
  projectPlatforms: Map<string, Set<string>>;
}

async function contextFor(env: Env, videoIds: string[]): Promise<Context> {
  const [publications, manualRows, accounts] = await Promise.all([
    publicationsByVideo(env, videoIds),
    listManualPostsOfVideos(env.DB, videoIds),
    listPostableAccounts(env.DB),
  ]);
  const manual: Context["manual"] = new Map();
  for (const m of manualRows) manual.set(m.video_id, [...(manual.get(m.video_id) ?? []), { platform: m.platform, url: m.url, createdAt: m.created_at }]);
  const projectPlatforms: Context["projectPlatforms"] = new Map();
  for (const a of accounts as AccountBriefRow[]) projectPlatforms.set(a.project_id, (projectPlatforms.get(a.project_id) ?? new Set()).add(a.platform));
  return { publications, manual, projectPlatforms };
}

function factsOf(v: VideoRow, c: Context, shared: ReadonlySet<string>, waitDays: number, at: Date): CleanupFacts {
  return {
    video: {
      id: v.id,
      title: v.title,
      status: v.status,
      archived: false,
      fileKey: v.file_key,
      posterKey: v.poster_key,
      previewKey: v.preview_key,
      size: v.size,
    },
    publications: (c.publications.get(v.id) ?? []).map((p) => ({
      accountId: p.account_id,
      platform: p.platform,
      status: p.status,
      privacy: p.privacy,
      platformPostId: p.platform_post_id,
      platformUrl: p.platform_url,
      postedAt: p.posted_at,
      missingSince: p.missing_since ?? null,
      createdAt: p.created_at,
    })),
    manualPosts: (c.manual.get(v.id) ?? []) as CleanupFacts["manualPosts"],
    projectPlatforms: [...(c.projectPlatforms.get(v.project_id) ?? [])] as CleanupFacts["projectPlatforms"],
    sharedKeys: shared,
    now: at,
    waitDays,
  };
}

/** Judges one video; the keys other rows use are looked up only when the rest says the file may go. */
async function judge(env: Env, v: VideoRow, c: Context, waitDays: number, at: Date): Promise<CleanupVerdict> {
  const first = judgeVideo(factsOf(v, c, new Set(), waitDays, at));
  if (first.action === "keep") return first;
  const shared = await findKeysUsedElsewhere(env.DB, v.id, objectKeysOf({ fileKey: v.file_key, posterKey: v.poster_key, previewKey: v.preview_key }));
  return shared.size ? judgeVideo(factsOf(v, c, shared, waitDays, at)) : first;
}

// ---- the run ----

/**
 * One cleanup run. `forceDryRun` makes it a dry run whatever the saved mode (the "Run now (dry
 * run)" button and the MCP tool). The result is saved as the last run.
 */
export async function runStorageCleanup(env: Env, opts: { trigger: CleanupTrigger; forceDryRun?: boolean }): Promise<CleanupRunView> {
  const [mode, waitDays] = await Promise.all([readMode(env), readWaitDays(env)]);
  const dryRun = opts.forceDryRun === true || mode !== "delete";
  const at = new Date();
  const videos = await listPublishedVideosWithFiles(env, MAX_CHECKED);
  const context = await contextFor(
    env,
    videos.map((v) => v.id),
  );

  const run: CleanupRunView = {
    at: at.toISOString(),
    trigger: opts.trigger,
    dryRun,
    checked: videos.length,
    candidates: [],
    candidateCount: 0,
    bytes: 0,
    deferred: 0,
    keptByReason: {},
    kept: [],
    errors: [],
  };

  let deleted = 0;
  for (const v of videos) {
    const verdict = await judge(env, v, context, waitDays, at);
    if (verdict.action === "keep") {
      run.keptByReason[verdict.reason] = (run.keptByReason[verdict.reason] ?? 0) + 1;
      if (run.kept.length < LISTED_KEPT)
        run.kept.push({ videoId: v.id, title: v.title, reason: verdict.reason, detail: verdict.detail } satisfies CleanupKeptView);
      continue;
    }
    const candidate: CleanupCandidateView = {
      videoId: v.id,
      title: v.title,
      bytes: v.size,
      lastPostedAt: verdict.lastPostedAt,
      platforms: verdict.platforms,
      deletedAt: null,
    };
    run.candidateCount++;
    if (!dryRun && deleted >= MAX_DELETES_PER_RUN) {
      run.deferred++;
      continue;
    }
    if (!dryRun) {
      const done = await deleteOne(env, v.id, waitDays).catch((err: unknown) => {
        run.errors.push(`${v.id}: ${err instanceof Error ? err.message : String(err)}`.slice(0, 300));
        return null;
      });
      if (!done) {
        run.candidateCount--;
        continue;
      }
      candidate.deletedAt = done.deletedAt;
      candidate.bytes = done.bytes;
      deleted++;
    }
    run.bytes += candidate.bytes;
    if (run.candidates.length < LISTED_CANDIDATES) run.candidates.push(candidate);
  }

  await putSetting(env, LAST_RUN_KEY, JSON.stringify(run), null);
  console.log(
    `storage cleanup (${dryRun ? "dry run" : "delete"}, ${opts.trigger}): ${run.checked} checked, ${run.candidateCount} ${dryRun ? "would be deleted" : "deleted"}, ${sizeInBytes(run.bytes)}, ${run.deferred} deferred, ${run.errors.length} errors`,
  );
  return run;
}

/** Reads the video and everything about it again, and deletes its objects when it still qualifies. Null when it no longer does. */
async function deleteOne(env: Env, videoId: string, waitDays: number): Promise<{ deletedAt: string; bytes: number } | null> {
  const at = new Date();
  const v = await getVideoRow(env, videoId);
  const verdict = await judge(env, v, await contextFor(env, [v.id]), waitDays, at);
  if (verdict.action !== "delete") return null; // it changed since the list was made
  const keys = keysToDelete(verdict.objects);
  const changed = await deleteVideoObjectsAfterPublishing(env, {
    id: v.id,
    file: verdict.objects.file,
    poster: verdict.objects.poster,
    preview: verdict.objects.preview,
  });
  if (!changed) return null;
  const summary = `Deleted the file of ${v.title} from storage (${sizeInBytes(v.size)}), posted on ${verdict.platforms.join(", ")} since ${verdict.lastPostedAt.slice(0, 10)}; kept the video, its links and script. Objects: ${keys.join(", ")}`;
  console.log(`storage cleanup deleted ${v.id}: ${keys.join(", ")}`);
  await logActivity(env, SYSTEM, { action: "removed", entityType: "video", entityId: v.id, projectId: v.project_id, summary });
  return { deletedAt: at.toISOString(), bytes: v.size };
}

/** "Run now (dry run)": lists what a real run would delete, deleting nothing, whatever the mode. */
export const previewStorageCleanup = (env: Env, trigger: "person" | "tool"): Promise<CleanupRunView> => runStorageCleanup(env, { trigger, forceDryRun: true });
