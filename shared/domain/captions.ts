// Per-platform captions for a video: the title, text and hashtags each platform shows.
// Written by Claude when it registers a video, edited by a person in the review screen,
// used by the publishing adapters. One module for the worker and the web app, so the
// limits, the checks and the final text are the same everywhere.
// Limits from docs/platforms (verified 2026-12).
import type { Platform } from "./platforms";

export interface PlatformCaption {
  title: string; // YouTube and Facebook only
  text: string; // description / caption, without the hashtags
  hashtags: string[]; // without "#"
}
export type Captions = Partial<Record<Platform, PlatformCaption>>;

export interface CaptionLimits {
  title: number; // characters; 0 = the platform has no title
  text: number; // see textUnit
  textUnit: "chars" | "bytes"; // YouTube counts the description in UTF-8 bytes
  hashtags: number; // most allowed
  suggestedHashtags: number; // what works; more is allowed but looks like spam
}

export const CAPTION_LIMITS: Record<Platform, CaptionLimits> = {
  // Title 100 characters; description 5,000 bytes (Arabic letters are 2 bytes each);
  // more than 60 hashtags and YouTube ignores all of them; no "<" or ">" anywhere.
  youtube: { title: 100, text: 5000, textUnit: "bytes", hashtags: 15, suggestedHashtags: 3 },
  // Caption 2,200 UTF-16 units (the API's limit; JavaScript string length). The app
  // prompts at more than 5 hashtags.
  tiktok: { title: 0, text: 2200, textUnit: "chars", hashtags: 5, suggestedHashtags: 4 },
  // Caption 2,200 characters. Since December 2025 Instagram takes at most 5 hashtags on a
  // post or Reel (it was 30).
  instagram: { title: 0, text: 2200, textUnit: "chars", hashtags: 5, suggestedHashtags: 3 },
  // No published Reels limit; 2,200 is the general post cap the notes advise staying under.
  facebook: { title: 255, text: 2200, textUnit: "chars", hashtags: 10, suggestedHashtags: 3 },
};

const PLATFORMS: Platform[] = ["youtube", "tiktok", "instagram", "facebook"];

const bytes = (s: string) => new TextEncoder().encode(s).length;
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").trim().slice(0, max) : "");

// "#Cats, dogs  #cats" -> ["Cats", "dogs"]: no "#", no spaces inside, no duplicates.
export function cleanHashtags(v: unknown): string[] {
  const list = Array.isArray(v) ? v : typeof v === "string" ? v.split(/[\s,،]+/) : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    const tag = String(item ?? "")
      .trim()
      .replace(/^#+/, "")
      .replace(/[\s#]+/g, "")
      .slice(0, 60);
    if (!tag || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    out.push(tag);
  }
  return out.slice(0, 60);
}

/** Tidy captions from a person or Claude. Unknown platforms and empty entries are dropped. */
export function normalizeCaptions(input: unknown): Captions {
  const out: Captions = {};
  if (!input || typeof input !== "object") return out;
  for (const p of PLATFORMS) {
    const c = (input as Record<string, unknown>)[p];
    if (!c || typeof c !== "object") continue;
    const src = c as Record<string, unknown>;
    const caption: PlatformCaption = {
      title: CAPTION_LIMITS[p].title ? clean(src.title, 500) : "",
      text: clean(src.text ?? src.description ?? src.caption, 12000),
      hashtags: cleanHashtags(src.hashtags),
    };
    if (caption.title || caption.text || caption.hashtags.length) out[p] = caption;
  }
  return out;
}

/** The final strings sent to the platform: the text, then the hashtags on their own line. */
export function composeCaption(platform: Platform, c: PlatformCaption): { title: string; text: string; tags: string[] } {
  const tags = c.hashtags.map((t) => `#${t}`);
  const text = [c.text, tags.join(" ")].filter(Boolean).join("\n\n");
  return { title: c.title, text, tags: c.hashtags };
}

/** What a platform gets when no caption was written for it: the video's title and description. */
export function fallbackCaption(platform: Platform, video: { title: string; description: string }): PlatformCaption {
  return {
    title: CAPTION_LIMITS[platform].title ? video.title : "",
    text: CAPTION_LIMITS[platform].title ? video.description : [video.title, video.description].filter(Boolean).join("\n\n"),
    hashtags: platform === "youtube" ? ["Shorts"] : [],
  };
}

export const captionFor = (captions: Captions, platform: Platform, video: { title: string; description: string }) =>
  captions[platform] ?? fallbackCaption(platform, video);

/** The length the platform counts, for the counters in the review screen. */
export function captionLength(platform: Platform, c: PlatformCaption): { title: number; text: number } {
  const final = composeCaption(platform, c);
  return { title: [...final.title].length, text: CAPTION_LIMITS[platform].textUnit === "bytes" ? bytes(final.text) : final.text.length };
}

/** Problems that stop a post (errors) and things worth a look (warnings). */
export function captionProblems(platform: Platform, c: PlatformCaption): { errors: string[]; warnings: string[] } {
  const lim = CAPTION_LIMITS[platform];
  const len = captionLength(platform, c);
  const errors: string[] = [];
  const warnings: string[] = [];
  const unit = lim.textUnit === "bytes" ? "bytes (Arabic letters count 2)" : "characters";
  if (lim.title && !c.title.trim()) errors.push("The title is empty.");
  if (lim.title && len.title > lim.title) errors.push(`The title is ${len.title} characters; the limit is ${lim.title}.`);
  if (len.text > lim.text) errors.push(`The text with hashtags is ${len.text} ${unit}; the limit is ${lim.text}.`);
  if (c.hashtags.length > lim.hashtags) errors.push(`${c.hashtags.length} hashtags; at most ${lim.hashtags} here.`);
  else if (c.hashtags.length > lim.suggestedHashtags) warnings.push(`${c.hashtags.length} hashtags; ${lim.suggestedHashtags} or fewer usually works better.`);
  if (platform === "youtube" && /[<>]/.test(c.title + c.text)) errors.push('YouTube does not allow "<" or ">" in the title or description.');
  if (platform === "youtube" && !c.hashtags.some((t) => t.toLowerCase() === "shorts")) warnings.push("Add #Shorts so YouTube files it as a Short.");
  if (!c.text.trim() && !c.hashtags.length && !lim.title) warnings.push("The caption is empty.");
  return { errors, warnings };
}

/** The skill with the full writing guidance (seed/skills/platform-captions.md). */
export const CAPTION_SKILL = "platform-captions";

/** The rule Claude follows when it writes captions (tool descriptions and the brief). */
export const CAPTION_RULE =
  "Write captions for every platform the project posts to, in the project's language, with `captions` on add_video or update_video: " +
  "`{ youtube: {title, text, hashtags}, tiktok: {text, hashtags}, instagram: {text, hashtags}, facebook: {title, text, hashtags} }` (hashtags without #). " +
  "A video cannot go to review without a caption for each platform the project has an account on (all four while it has none yet). " +
  "Each platform gets its own text, written for how people find and watch there; never paste the script, and never the same text on every platform. " +
  "YouTube: a searchable title of at most 100 characters that names the subject (the hook, not clickbait), a first description line that repeats the search words in other wording, 1-3 sentences, then 3 hashtags including Shorts; the description is counted in UTF-8 bytes, 5,000 at most, so Arabic text fits about half as many letters; no < or >. " +
  "TikTok: one or two short lines with the words people would search, that make them watch to the end, 3-4 hashtags (2,200 characters). " +
  "Instagram: a first line that works alone (the rest is folded after about 125 characters) with the search words in it, then 1-2 lines, 3 hashtags (5 at most since December 2025). " +
  "Facebook: a short title and 1-2 sentences, up to 3 hashtags. " +
  "Use the channel name from Channel identity, never the project name. Mix broad and specific hashtags, and vary them between videos: identical captions read as spam. " +
  `How to write each one well is in the skill \`${CAPTION_SKILL}\` (Titles and captions). A person reviews and may edit them before posting.`;

/** YouTube categories that fit the factory's channels (videoCategories ids). */
export const YOUTUBE_CATEGORIES: { id: string; label: string }[] = [
  { id: "22", label: "People & Blogs" },
  { id: "27", label: "Education" },
  { id: "15", label: "Pets & Animals" },
  { id: "24", label: "Entertainment" },
  { id: "28", label: "Science & Technology" },
  { id: "1", label: "Film & Animation" },
  { id: "23", label: "Comedy" },
  { id: "19", label: "Travel & Events" },
  { id: "26", label: "Howto & Style" },
  { id: "17", label: "Sports" },
  { id: "25", label: "News & Politics" },
  { id: "10", label: "Music" },
  { id: "20", label: "Gaming" },
];
export const DEFAULT_YOUTUBE_CATEGORY = "22";
export const youtubeCategoryOf = (v: unknown): string => (YOUTUBE_CATEGORIES.some((c) => c.id === v) ? (v as string) : DEFAULT_YOUTUBE_CATEGORY);

/** The project's language as YouTube's defaultLanguage / defaultAudioLanguage ("ar-EG" -> "ar"). */
export const youtubeLanguage = (language: string) => (language || "en").split(/[-_]/)[0].toLowerCase().slice(0, 8);

/** The platforms, of those a project posts to, that have no caption yet. */
export const missingCaptions = (captions: Captions, platforms: Platform[]) => platforms.filter((p) => !captions[p]);
