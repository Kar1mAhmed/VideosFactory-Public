// YouTube's public thumbnail CDN (i.ytimg.com): the picture of a video, with no key needed.
// The ideas board takes it as the cover of an idea that links to YouTube; Instagram and TikTok
// refuse automated access, so they have nothing like it.

/** The high-quality thumbnail of a YouTube video as JPEG bytes, or null when YouTube does not give one. */
export async function fetchYoutubeThumbnail(youtubeId: string): Promise<{ bytes: ArrayBuffer; contentType: string } | null> {
  try {
    const res = await fetch(`https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`);
    if (!res.ok) return null;
    return { bytes: await res.arrayBuffer(), contentType: "image/jpeg" };
  } catch {
    return null;
  }
}
