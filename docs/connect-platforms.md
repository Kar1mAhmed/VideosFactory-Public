# Connecting Facebook, Instagram and TikTok

Each project's **Distribution** tab has a **Connect with Facebook / Instagram / TikTok** button. It signs in with the platform and stores a token that renews itself, the same way YouTube works ([connect-youtube.md](connect-youtube.md)).

The button only shows once the platform's developer app is set up and its two secrets are on the Worker. Until then, the tab offers the old "paste a token" form, and the token stops working when it expires.

Redirect URIs below use your dashboard's address, `https://<your-dashboard-host>`. If the address changes, change them on the platform too.

## What you can do before each platform approves the app

| Platform | Before approval | After approval |
|---|---|---|
| Facebook | Only people with a role on the Meta app (admin, developer, tester) can connect their Pages. | Any Page admin. Needs Meta **App Review** for `pages_manage_posts`, `pages_read_engagement`, `pages_show_list`, and **Business Verification**. |
| Instagram | Connected through Facebook: only Pages of people with a role on the Meta app. Must be a professional (Business or Creator) account linked to the Page. | Any professional account. Needs App Review (Advanced Access) and Business Verification. |
| TikTok | Up to 5 accounts a day can post, all posts are **private (only me)**, and the account must be **set to private** when posting. | Public posts. Needs TikTok's **app audit**: a written explanation and a demo video of the full flow. Plan for weeks. |

So for the team's own accounts, everything works now with the app in development mode. Friends' accounts need the approvals.

## Facebook Pages and Instagram (one Meta app, one sign-in)

**Connect with Facebook** adds every Page you pick **and the Instagram professional account linked to each Page** ("Instagram API with Facebook Login"). Instagram then needs no app id of its own and no tester invite. Page tokens do not expire.

1. [developers.facebook.com](https://developers.facebook.com/apps) → **Create app**. Use cases: **Manage everything on your Page** and **Manage messaging & content on Instagram**.
2. **Use cases → Manage Pages → Customize**: add `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `read_insights` (Reel stats) and `business_management` (each shows "Ready for testing").
3. **Use cases → Instagram → Customize → API setup with Facebook login**: add `instagram_basic`, `instagram_content_publish` and `instagram_manage_insights` (Reel stats).
4. Redirect URI. Search the app dashboard for **Valid OAuth Redirect URIs** (under **Facebook Login → Settings**, or **Facebook Login for Business → Settings**) and add:
   `https://<your-dashboard-host>/api/oauth/facebook/callback`
5. **App settings → Basic**: Privacy Policy URL `https://<your-dashboard-host>/privacy`, Terms URL `/terms`. Copy the **App ID** and **App secret**.
   The sign-in asks for every permission above, so add them all before anyone connects: a permission the app has not added makes Facebook show "Invalid Scopes" instead of the sign-in. If the app uses **Facebook Login for Business** (secret `META_CONFIG_ID`), add `read_insights` and `instagram_manage_insights` to that configuration too. Pages connected before these were asked for must be connected again to read stats.
6. **App roles → Roles**: add the people whose Pages you will connect.
7. Each Instagram account must be **Business or Creator** and **linked to its Facebook Page** (Instagram: Settings → Account type; link: Facebook Page settings → Linked accounts → Instagram, or Accounts Center).
8. Secrets (type them into Cloudflare or the prompt; never paste them in a chat):
   ```
   npx wrangler secret put META_APP_ID
   npx wrangler secret put META_APP_SECRET
   ```
   Or in Cloudflare: Workers → videos-factory → Settings → Variables and Secrets.
9. Only if the sign-in screen says **"Invalid Scopes"** or asks for a configuration: the app uses **Facebook Login for Business**. Open **Facebook Login for Business → Configurations → Create**, choose a user access token, tick the permissions above, save, and set its id as `META_CONFIG_ID` (a variable is fine; it is not secret).

When connecting, click **Edit access** on the Meta screen and tick the Pages and Instagram accounts. Every one you can post on is added to the project.

### Instagram with its own login (optional)

If your Meta app offers **API setup with Instagram login**, Instagram can also connect on its own: add the redirect URL `https://<your-dashboard-host>/api/oauth/instagram/callback`, add the account as an **Instagram tester**, and set `INSTAGRAM_APP_ID` and `INSTAGRAM_APP_SECRET` (shown on that page, different from the Meta ones). Its token lasts 60 days and renews itself. Not needed when you connect through Facebook.

## TikTok (TikTok for Developers)

1. [developers.tiktok.com](https://developers.tiktok.com/) → **Manage apps** → **Connect an app**.
2. Add the products **Login Kit** and **Content Posting API**. In Content Posting API, turn on **Direct Post**.
3. Scopes: `user.info.basic` and `video.publish`.
4. Login Kit → **Redirect URI** (Web):
   `https://<your-dashboard-host>/api/oauth/tiktok/callback`
5. Fill in the app details: website `https://<your-dashboard-host>`, Terms `/terms` and Privacy `/privacy`. TikTok may ask you to verify the domain.
6. Copy the **Client key** and **Client secret**:
   ```
   npx wrangler secret put TIKTOK_CLIENT_KEY
   npx wrangler secret put TIKTOK_CLIENT_SECRET
   ```
   Or add them in Cloudflare → Workers → videos-factory → Settings → Variables and secrets, as type **Secret**. While the app is unaudited, use the **Sandbox**'s key and secret (only the sandbox has the products set up). A trailing line break or space from pasting is ignored.
7. While the app is unaudited, add the TikTok accounts under **Sandbox / Target users**, and set each account to **private** in the TikTok app before posting.

Access tokens last 2 hours and are renewed before each post. The refresh token lasts 180 days and is **replaced on every renewal**; the dashboard renews idle accounts weekly so they never lapse.

## After connecting

- Each account shows "✓ Renews its token automatically" (Facebook Pages: no expiry).
- If renewal fails (password changed, access removed), the account turns red with the reason. Click **Reconnect**.
- Stats are read from YouTube, Instagram and Facebook (TikTok's scopes give none). A channel whose read fails shows its error at the top of the Analytics page.
