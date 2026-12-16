// What a person chooses for one TikTok post, and the checks TikTok's posting rules ask for
// (developers.tiktok.com content-sharing guidelines; docs/platforms/tiktok.md section 2.2).
// The send dialog shows the TikTok account, makes the person pick who can see the post (no
// default), leaves comments, Duet and Stitch off until ticked, and asks about commercial
// content. The worker checks the same choices again before it queues the post.

export const TIKTOK_PRIVACY_LEVELS = ["PUBLIC_TO_EVERYONE", "MUTUAL_FOLLOW_FRIENDS", "FOLLOWER_OF_CREATOR", "SELF_ONLY"] as const;
export type TikTokPrivacyLevel = (typeof TIKTOK_PRIVACY_LEVELS)[number];

export const TIKTOK_PRIVACY_LABELS: Record<TikTokPrivacyLevel, string> = {
  PUBLIC_TO_EVERYONE: "Everyone",
  MUTUAL_FOLLOW_FRIENDS: "Friends",
  FOLLOWER_OF_CREATOR: "Followers",
  SELF_ONLY: "Only me",
};

export const isTikTokPrivacyLevel = (v: unknown): v is TikTokPrivacyLevel => TIKTOK_PRIVACY_LEVELS.includes(v as TikTokPrivacyLevel);

/** One TikTok post's settings. While the person is still choosing, `privacy` may be missing. */
export interface TikTokPostOptions {
  privacy: TikTokPrivacyLevel;
  allowComments: boolean;
  allowDuet: boolean;
  allowStitch: boolean;
  /** "Disclose commercial content" is on: then yourBrand, brandedContent or both. */
  disclose: boolean;
  /** Promotes the creator's own business: TikTok labels it "Promotional content". */
  yourBrand: boolean;
  /** A paid partnership with a brand: TikTok labels it "Paid partnership". */
  brandedContent: boolean;
}

export type TikTokPostDraft = Partial<TikTokPostOptions>;

/** Everything off and no audience chosen: what the dialog starts with. */
export const EMPTY_TIKTOK_DRAFT: TikTokPostDraft = {
  allowComments: false,
  allowDuet: false,
  allowStitch: false,
  disclose: false,
  yourBrand: false,
  brandedContent: false,
};

/** The TikTok account as TikTok reports it right before posting (creator_info). */
export interface TikTokCreator {
  nickname: string;
  username: string;
  avatarUrl: string;
  /** The audiences this account can post to now. */
  privacyOptions: TikTokPrivacyLevel[];
  /** The account has turned these off in TikTok: the dialog greys them out. */
  commentDisabled: boolean;
  duetDisabled: boolean;
  stitchDisabled: boolean;
  /** The longest video this account may post, in seconds. */
  maxDurationSec: number | null;
}

/** Why these settings cannot be posted, in words for the person; null when they can. With the
 *  account's creator info and the video's length, also checks those. */
export function tiktokPostProblem(draft: TikTokPostDraft | undefined, creator?: TikTokCreator | null, durationMs?: number | null): string | null {
  if (!draft?.privacy || !isTikTokPrivacyLevel(draft.privacy)) return "Choose who can see the TikTok post.";
  if (creator && !creator.privacyOptions.includes(draft.privacy))
    return `This TikTok account cannot post to "${TIKTOK_PRIVACY_LABELS[draft.privacy]}". Choose another audience.`;
  if (draft.disclose && !draft.yourBrand && !draft.brandedContent) return 'Commercial content is on: tick "Your brand", "Branded content" or both.';
  if (draft.disclose && draft.brandedContent && draft.privacy === "SELF_ONLY") return 'Branded content cannot be "Only me" on TikTok. Choose another audience.';
  if (creator?.maxDurationSec && durationMs && durationMs / 1000 > creator.maxDurationSec)
    return `The video is ${Math.ceil(durationMs / 1000)} seconds long; this TikTok account can post up to ${creator.maxDurationSec} seconds.`;
  return null;
}

/** The settings from a request or a stored row, with anything that is not a boolean as off.
 *  Null when there is nothing or no valid audience. */
export function parseTikTokPostOptions(raw: unknown): TikTokPostOptions | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (!isTikTokPrivacyLevel(r.privacy)) return null;
  const on = (k: string) => r[k] === true;
  const disclose = on("disclose");
  return {
    privacy: r.privacy,
    allowComments: on("allowComments"),
    allowDuet: on("allowDuet"),
    allowStitch: on("allowStitch"),
    disclose,
    yourBrand: disclose && on("yourBrand"),
    brandedContent: disclose && on("brandedContent"),
  };
}

/** What the commercial-content choice tells the person their post will be labelled. */
export function tiktokCommercialLabel(draft: TikTokPostDraft | undefined): string | null {
  if (!draft?.disclose) return null;
  if (draft.brandedContent) return 'Your video will be labelled "Paid partnership".';
  if (draft.yourBrand) return 'Your video will be labelled "Promotional content".';
  return null;
}
