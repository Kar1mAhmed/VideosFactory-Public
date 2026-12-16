// A social account as the dashboard sees it: never its tokens, only whether it renews itself.
import type { SocialAccountView, SocialAccountsResponse } from "../../../../shared/contracts/publishing";
import type { SocialAccountRow } from "./social.repo";

export const socialAccountView = (r: SocialAccountRow): SocialAccountView => ({
  id: r.id,
  projectId: r.project_id,
  projectName: r.project_name ?? "",
  platform: r.platform,
  displayName: r.display_name,
  platformAccountId: r.platform_account_id,
  scope: r.scope,
  status: r.status,
  errorMessage: r.error_message,
  connectedAt: r.connected_at,
  connectedBy: r.connected_by ?? "",
  // Renews itself: a refresh token (YouTube, TikTok) or a renewable 60-day token (Instagram).
  canRefresh: Boolean(r.refresh_token_enc) || (r.platform === "instagram" && Boolean(r.token_expires_at)),
  tokenExpiresAt: r.token_expires_at,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

/** GET /api/social-accounts: the accounts and which sign-in buttons can work. */
export const socialAccountsResponse = (o: {
  accounts: SocialAccountRow[];
  googleReady: boolean;
  oauthReady: SocialAccountsResponse["oauthReady"];
}): SocialAccountsResponse => ({
  accounts: o.accounts.map(socialAccountView),
  googleReady: o.googleReady,
  oauthReady: o.oauthReady,
});
