// Connecting channels: what each platform's sign-in needs, which sign-in connects a platform, and
// the message an admin sends with a connect link.
import type { OAuthProvider, SocialAccountStatus, SocialAccountView } from "../../../../shared/contracts/publishing";
import type { Platform } from "../../../../shared/domain/platforms";

export const PLATFORM_NOTES: Record<Platform, string> = {
  youtube: "Connect with Google: the channel then renews its own token, so posting keeps working. A project can have several channels.",
  tiktok:
    "Connect with TikTok: the token renews itself. Until TikTok approves our app, posts are private (only you can see them) and the account must be set to private.",
  instagram:
    "A professional (Business or Creator) account linked to one of your Facebook Pages: Connect with Facebook adds it together with the Page, and its token does not expire. Until Meta approves our app, only people with a role on the app can connect.",
  facebook:
    "Connect with Facebook: pick the Pages (and their Instagram accounts) to post to; each one you can post on is added. Page tokens do not expire. Until Meta approves our app, only people with a role on the app can connect.",
};

export const ACCOUNT_STATUS_LABEL: Record<SocialAccountStatus, string> = { pending: "Pending", connected: "Connected", error: "Error", revoked: "Revoked" };

/** Which "Connect with …" buttons can work (their secrets are set on the Worker). */
export type OAuthReady = Partial<Record<OAuthProvider, boolean>>;

/**
 * Which sign-in connects this platform, or null when none is set up. Instagram also comes through
 * Facebook (the account linked to each Page), so without Instagram's own app it uses Facebook's.
 * YouTube connects through Google (googleReady), not here.
 */
export function signInFor(platform: Platform, ready: OAuthReady, account?: SocialAccountView): OAuthProvider | null {
  if (platform === "youtube") return null;
  if (platform === "instagram" && (account?.scope.includes("via_facebook") || !ready.instagram)) return ready.facebook ? "facebook" : null;
  return ready[platform] ? platform : null;
}

/** The message an admin sends with a connect link (Egyptian Arabic, then English). */
export const inviteMessage = (url: string, project: string) =>
  `أهلاً! ده رابط تربط بيه قناتك على يوتيوب بمشروع «${project}» عندنا في Videos Factory، عشان الفيديوهات اللي بنوافق عليها تنزل على القناة أوتوماتيك.\n` +
  `افتح الرابط، دوس «سجّل دخول بجوجل» واختار القناة، وعلّم على كل الصلاحيات (خصوصًا «View YouTube Analytics reports» عشان نشوف أرقام الفيديوهات). مش محتاج تفعّل أي حاجة في حسابك. الخطوات كلها في الصفحة، والرابط صالح ٧ أيام:\n${url}\n\n` +
  `Hi! This link connects your YouTube channel to our "${project}" project in Videos Factory, so the videos we approve are uploaded to it automatically. ` +
  `Open it, click "Sign in with Google", pick the channel and tick every permission (especially "View YouTube Analytics reports", so we can see how the videos do). You don't need to enable anything in your own account. The steps are on the page. The link works for 7 days:\n${url}`;

/** A YouTube channel's public page, when its id is a channel id. */
export const channelUrl = (a: SocialAccountView) =>
  a.platform === "youtube" && a.platformAccountId.startsWith("UC") ? `https://www.youtube.com/channel/${a.platformAccountId}` : null;
