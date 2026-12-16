// One adapter per platform: checks what the post needs, builds it from the video (its caption
// for that platform, the project's language and category) and hands it to the platform's client
// in integrations/. Uploads stream from R2 and run in the cron (up to 15 minutes of wall time)
// or a "Post now" request, never in waitUntil, which Cloudflare cuts off after ~30 s.
import { captionFor, composeCaption, normalizeCaptions, youtubeCategoryOf, youtubeLanguage } from "../../../../shared/domain/captions";
import type { Platform } from "../../../../shared/domain/platforms";
import { parseTikTokPostOptions } from "../../../../shared/domain/tiktok-post";
import { postFacebookReel, postInstagramReel } from "../../integrations/meta";
import { postTikTokVideo } from "../../integrations/tiktok";
import { uploadYouTubeShort } from "../../integrations/youtube";
import { parseJson } from "../../platform/db";
import type { Env } from "../../platform/env";
import { publicOrigin } from "../../platform/public-origin";
import { storedFileSource } from "../../platform/storage";
import type { VideoRow } from "../media";
import { getProjectRow, normalizeSettings } from "../projects";
import { signLink } from "../settings";
import { aiDisclosure } from "./checks.service";
import type { PublicationRow } from "./publications.repo";
import type { SocialAccountRow } from "./social.repo";

type PlatformAdapter = (env: Env, publication: PublicationRow, account: SocialAccountRow, video: VideoRow) => Promise<{ postId: string; url: string }>;

// The text a platform shows for this video: its own caption, or the video's title and
// description when none was written (shared/domain/captions.ts).
function platformCaption(video: VideoRow, platform: Platform) {
  const captions = normalizeCaptions(parseJson(video.captions_json ?? "{}", {}));
  return composeCaption(platform, captionFor(captions, platform, video));
}

/** Why there is no file to post: not uploaded yet, or removed from storage (then a new render has to be uploaded first). */
const missingFile = (video: VideoRow) =>
  video.file_removed_at
    ? "The video's file was removed from storage. Upload a new render with replace_video_file, then post again."
    : "Video file has not been uploaded yet.";

const videoFile = (env: Env, key: string) => storedFileSource(env, key, "Video file not found in storage.");

// The gate's AI-label decision (checks.service.ts): on for a synthetic human-sounding voice or a
// style marked realistic. Every platform gets it in its own field.
const aiGenerated = async (env: Env, video: VideoRow) => (await aiDisclosure(env, video)).label;

// Docs: docs/platforms/youtube.md. Scope needed: youtube.upload.
const postToYouTube: PlatformAdapter = async (env, publication, account, video) => {
  if (!account.access_token_enc) throw new Error("No access token stored for this YouTube account.");
  if (!video.file_key) throw new Error(missingFile(video));
  const yt = platformCaption(video, "youtube");
  // The project gives the language (for search and auto-captions) and the category.
  const project = await getProjectRow(env, video.project_id);
  return uploadYouTubeShort(
    account.access_token_enc,
    {
      // The YouTube caption, checked against YouTube's limits when it was saved.
      title: yt.title.slice(0, 100),
      description: yt.text,
      tags: yt.tags.length ? yt.tags : ["Shorts"],
      categoryId: youtubeCategoryOf(normalizeSettings(parseJson(project.settings_json, {})).youtubeCategory), // default People & Blogs
      language: youtubeLanguage(project.language),
      privacy: "public",
      syntheticMedia: await aiGenerated(env, video),
    },
    videoFile(env, video.file_key),
  );
};

// Docs: docs/platforms/tiktok.md. Scope needed: video.publish.
const postToTikTok: PlatformAdapter = async (env, publication, account, video) => {
  if (!account.access_token_enc) throw new Error("No access token stored for this TikTok account.");
  if (!video.file_key) throw new Error(missingFile(video));
  // TikTok forbids an app choosing for the person: a post without their choices (queued before
  // they were required) is not sent.
  const options = parseTikTokPostOptions(parseJson(publication.options_json, {}));
  if (!options) throw new Error("No audience was chosen for this TikTok post. Send it again from the dashboard and choose who can see it.");
  return postTikTokVideo(
    account.access_token_enc,
    {
      caption: platformCaption(video, "tiktok").text.slice(0, 2200),
      aiGenerated: await aiGenerated(env, video),
      options,
    },
    videoFile(env, video.file_key),
  );
};

// Docs: docs/platforms/instagram.md. The video must be at a public URL: a signed link to
// the private R2 file, the same HMAC signing as every signed link (platform/signing.ts), on the
// dashboard's public address (PUBLIC_ORIGIN), which Instagram fetches from the internet.
const postToInstagram: PlatformAdapter = async (env, _publication, account, video) => {
  if (!account.access_token_enc) throw new Error("No access token stored for this Instagram account.");
  if (!video.file_key) throw new Error(missingFile(video));
  const igUserId = account.platform_account_id;
  if (!igUserId) throw new Error("Instagram account has no platform account ID set.");
  const origin = publicOrigin(env, "Posting to Instagram");
  return postInstagramReel(account.access_token_enc, {
    igUserId,
    // Connected through a Facebook Page (Facebook Login): Graph API on graph.facebook.com.
    viaFacebook: Boolean(account.scope?.includes("via_facebook")),
    // Under /api/dl/videos/:id, the signed media route.
    videoUrl: await signLink(env, { origin, purpose: "get", id: video.id, minutes: 180, path: "videos" }),
    caption: platformCaption(video, "instagram").text.slice(0, 2200),
    aiGenerated: await aiGenerated(env, video),
  });
};

// Docs: docs/platforms/facebook.md. Reels through rupload.facebook.com.
const postToFacebook: PlatformAdapter = async (env, _publication, account, video) => {
  if (!account.access_token_enc) throw new Error("No access token stored for this Facebook account.");
  if (!video.file_key) throw new Error(missingFile(video));
  const pageId = account.platform_account_id;
  if (!pageId) throw new Error("Facebook account has no Page ID set.");
  const fb = platformCaption(video, "facebook");
  return postFacebookReel(
    account.access_token_enc,
    { pageId, title: fb.title, description: fb.text, aiGenerated: await aiGenerated(env, video) },
    videoFile(env, video.file_key),
  );
};

export const PLATFORM_ADAPTERS: Record<Platform, PlatformAdapter> = {
  youtube: postToYouTube,
  tiktok: postToTikTok,
  instagram: postToInstagram,
  facebook: postToFacebook,
};
