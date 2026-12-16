// Meta: posting a Reel to Instagram (Graph API container flow) and to a Facebook Page (Video
// API, rupload.facebook.com). Plain functions: the access token, the post and the file in, the
// post id and link out; Meta's error text is kept in the thrown message. Sign-in and token
// renewal: platform-auth.ts. Docs: docs/platforms/instagram.md, docs/platforms/facebook.md.
import type { FileSource } from "../platform/storage";

const timeout = (ms = 30_000) => AbortSignal.timeout(ms);

const GRAPH = "https://graph.facebook.com/v21.0";

interface MetaErrorBody {
  error?: { message?: string; code?: unknown; error_subcode?: unknown };
}

/** " [code 190, subcode 463]" when Meta gave a code the text shown does not hold already; the publisher reads it (publications.rules.ts). */
function codeNote(error: MetaErrorBody["error"], shown = ""): string {
  if (typeof error?.code !== "number" || shown.includes(`"code":${error.code}`)) return "";
  return ` [code ${error.code}${typeof error.error_subcode === "number" ? `, subcode ${error.error_subcode}` : ""}]`;
}

// Meta's error as a message: the status and the start of its body, plus its error code when the
// cut dropped it (190 is a dead token, 4 or 32 a rate limit: very different for the channel).
async function metaError(what: string, res: Response): Promise<Error> {
  const body = await res.text();
  const shown = body.slice(0, 300);
  let data: MetaErrorBody = {};
  try {
    data = JSON.parse(body) as MetaErrorBody;
  } catch {
    // Not JSON: the text is all there is.
  }
  return new Error(`${what} failed (${res.status}): ${shown}${codeNote(data.error, shown)}`);
}

interface InstagramReel {
  igUserId: string;
  /** Connected through a Facebook Page (Facebook Login): post on graph.facebook.com with the Page token. */
  viaFacebook: boolean;
  /** Instagram fetches the video itself, so it must be at a public URL. */
  videoUrl: string;
  caption: string;
  aiGenerated: boolean;
}

export async function postInstagramReel(accessToken: string, reel: InstagramReel): Promise<{ postId: string; url: string }> {
  // Connected with Instagram Login or a pasted token: graph.instagram.com.
  const host = reel.viaFacebook ? GRAPH : "https://graph.instagram.com/v21.0";

  // 1. Create the container.
  const containerRes = await fetch(`${host}/${reel.igUserId}/media`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      media_type: "REELS",
      video_url: reel.videoUrl,
      caption: reel.caption,
      is_ai_generated: reel.aiGenerated,
      access_token: accessToken,
    }),
    signal: timeout(),
  });
  if (!containerRes.ok) throw await metaError("Instagram container", containerRes);
  const containerData = (await containerRes.json()) as { id?: string } & MetaErrorBody;
  if (containerData.error?.message) throw new Error(`Instagram container error: ${containerData.error.message}${codeNote(containerData.error)}`);
  const containerId = containerData.id;
  if (!containerId) throw new Error("Instagram did not return a container id.");

  // 2. Poll until FINISHED.
  await waitForContainer(host, containerId, accessToken);

  // 3. Publish.
  const publishRes = await fetch(`${host}/${reel.igUserId}/media_publish`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ creation_id: containerId, access_token: accessToken }),
    signal: timeout(),
  });
  if (!publishRes.ok) throw await metaError("Instagram publish", publishRes);
  const publishData = (await publishRes.json()) as { id?: string } & MetaErrorBody;
  if (publishData.error?.message) throw new Error(`Instagram publish error: ${publishData.error.message}${codeNote(publishData.error)}`);
  const mediaId = publishData.id ?? "";
  // The media id is not the code in instagram.com/p/<code>: ask for the real link.
  const link = await fetch(`${host}/${mediaId}?fields=permalink&access_token=${encodeURIComponent(accessToken)}`, { signal: timeout() })
    .then((r) => (r.ok ? (r.json() as Promise<{ permalink?: string }>) : null))
    .catch(() => null);
  return { postId: mediaId, url: link?.permalink ?? "" };
}

// Checks every 5 seconds for 5 minutes; goes on to publishing after that even when it never
// read FINISHED (publishing then says what is wrong).
async function waitForContainer(host: string, containerId: string, accessToken: string): Promise<void> {
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    const pollRes = await fetch(`${host}/${containerId}?fields=status_code&access_token=${encodeURIComponent(accessToken)}`, { signal: timeout() });
    if (!pollRes.ok) continue;
    const pollData = (await pollRes.json()) as { status_code?: string };
    if (pollData.status_code === "FINISHED") return;
    if (pollData.status_code === "ERROR") throw new Error("Instagram container processing failed.");
  }
}

interface FacebookReel {
  pageId: string;
  title: string;
  description: string;
  aiGenerated: boolean;
}

// Facebook's processing state of a Reel (facebook.md section 3.2, status object).
interface FacebookStatus {
  status?: {
    video_status?: string;
    processing_phase?: { status?: string; errors?: { message?: string }[] };
    publishing_phase?: { status?: string; publish_status?: string; errors?: { message?: string }[] };
  };
  permalink_url?: string;
}

export async function postFacebookReel(accessToken: string, reel: FacebookReel, file: FileSource): Promise<{ postId: string; url: string }> {
  // 1. Start the upload session.
  const startRes = await fetch(`${GRAPH}/${reel.pageId}/video_reels`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ upload_phase: "start", access_token: accessToken }),
    signal: timeout(),
  });
  if (!startRes.ok) throw await metaError("Facebook Reels start", startRes);
  const startData = (await startRes.json()) as { video_id?: string } & MetaErrorBody;
  if (startData.error?.message) throw new Error(`Facebook start error: ${startData.error.message}${codeNote(startData.error)}`);
  const fbVideoId = startData.video_id;
  if (!fbVideoId) throw new Error("Facebook did not return a video_id.");

  // 2. Stream the bytes to rupload.facebook.com. POST to the versioned path (facebook.md
  //    section 3.2): PUT or a path without the version answers 404.
  const stream = await file.stream();
  const uploadRes = await fetch(`https://rupload.facebook.com/video-upload/v21.0/${fbVideoId}`, {
    method: "POST",
    headers: {
      Authorization: `OAuth ${accessToken}`,
      offset: "0",
      file_size: String(stream.size),
      "Content-Type": "application/octet-stream",
      "Content-Length": String(stream.size),
    },
    body: stream.body,
    signal: timeout(300_000),
  });
  if (!uploadRes.ok) throw await metaError("Facebook upload", uploadRes);

  // 3. Finish and publish.
  const finishRes = await fetch(`${GRAPH}/${reel.pageId}/video_reels`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      upload_phase: "finish",
      video_id: fbVideoId,
      video_state: "PUBLISHED",
      title: reel.title,
      description: reel.description,
      is_ai_generated: reel.aiGenerated,
      access_token: accessToken,
    }),
    signal: timeout(),
  });
  if (!finishRes.ok) throw await metaError("Facebook finish", finishRes);

  // 4. "finish" only queues the Reel: Facebook processes it afterwards, and the link
  //    works only once it is published.
  return waitForReel(fbVideoId, accessToken);
}

// Checks every 5 seconds for 5 minutes until the Reel is published, and reports a
// processing error with Facebook's reason.
async function waitForReel(fbVideoId: string, accessToken: string): Promise<{ postId: string; url: string }> {
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    const res = await fetch(`${GRAPH}/${fbVideoId}?fields=status,permalink_url&access_token=${encodeURIComponent(accessToken)}`, { signal: timeout() }).catch(
      () => null,
    );
    if (!res?.ok) continue;
    const data = (await res.json()) as FacebookStatus;
    const st = data.status;
    const errors = [...(st?.processing_phase?.errors ?? []), ...(st?.publishing_phase?.errors ?? [])].map((e) => e.message).filter(Boolean);
    if (
      st?.video_status === "error" ||
      st?.video_status === "upload_failed" ||
      st?.processing_phase?.status === "error" ||
      st?.publishing_phase?.status === "error"
    ) {
      throw new Error(`Facebook could not process the Reel: ${errors.join("; ") || st?.video_status || "unknown error"}`);
    }
    if (st?.publishing_phase?.status === "complete" || st?.publishing_phase?.publish_status === "published") {
      const link = data.permalink_url
        ? data.permalink_url.startsWith("http")
          ? data.permalink_url
          : `https://www.facebook.com${data.permalink_url}`
        : `https://www.facebook.com/reel/${fbVideoId}`;
      return { postId: fbVideoId, url: link };
    }
  }
  throw new Error(
    `Facebook is still processing the Reel after 5 minutes (video ${fbVideoId}). Check the Page in Meta Business Suite before retrying, or it may post twice.`,
  );
}
