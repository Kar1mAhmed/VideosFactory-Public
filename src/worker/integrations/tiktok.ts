// TikTok Content Posting API, FILE_UPLOAD flow: post one video. A plain function: the access
// token, the post's text and settings and the file in, the post id and link out; TikTok's error
// code and message are kept in the thrown message. Sign-in and token renewal: platform-auth.ts.
// Docs: docs/platforms/tiktok.md. Scope needed: video.publish.
import { isTikTokPrivacyLevel, type TikTokCreator, type TikTokPostOptions } from "../../../shared/domain/tiktok-post";
import type { FileSource } from "../platform/storage";

const timeout = (ms = 30_000) => AbortSignal.timeout(ms);

interface TikTokPost {
  /** TikTok's "title" is the caption. */
  caption: string;
  aiGenerated: boolean;
  /** What the person chose in the send dialog. Without it (a post Claude scheduled): public if
   *  the account allows it, with comments, Duet and Stitch on. */
  /** The person's choices from the send dialog: TikTok forbids an app choosing them. */
  options: TikTokPostOptions;
}

interface CreatorInfo {
  creator_avatar_url?: string;
  creator_username?: string;
  creator_nickname?: string;
  privacy_level_options?: string[];
  comment_disabled?: boolean;
  duet_disabled?: boolean;
  stitch_disabled?: boolean;
  max_video_post_duration_sec?: number;
}

// A Content Posting API call. TikTok answers { error: { code: "ok" } } on success.
async function publishApi<T>(accessToken: string, path: string, payload: unknown, what: string): Promise<T> {
  const res = await fetch(`https://open.tiktokapis.com/v2/post/publish/${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json; charset=UTF-8" },
    body: JSON.stringify(payload),
    signal: timeout(),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: { code?: string; message?: string } };
  if (!res.ok || (data.error?.code && data.error.code !== "ok")) {
    throw new Error(`TikTok ${what} failed (${res.status}): ${data.error?.code ?? ""} ${data.error?.message ?? ""}`.trim());
  }
  return data;
}

/** The TikTok account right before a post (creator_info): who it is, the audiences it can post
 *  to, the interactions it has turned off and its longest video. TikTok's posting rules ask for
 *  this before every post; a daily-limit or ban error comes back as the thrown message. */
export async function getTikTokCreator(accessToken: string): Promise<TikTokCreator> {
  const res = await publishApi<{ data?: CreatorInfo }>(accessToken, "creator_info/query/", {}, "creator info");
  const d = res.data ?? {};
  return {
    nickname: d.creator_nickname ?? "",
    username: d.creator_username ?? "",
    avatarUrl: d.creator_avatar_url ?? "",
    privacyOptions: (d.privacy_level_options ?? []).filter(isTikTokPrivacyLevel),
    commentDisabled: d.comment_disabled === true,
    duetDisabled: d.duet_disabled === true,
    stitchDisabled: d.stitch_disabled === true,
    maxDurationSec: typeof d.max_video_post_duration_sec === "number" ? d.max_video_post_duration_sec : null,
  };
}

/** The largest file sent as one chunk; TikTok's media transfer rules allow up to 64 MB. */
const SINGLE_CHUNK_MAX = 64 * 1024 * 1024;
/** The chunk size of a bigger file; its last chunk takes the remainder (up to twice this). */
const CHUNK = 10_000_000;

/** How a file is cut for FILE_UPLOAD (tiktok.md section 3.3). A file up to 64 MB goes as one chunk
 *  whose size is the whole file: TikTok refuses a single chunk declared smaller than the file
 *  ("The chunk size is invalid"), which a 10 MB chunk size for a 15 MB file did. A bigger file is
 *  cut in 10 MB chunks, the count rounded down so the last chunk takes the rest. */
export function tiktokChunks(size: number): { chunkSize: number; chunkCount: number } {
  if (size <= SINGLE_CHUNK_MAX) return { chunkSize: size, chunkCount: 1 };
  return { chunkSize: CHUNK, chunkCount: Math.floor(size / CHUNK) };
}

export async function postTikTokVideo(accessToken: string, post: TikTokPost, file: FileSource): Promise<{ postId: string; url: string }> {
  // 1. Which audiences this creator can post to now. An app TikTok has not audited can only
  //    post SELF_ONLY, and only from a private account (tiktok.md section 2.3).
  const creator = await getTikTokCreator(accessToken);
  const choice = post.options;
  // Post exactly what the person chose, or stop and say why.
  if (!creator.privacyOptions.includes(choice.privacy))
    throw new Error(
      `TikTok no longer lets this account post to ${choice.privacy} (it allows ${creator.privacyOptions.join(", ") || "nothing"}). Send it again and choose another audience.`,
    );
  const privacy = choice.privacy;
  // An interaction the account has turned off stays off whatever was ticked.
  const allow = (ticked: boolean, off: boolean) => ticked && !off;

  // 2. Init the upload: one chunk up to 64 MB, else 10 MB chunks (tiktokChunks).
  const size = await file.size();
  const { chunkSize, chunkCount } = tiktokChunks(size);
  const init = await publishApi<{ data?: { publish_id?: string; upload_url?: string } }>(
    accessToken,
    "video/init/",
    {
      post_info: {
        title: post.caption,
        privacy_level: privacy,
        disable_duet: !allow(choice.allowDuet, creator.duetDisabled),
        disable_comment: !allow(choice.allowComments, creator.commentDisabled),
        disable_stitch: !allow(choice.allowStitch, creator.stitchDisabled),
        brand_organic_toggle: choice.disclose && choice.yourBrand,
        brand_content_toggle: choice.disclose && choice.brandedContent,
        is_aigc: post.aiGenerated,
      },
      source_info: { source: "FILE_UPLOAD", video_size: size, chunk_size: chunkSize, total_chunk_count: chunkCount },
    },
    "upload init",
  );
  const publishId = init.data?.publish_id;
  const uploadUrl = init.data?.upload_url;
  if (!publishId || !uploadUrl) throw new Error("TikTok did not return publish_id or upload_url.");

  // 3. Stream each chunk straight from storage (no whole file in memory).
  for (let i = 0; i < chunkCount; i++) {
    const start = i * chunkSize;
    const end = i === chunkCount - 1 ? size : start + chunkSize; // exclusive
    const body = await file.slice(start, end - start);
    const res = await fetch(uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Type": "video/mp4",
        "Content-Range": `bytes ${start}-${end - 1}/${size}`,
        "Content-Length": String(end - start),
      },
      body,
      signal: timeout(300_000),
    });
    if (!res.ok) throw new Error(`TikTok upload of part ${i + 1}/${chunkCount} failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
  }

  // 4. Wait for TikTok to process it.
  return waitForPost(accessToken, publishId, privacy, creator.username);
}

// Checks every 5 seconds for 5 minutes. Public posts also pass moderation, which usually
// takes under a minute; the post id is only given once the post is public.
async function waitForPost(accessToken: string, publishId: string, privacy: string, username: string): Promise<{ postId: string; url: string }> {
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    const status = await publishApi<{ data?: { status?: string; fail_reason?: string; publicaly_available_post_id?: (string | number)[] } }>(
      accessToken,
      "status/fetch/",
      { publish_id: publishId },
      "status check",
    ).catch(() => null);
    const st = status?.data?.status ?? "";
    if (st === "FAILED") throw new Error(`TikTok publish failed: ${status?.data?.fail_reason ?? "unknown"}`);
    if (st === "PUBLISH_COMPLETE") {
      const postId = String(status?.data?.publicaly_available_post_id?.[0] ?? "");
      if (postId || privacy !== "PUBLIC_TO_EVERYONE" || i >= 24) {
        // The username comes from creator_info; without it the "@/video/<id>" form still redirects.
        // TikTok gives a post id only for a public post that passed moderation. Without one (a
        // private post, as every post is before the app review) the link is the account's profile.
        const profile = username ? `https://www.tiktok.com/@${username}` : "";
        return { postId: postId || publishId, url: postId ? `https://www.tiktok.com/@${username}/video/${postId}` : profile };
      }
    }
  }
  throw new Error("TikTok is still processing the video after 5 minutes. Check the TikTok app before retrying, or it may post twice.");
}
