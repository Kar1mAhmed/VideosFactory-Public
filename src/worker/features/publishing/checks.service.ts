// The gate's runner: gathers the facts for one video from D1, runs the shared
// platform rules with the levels and numbers of the rules registry, and stores a
// verdict per platform. Called when a video enters review, on demand from the
// dashboard, before any publish, and for every video in review when a rule changes.
import { type RuleBook, type RuleLevel, ruleBook } from "../../../../shared/domain/platform-rules";
import { PLATFORMS, type VideoFacts, checkAll, needsAiLabel, scriptOverlap } from "../../../../shared/domain/platforms";
import { parseJson } from "../../platform/db";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { now } from "../../platform/time";
import { type VideoRow, countVideosOnDay, getVideoRow, listVideos, recentVideoScripts } from "../media";
import { getProjectRow } from "../projects";
import { countLibrarySounds } from "../sounds";
import { loadStyle } from "../styles";
import { acknowledgeVideoCheck, findCheckVerdict, listVideoChecks, upsertVideoCheck, type CheckRow } from "./checks.repo";
import { listRuleSettings } from "./platform-rules.repo";

const RECENT_FOR_OVERLAP = 5;

/** The stored checks of a video, by platform name. */
async function listChecks(env: Env, videoId: string): Promise<CheckRow[]> {
  return (await listVideoChecks(env.DB, videoId)).sort((a, b) => a.platform.localeCompare(b.platform));
}

/** The rules the gate runs now: the registry's active rows over the code defaults. */
export async function loadRuleBook(env: Env): Promise<RuleBook> {
  const rows = await listRuleSettings(env.DB);
  return ruleBook(
    rows.map((r) => ({
      id: r.id,
      status: r.status as "active" | "retired",
      level: r.level as RuleLevel,
      params: parseJson(r.params_json, {}),
      message: r.message,
      sourceUrl: r.source_url,
    })),
  );
}

/** Whether the project's style is marked realistic (its tokens' disclosure.realistic). No style: false. */
async function styleIsRealistic(env: Env, projectId: string): Promise<boolean> {
  const project = await getProjectRow(env, projectId).catch(() => null);
  if (!project?.style_id) return false;
  const style = await loadStyle(env, project.style_id).catch(() => null);
  return style?.package.tokens.disclosure.realistic ?? false;
}

/**
 * What the AI label rests on, and the gate's decision: a voiceover is a synthetic human-sounding
 * voice, and a realistic style means photorealistic scenes. The publishers send `label`.
 */
export async function aiDisclosure(env: Env, video: VideoRow): Promise<{ syntheticVoice: boolean; photorealistic: boolean; label: boolean }> {
  const syntheticVoice = video.voiceover_id != null;
  const photorealistic = await styleIsRealistic(env, video.project_id);
  return { syntheticVoice, photorealistic, label: needsAiLabel({ syntheticVoice, photorealistic }) };
}

// The facts for one video: its own metadata plus the channel context that
// drives the originality and volume rules.
async function factsFor(env: Env, video: VideoRow): Promise<VideoFacts> {
  const ai = await aiDisclosure(env, video);
  // Sounds the video claims to use: anything not in the library is treated as
  // outside it, which is what the licence rule cares about.
  const slugs = JSON.parse(video.sounds_json || "[]") as string[];
  const unlicensed = slugs.length ? (await countLibrarySounds(env, slugs)) < slugs.length : false;
  const recent = await recentVideoScripts(env, { projectId: video.project_id, exceptVideoId: video.id, limit: RECENT_FOR_OVERLAP });
  const mine = `${video.title}\n${video.script}`;
  const overlap = Math.max(0, ...recent.map((r) => scriptOverlap(mine, `${r.title}\n${r.script}`)));
  const videosToday = await countVideosOnDay(env, video.project_id, video.created_at.slice(0, 10));
  return {
    durationMs: video.duration_ms,
    width: video.width,
    height: video.height,
    fps: video.fps,
    sizeBytes: video.size > 0 ? video.size : null,
    contentType: video.content_type,
    hasFile: Boolean(video.file_key),
    syntheticVoice: ai.syntheticVoice,
    photorealistic: ai.photorealistic,
    unlicensedSounds: unlicensed,
    recentOverlap: overlap,
    videosToday,
  };
}

// Run the rules and replace the stored rows. Acknowledgement survives a
// re-run only while the verdict has not become worse.
export async function runChecks(env: Env, videoId: string): Promise<CheckRow[]> {
  const video = await getVideoRow(env, videoId);
  const previous = new Map((await listChecks(env, videoId)).map((c) => [c.platform, c]));
  const checks = checkAll(await factsFor(env, video), await loadRuleBook(env));
  const ts = now();
  for (const check of checks) {
    const wasAck = previous.get(check.platform);
    const keepAck = wasAck?.acknowledged_by && (check.verdict === "warn" || check.verdict === "pass");
    await upsertVideoCheck(env.DB, {
      video_id: videoId,
      platform: check.platform,
      verdict: check.verdict,
      findings_json: JSON.stringify(check.findings),
      acknowledged_by: keepAck ? (wasAck?.acknowledged_by ?? null) : null,
      acknowledged_at: keepAck ? (wasAck?.acknowledged_at ?? null) : null,
      checked_at: ts,
    });
  }
  return listChecks(env, videoId);
}

/**
 * Runs the checks again for every video waiting in review, after the active rules changed (a
 * proposal approved, a rule edited or switched off). Answers how many videos were checked.
 */
export async function recheckVideosInReview(env: Env): Promise<number> {
  const videos = await listVideos(env, { status: "review" });
  for (const v of videos) await runChecks(env, v.id);
  return videos.length;
}

// Run only when nothing is stored yet, so opening a video's review card never
// recomputes behind a person's back.
export async function ensureChecks(env: Env, videoId: string): Promise<CheckRow[]> {
  const existing = await listChecks(env, videoId);
  return existing.length ? existing : runChecks(env, videoId);
}

// A person accepts a platform's warnings; FAIL can not be acknowledged. Every refusal
// past the platform name answers 409 with its reason.
export async function acknowledgeCheck(env: Env, videoId: string, platform: string, actor: Actor): Promise<CheckRow[]> {
  if (!PLATFORMS.some((p) => p === platform)) throw fail(400, "Unknown platform.");
  try {
    const row = await findCheckVerdict(env.DB, videoId, platform);
    if (!row) throw new Error("No stored check for that platform.");
    if (row.verdict === "fail") throw new Error("A failed platform cannot be acknowledged; fix the video or skip that platform.");
    await acknowledgeVideoCheck(env.DB, videoId, platform, actor.name, now());
    return await listChecks(env, videoId);
  } catch (err) {
    throw fail(409, err instanceof Error ? err.message : "Could not acknowledge.");
  }
}
