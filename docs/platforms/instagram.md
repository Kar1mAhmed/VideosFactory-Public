# Instagram (Reels) — Developer & Policy Reference

Last verified: December 2026 (official Meta documentation pages fetched directly from `developers.facebook.com`; third-party items labeled individually).
API version at time of verification: **v27.0** (host: `graph.instagram.com` for Instagram Login, `graph.facebook.com` + `rupload.facebook.com` for Facebook/Unified Login surfaces).

---

## 1. Overview & account prerequisites

**Account requirement.** Only **Instagram professional accounts** (Business or Creator) can be managed through the Instagram Platform APIs. Personal accounts cannot be published to or queried for insights via the API. The old Instagram Basic Display API was shut down on December 4, 2024 and is no longer a factor. (Verified 2026-12, official: Instagram Platform overview and content-publishing guide.)

**API surfaces.** There are now **three** surfaces (not two):

| Surface | Login | Requires Facebook Page? | Host | Recommended by Meta? |
|---|---|---|---|---|
| **Instagram API with Unified Login** | Facebook Login for Business (user may log in with either Instagram or Facebook credentials) | No | `graph.facebook.com` + `rupload.facebook.com` | **Yes — "recommended setup for new integrations"** |
| **Instagram API with Instagram Login** | Business Login for Instagram | No | `graph.instagram.com` | Legacy but fully supported |
| **Instagram API with Facebook Login** (formerly "Instagram Graph API") | Facebook Login for Business | Yes (IG account must be linked to a Facebook Page) | `graph.facebook.com` + `rupload.facebook.com` | Legacy, most features, most permissions |

(Verified 2026-12, official: `developers.facebook.com/documentation/instagram-platform` landing page.)

**Which fits our case (Reels factory publishing + analytics, accounts we own or manage):**
- We do not need a Facebook Page for our own accounts → **Instagram Login or Unified Login** surfaces suffice; Unified Login is Meta's recommendation for new integrations and supports resumable upload (`rupload.facebook.com`), which is the only way to push a video file directly from our own infrastructure instead of a public URL.
- If we later want **crosspost analytics** (`crossposted_views`, `facebook_views` metrics) and **`total_views`/`total_likes`/`total_comments`** (aggregate metrics including boosted/ad interactions), those are documented for Facebook Login and Unified Login surfaces; `total_*` media metrics are documented "available for Instagram API with Facebook Login only" (media insights page) while the Unified surface also advertises graph.facebook.com hosting — treat `total_*` availability on Unified Login as [unconfirmed] until tested.
- With Instagram Login, the scopes are `instagram_business_basic`, `instagram_business_content_publish`, `instagram_business_manage_insights` (insights permission confirmed on the insights reference requirements tables). Facebook-Login surface uses `instagram_basic`, `instagram_content_publish`, `instagram_manage_insights`, `pages_read_engagement`.

**App review / access levels.**
- **Standard Access** (no App Review required): app serves only Instagram professional accounts you **own or manage** and that are added to the app in the App Dashboard. This is the correct mode for the factory's own accounts.
- **Advanced Access** (App Review required): needed the moment the app serves accounts you do not own/manage (i.e., a true Tech Provider). App Review requires: app loadable and testable externally, visible login button per brand guidelines, step-by-step use-case description, at least one successful API call per requested permission, screencasts, privacy policy URL, app icon, and business email. **Business Verification is required for Advanced Access** (Meta developer docs: "Business Verification is required to get Advanced Access").
- An app can use either Facebook Login **or** Instagram Login, **not both**.

(Verified 2026-12, official: `documentation/instagram-platform/app-review`, `documentation/development/graph-api/overview/access-levels`.)

---

## 2. OAuth setup (Instagram Login / Business Login flow)

Full official flow (verified 2026-12, official: `documentation/instagram-platform/instagram-api-with-instagram-login/business-login`):

1. **Authorize**: `GET https://www.instagram.com/oauth/authorize?client_id=<IG_APP_ID>&redirect_uri=<URI>&response_type=code&scope=instagram_business_basic,instagram_business_content_publish,instagram_business_manage_insights&state=<csrf>`. Redirect URI must exactly match one registered in App Dashboard. Authorization code is valid for **1 hour**, single use.
2. **Exchange code** → short-lived token: `POST https://api.instagram.com/oauth/access_token` with `client_id`, `client_secret`, `grant_type=authorization_code`, `redirect_uri`, `code`. Returns `access_token`, `user_id` (Instagram App-scoped ID), granted permissions.
   - Short-lived token lifetime: **~1 hour** [unconfirmed; current page no longer states a number, legacy Instagram docs said 1 hour — plan around minutes, not hours].
3. **Long-lived token (60 days)**: `GET https://graph.instagram.com/access_token?grant_type=ig_exchange_token&client_secret=<SECRET>&access_token=<SHORT_LIVED>`. Must be done server-side (uses app secret). Response includes `expires_in` (e.g. `5183944` s ≈ 60 days).
4. **Refresh**: `GET https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=<LONG_LIVED>`. Conditions: token is **at least 24 hours old**, still valid, and user has granted `instagram_business_basic`. Refreshed token is valid **60 days from the refresh date**. A token not refreshed within 60 days expires permanently and the user must re-authenticate.

**Token types summary:**

| Token | Lifetime | Refreshable |
|---|---|---|
| Authorization code | 1 hour, single use | — |
| Short-lived Instagram User token | ~1 hour [unconfirmed exact] | Exchange for long-lived |
| Long-lived Instagram User token | 60 days | Yes, via `refresh_access_token` (min 24 h old) |
| (Facebook-Login surface) Page / System User tokens | Varies; Page tokens inherit from user token, can be long-lived (~60 days) and extended; Unified Login uses Business Integration System User tokens | Yes, via Graph API refresh |

**Operational rule for the factory:** refresh every long-lived token on a schedule (e.g. weekly, well inside 60 days); alert when a token is < 10 days from expiry; store encrypted.

---

## 3. Publishing API in depth (container flow)

Verified 2026-12, official: `documentation/instagram-platform/content-publishing` and `documentation/instagram-platform/instagram-graph-api/reference/ig-user/media`.

### Step flow

1. **Create container**: `POST /{ig-user-id}/media` with `media_type=REELS`, `video_url=<PUBLIC_URL>`, `caption`, optional `cover_url`, `thumb_offset`, `share_to_feed`, `audio_name`, `user_tags`, `location_id`, `collaborators`, `trial_params`, `is_ai_generated`, `branded_content_sponsor_ids`/`is_paid_partnership` (Facebook-Login surface only for the partnership label). Returns `{ "id": "<CONTAINER_ID>" }`.
   - `upload_type=resumable` variant returns also a `uri` on `rupload.facebook.com` for direct binary upload (Facebook Login / Unified Login surfaces only) — `POST https://rupload.facebook.com/ig-api-upload/v27.0/<CONTAINER_ID>` with headers `Authorization: OAuth <token>`, `offset`, `file_size` and the file as binary body, **or** header `file_url: <URL>` to have Meta pull the file.
2. **Poll status**: `GET /{container-id}?fields=status_code` → `IN_PROGRESS` | `FINISHED` | `ERROR` | `EXPIRED` | `PUBLISHED`. Official recommendation: **query once per minute, no more than 5 minutes**. Containers expire after 24 hours if unpublished.
3. **Publish**: `POST /{ig-user-id}/media_publish` with `creation_id=<CONTAINER_ID>`. Returns `{ "id": "<MEDIA_ID>" }`. The 24-hour quota is enforced **on this endpoint**.

A published reel returns `media_type=VIDEO`; check `media_product_type=REELS` to confirm it is a reel.

### `video_url` public-URL constraints

- The URL must be on a **publicly accessible server** at creation time — Meta cURLs the file itself. Docs "strongly recommended" HTTP IETF-standard / US-ASCII-only URLs or the request fails. HTTPS is required in practice for reliable fetch (docs don't literally mandate the scheme; treat HTTPS as mandatory for our pipeline) [scheme wording unconfirmed, public reachability confirmed].
- Reel file limits (standard URL path): **300 MB max**, duration 3 s – 15 min (see specs below). Resumable upload path (`rupload`) is the escape hatch for larger/unreliable transfers, plus it avoids public hosting entirely.

### Caption limits

- **2,200 characters**, **max 5 hashtags** (30 until December 2025, when Instagram cut it to 5 for posts and Reels), **max 20 @-mentions**. Caption not supported on carousel children. Mentions generate notifications on publish.

### Rate limits (publishing)

- The current content-publishing guide states: "Instagram accounts are limited to **100 API-published posts within a 24-hour moving period**. Carousels count as a single post." However, the same page's carousel section says "Accounts are limited to **50** published posts within a 24-hour period", and the `content_publishing_limit` reference states `quota_total` is "currently **50**" with `quota_duration` 86400 s. **The docs contradict themselves; treat 50 as the conservative, enforced number and always read the live value:**
  - `GET /{ig-user-id}/content_publishing_limit?fields=quota_usage,config&since=<ts>` → `{ quota_usage: n, config: { quota_total: 50, quota_duration: 86400 } }`.
- Separate limit: **400 container creations per 24 h** per account (from the `media` reference Limitations).
- Our volume (1–5 posts/day) is far below both limits.

### Trial Reels

`trial_params={"graduation_strategy":"MANUAL"|"SS_PERFORMANCE"}` on the container creates a trial reel (shown to non-followers only); `SS_PERFORMANCE` auto-graduates it to a normal reel if it performs well.

### Crossposting to Facebook

- **There is no `crosspost` field on the IG media container.** Crossposting Instagram Reels to a Facebook Page is configured in the Instagram app (Settings → Account/Sharing to other apps) or Business Suite, not through the publishing API. The API surface for crossposting is **read-only analytics**: the media insights metrics `crossposted_views` and `facebook_views` exist for reels and "throw if the media is not shared to Facebook". To publish a Facebook Reel programmatically you would use the separate Facebook Reels publishing endpoints on the Page, outside this Instagram flow. [Verified 2026-12: no crosspost parameter exists in the official container reference; community sources confirm API-scheduled FB reels do not crosspost.]

### Other container parameters worth noting

- `alt_text`: images only (up to 1000 chars) — **"Reels and stories are not supported."** So we cannot set alt text on API-published reels.
- `share_to_feed` (reels): whether the reel may also appear in Feed; the docs warn neither value guarantees Reels-tab eligibility.
- `cover_url`: public JPEG (≤8 MB, sRGB, recommended 9:16; non-9:16 is center-cropped to 9:16 for the reel and to 1:1 for the feed share). `cover_url` overrides `thumb_offset`.

### AI label via API — YES, there is a field

**`is_ai_generated=true`** on the container creation call provides Meta's self-disclosure of AI usage in the post. Works on both Instagram-Login and Facebook-Login surfaces; for carousels set it only on the carousel container (setting on children is an error). This is the programmatic equivalent of tapping "Made with AI" in the app. (Verified 2026-12, official content-publishing guide, "AI Content" section.)

---

## 4. Technical specs for Reels (official values)

From the official `POST /{ig-user-id}/media` reference, "Reel Specifications" (verified 2026-12):

| Spec | Value |
|---|---|
| Container | MOV or **MP4** (MPEG-4 Part 14), **no edit lists, moov atom at front** (faststart) |
| Video codec | **HEVC or H.264**, progressive scan, closed GOP, 4:2:0 chroma subsampling |
| Frame rate | **23–60 FPS** |
| Max horizontal pixels (columns) | **1920** (for 9:16 that means width ≤ 1920; production target 1080×1920) |
| Aspect ratio | accepted 0.01:1–10:1; **recommended 9:16** to avoid cropping/blank space |
| Video bitrate | **VBR, 25 Mbps max** |
| Audio codec | **AAC**, ≤ 48 kHz sample rate, 1–2 channels (mono/stereo), **128 kbps audio bitrate** |
| Duration | **3 s min, 15 min max (API container)** |
| File size | **300 MB max** (standard `video_url` path) |

**In-app vs API duration.** The Instagram app's Reels limit is **3 minutes** (raised from 90 s on **January 2025**, announced by Adam Mosseri; confirmed by The Verge and others). The publishing API's container spec still documents a **15-minute maximum**. Practically: reels between 3 and 15 min can be created via the API, but how the product surfaces them (e.g., distribution in the Reels tab vs. longer-video surfaces) is not guaranteed by the docs; `share_to_feed`'s warning that the algorithm may not place a reel in the Reels tab applies. **Production target: 3 s to 3 min, 9:16, 1080×1920, H.264 + AAC, ≤25 Mbps, ≤300 MB.**

**Cover photo spec:** JPEG, ≤ 8 MB, sRGB, recommended 9:16 (center-cropped otherwise; 1:1 crop used for the Feed share). Supplied via `cover_url` (public URL) or chosen via `thumb_offset` (ms offset into the video, default 0).

**Image posts (context):** JPEG only, ≤ 8 MB, aspect 4:5–1.91:1, width 320–1440.

**Story video (context):** MP4/MOV, ≤ 100 MB, 3–60 s.

---

## 5. Rate limits & app review (summary of confirmed numbers)

- Publishing quota: **50 (docs also say 100 — see §3)** published containers per rolling 24 h per account; check live via `GET /{ig-user-id}/content_publishing_limit`.
- Container creation: **400 / 24 h** per account.
- Container lifetime: 24 h before expiry.
- Status polling: 1/minute, ≤ 5 minutes recommended.
- Metrics data can lag up to **48 h**; media insights stored up to **2 years**.
- App Review: required only for Advanced Access (serving accounts you don't own/manage). Requires business verification, screencasts, one successful API call per permission, privacy policy. Permissions to request: `instagram_business_content_publish` (+ `instagram_business_basic`), `instagram_business_manage_insights` on the Instagram-Login surface; `instagram_content_publish`, `instagram_basic`, `instagram_manage_insights`, `pages_read_engagement` on the Facebook-Login surface.
- Page Publishing Authorization (PPA): if the account's linked Page requires PPA, publishing fails until the user completes it in the Facebook app (only relevant on Page-linked setups). 2FA on the Page propagates to publishing requests too.
- Graph API-level throttling: Meta also enforces generic platform rate limits (BUC-level; not Instagram-specific numbers published) [unconfirmed values; our volume is trivially low].

---

## 6. AI content policy (verified December 2026)

**The December 2, 2026 enforcement is real and confirmed by multiple independent outlets + Meta's creators blog.**

- **Rule:** Realistic AI-generated content (photorealistic images, realistic-looking video, realistic-sounding audio) posted **without an AI label** is **ineligible for recommendations** (Explore, Reels feed, suggested content) on Instagram and Facebook as of **December 2, 2026**. The post stays visible to followers; it just stops being distributed to new audiences.
- **What counts as realistic:** the test is whether "someone could reasonably mistake AI-generated content for a real photo, video, or audio recording." Content with only minor AI edits and clearly stylized material (cartoons, animation, motion graphics) does **not** require a label.
- **Profile-level escalation:** repeatedly posting unlabeled realistic AI content can make the **entire profile** ineligible for recommendations; labeling the affected posts can restore eligibility. Creators are notified when a post or profile becomes ineligible; status is visible in account settings.
- **The label itself is neutral:** Meta states labeled content gets normal distribution; the penalty is only for realistic AI content that lacks the label. There is now also a **review request** option for wrongly flagged content (successful review restores eligibility without a label). Pre-publish AI notices appear in the Instagram/Edits apps when the file carries AI signals, and a "camera capture" label marks confirmed camera-origin media (absence of it is not proof of AI).
- **How to self-label a Reel via the API:** yes — **`is_ai_generated=true` on the container** (§3). This is the only API field; there is no separate granularity (no per-asset or per-track labeling, no "AI voice only" option) [unconfirmed whether Meta exposes any finer-grained disclosure via API; the single boolean is all that is documented].
- **C2PA handling:** Instagram detects AI content via creator self-disclosure and industry metadata signals (**C2PA and IPTC**). Files exported from AI tools (including many video generators and the Edits app) may carry these credentials and get auto-labeled or trigger the pre-publish notice even if we didn't set `is_ai_generated`. Our render pipeline must therefore either (a) intentionally embed C2PA credentials, or (b) know that stripping them does not exempt realistic content from the labeling obligation — the obligation is on the creator regardless of signals, and detection is acknowledged by Meta to be incomplete in both directions.
- **Our classification:** motion-graphics/animated Reels → no label needed. Realistic AI voiceover (ElevenLabs-style Arabic TTS) on otherwise stylized video → audio is covered by the rule; realistic-sounding synthetic voice is the textbook label case. Policy: **set `is_ai_generated=true` on any reel using synthetic voiceover or photorealistic AI imagery; leave false for pure motion graphics.**
- Sources: official announcement on Instagram/Facebook creators blogs (Dec 2, 2026), reported by The Verge, Variety, The Next Web, Unite.AI, Dataconomy, mlq.ai, adigitalboom (all consistent). [The creators-blog URL itself was not directly fetched; details triangulated across the above — marked reliable but second-hand.]

---

## 7. Monetization (facts)

- **There is no per-view pay for Instagram Reels**, in any country. Instagram's paying tools are: **Bonuses, Gifts (in Reels), Subscriptions, Badges (Live only)**.
- **Bonuses are invite-only and limited-time.** The Reels performance bonus has required ~5M reels views in the previous 3 consecutive calendar months where tested (US, South Korea, Japan for the holiday bonus); photo/carousel bonus from ~500K views/month. Payout is by Meta invitation through the Professional Dashboard, not an application. (Third-party roundups: monetag.com, flowgent.ai, faceless.so, 2026-12; consistent across sources.)
- **Egypt:** Egypt is **not** named in Meta's announced country lists for Instagram Gifts, Bonuses, or brand-matching hub. Gifts ≈ 33–45 named regions (incl. Turkey and Georgia, not Egypt). Instagram Subscriptions rolled out to an additional ~35 countries, not publicly enumerated — check the Professional Dashboard for the account-level truth. (Lilach Bullock analysis, 2026-12, third-party; DataReportal: 21.7M Instagram users in Egypt, late 2025.)
- **Facebook Content Monetization (the real Egypt-relevant route):** Meta's help center lists **Egypt among eligible countries** and **Arabic among supported languages** for Facebook Content Monetization (performance pay on public content, incl. crossposted Reels). Invite-only; crossposting from an Instagram account you own to a Facebook Page you manage is allowed by its rules (content crossposted by a Page you don't own is excluded).
- **Facebook Subscriptions:** Egypt is not among the ~37 listed countries → effectively unavailable.
- **Monetization eligibility pattern (Instagram tools, where documented):** professional account, 18+, policy-clean, minimum audience (Gifts: 5,000 followers; Subscriptions historically 10K [unconfirmed for 2026]); all surfaced via the account's Professional Dashboard, never via API. There is no API to query or apply for monetization status.
- **Realistic path to revenue for an Egypt/Arabic-market reel factory:** (1) brand deals/affiliate — paid in EGP or foreign currency, negotiated directly, no Meta involvement; (2) Facebook Content Monetization via crossposted Arabic Reels if invited; (3) Subscriptions only if/when the country list expands. Instagram for us is a **reach and brand-deal platform**, not a revenue platform.

---

## 8. Analytics (Insights)

Verified 2026-12, official references (media insights + account insights).

### `GET /{ig-media-id}/insights` — per-media metrics available on REELS

`views` (plays; metric "in development"), `reach` (estimated), `likes`, `comments`, `shares`, `saved`, `total_interactions` (likes+saves+comments+shares, net of un-likes/unsaves/deleted comments; "in development"), `ig_reels_avg_watch_time`, `ig_reels_video_view_total_time`, `reels_skip_rate` (skips within first 3 s / initial views), `reposts`, `crossposted_views` (throws if not shared to Facebook), `facebook_views` (throws if not shared), and Facebook-Login-only aggregate `total_views`, `total_likes`, `total_comments` (include promoted/boosted/ad engagement, and crossposted Facebook counts where applicable).

- **The metric is `views`, not `plays`** — `plays`/`impressions` were deprecated (media `impressions` deprecated for media created after July 2, 2024; account `impressions` deprecated for v22.0+ and all versions from April 21, 2025).
- Period is forced to `lifetime` for media insights. Breakdowns: `action_type` (with `profile_activity`), `story_navigation_action_type` (stories).
- **Organic vs `total_`:** `comments`, `likes`, `views`, `total_interactions` count **organic only**; `total_likes`/`total_comments`/`total_views` aggregate across all surfaces including ads and Facebook (Facebook-Login surface only). Crossposted Facebook counts may be included in totals "if that post is accessible by the session user".
- **Availability windows:** media metrics stored **up to 2 years**; data may be delayed up to **48 h**; story metrics expire after 24 h (subscribe to the `story_insights` webhook); story metrics with < 5 viewers return error `#10`; `online_followers` (account) only last 30 days; empty dataset (not 0) returned when a metric doesn't exist.
- Album/carousel-child media: **no insights at all**.

### `GET /{ig-user-id}/insights` — account metrics

Interaction metrics (period `day`, metric_type `total_value` or `time_series`): `accounts_engaged` (estimated), `views` (breakdowns `follower_type`, `media_product_type`), `reach` (breakdowns `media_product_type`, `follow_type`), `likes`, `comments`, `saves`, `shares`, `reposts`, `total_interactions`, `replies`, `follows_and_unfollows`, `profile_links_taps` (breakdown `contact_button_type`), `impressions` (deprecated). Demographic metrics: `follower_demographics`, `engaged_audience_demographics` (period `lifetime`, timeframe `this_week`/`this_month`/`last_30_days`...; breakdowns `age`, `city`, `country`, `gender`; top 45 only; hidden if < 100 followers/engagements).

- `follower_count`/`online_followers` unavailable under 100 followers.
- Demographic timeframes `last_14/30/90_days`, `prev_month` dropped from v20.0 — use `this_week`/`this_month`.

Required permissions: `instagram_business_manage_insights` (Instagram Login) or `instagram_manage_insights` + `pages_read_engagement` (Facebook Login). Host per surface as in §1. Insights webhooks not supported on the Instagram-Login surface.

### Recommended pull for the factory
Per reel, after ~72 h: `metric=views,reach,likes,comments,shares,saved,total_interactions,ig_reels_avg_watch_time,ig_reels_video_view_total_time`. Daily per account: `metric=views,reach,accounts_engaged,total_interactions,follows_and_unfollows&period=day&metric_type=total_value`. Store raw; compute CTR-equivalents and skip-rate trends ourselves.

---

## 9. Factory-specific risk register (1–5 AI motion-graphics Reels/day/account)

| # | Risk | Severity | Notes & mitigation |
|---|---|---|---|
| 1 | **Public-URL hosting.** `video_url` must be publicly fetchable at container creation; private R2 bucket will fail. | High | Generate short-lived signed R2 URLs (expiry ≥ 2 h, one-off per publish) or better: use **resumable upload** (`upload_type=resumable`, `rupload.facebook.com`) to push bytes directly — removes public hosting entirely (Facebook/Unified Login surfaces only). |
| 2 | **AI label non-compliance.** Realistic synthetic Arabic voiceover without label → post and then profile pulled from recommendations (Dec 2, 2026 rule). | High | Default `is_ai_generated=true` whenever TTS/realistic imagery is used; track classification per asset in the pipeline; monitor account recommendation-status notices. Motion graphics only → label not required. |
| 3 | **C2PA surprise labels.** Exporters may embed AI credentials; Meta reads C2PA/IPTC. | Medium | Decide pipeline policy: either embed deliberately (consistent with label) or strip during render; never rely on stripping to avoid the obligation. Test one file through a test account. |
| 4 | **Token expiry.** 60-day long-lived tokens; missed refresh = full re-auth (manual, per account). | High for uptime | Weekly automated `refresh_access_token` (token ≥ 24 h old); expiry telemetry; re-auth runbook. |
| 5 | **Automation bans / platform policy.** Fully automated posting is allowed via the official API for accounts you own, but aggressive cadence, engagement automation, or scraping outside the API violates Meta's terms and risks account restriction. | Medium | Stay 100% inside the official API, 1–5 posts/day, no comment/reply automation beyond documented endpoints, natural posting times, warm up new accounts gradually. |
| 6 | **Rate limits.** 50 (or 100 — contradictory docs) publishes/24 h and 400 containers/24 h. | Low for us | Read `content_publishing_limit` before each publish; scheduler quota counter. |
| 7 | **Container EXPIRED / ERROR.** Publish must occur within 24 h; transcode can ERROR. | Medium | Poll `status_code` 1/min ≤ 5 min; on ERROR re-create container with a fresh URL; on timeout schedule retry with backoff; alert on repeated ERROR (often bad moov atom / edit lists / codec issue — enforce ffmpeg faststart flags in render). |
| 8 | **New-account cold start / distribution.** New accounts get minimal recommendation reach regardless of API quality; `share_to_feed` does not guarantee Reels-tab placement. | Medium | Warm-up period (manual posts, follows, bio), realistic reach expectations; consider `trial_params` trial reels to test non-follower performance. |
| 9 | **Insights data gaps.** Up to 48 h delay; some metrics "in development"/estimated; stories < 5 viewers error. | Low | Pull reel metrics ≥ 72 h post-publish; treat `reach` as estimated; never alert on fresh 0s. |
| 10 | **App Review / business verification** if scope ever extends beyond owned accounts. | Low now | Keep Standard Access while self-serving; only pursue Advanced Access + Business Verification when onboarding external clients. |
| 11 | **Page-linked account complications** (PPA, 2FA) if using the Facebook-Login surface. | Low | Prefer Instagram/Unified Login surfaces (no Page dependency). |
| 12 | **Copyright/ownership of generated audio.** AI music/voice is a policy grey zone (audio covered by labeling rule; rights separate). | Medium | Use licensed or self-owned TTS voices; keep license records per track; note ~24% of AI tracks carry rights-holder claims per Mubert data (third-party). |
| 13 | **Country/monetization mismatch (Egypt).** No direct Instagram payouts; revenue depends on brand deals and invite-only Facebook Content Monetization. | Business risk | Build a media kit with reach/save analytics from our own Insights pulls; enable crossposting to a managed Facebook Page to qualify for FB performance pay. |

---

## 10. Sources

**Official (Meta / developers.facebook.com, fetched December 2026):**
1. https://developers.facebook.com/docs/instagram-platform — surface overview (Unified/Instagram/Facebook Login)
2. https://developers.facebook.com/docs/instagram-platform/content-publishing — publishing guide, rate limit text, `is_ai_generated`, partnership label, status codes, trial reels
3. https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media — container params, caption limits, **Reel Specifications**, cover photo spec, 400-containers limit, resumable upload
4. https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/content_publishing_limit — quota_total 50 / 86400 s
5. https://developers.facebook.com/documentation/instagram-platform/reference/instagram-media/insights — media metrics, windows, organic vs total_
6. https://developers.facebook.com/documentation/instagram-platform/api-reference/instagram-user/insights — account metrics, deprecations, follower thresholds
7. https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/business-login — OAuth flow, 60-day token, refresh rules
8. https://developers.facebook.com/documentation/instagram-platform/reference/refresh_access_token — refresh endpoint
9. https://developers.facebook.com/documentation/instagram-platform/app-review — review scenarios and requirements
10. https://developers.facebook.com/documentation/development/graph-api/overview/access-levels — business verification for Advanced Access
11. https://developers.facebook.com/documentation/instagram-platform/llms.txt — documentation index (v27.0 latest)
12. https://creators.instagram.com/bonuses and https://creators.instagram.com/blog/giving-more-creators-around-the-world-ways-to-earn-money — bonuses invite-only, holiday bonus mechanics

**Third-party (news/analysis, December 2026 unless noted):**
13. https://www.theverge.com/tech/1048699/instagram-unlabeled-ai-content-recommendations-blocked — Dec 2, 2026 policy
14. https://www.unite.ai/instagram-limits-recommendations-for-unlabeled-realistic-ai-content/ — enforcement/appeal detail
15. https://mubert.com/blog/instagram-ai-label-realistic-content-recommendations — realistic test, C2PA/IPTC, timeline
16. https://www.theverge.com/2025/1/18/24346567/instagram-announces-reels-3-minute-video-posts — 3-minute Reels (Jan 2025)
17. https://www.lilachbullock.com/how-much-does-instagram-pay-in-egypt/ — Egypt monetization availability, FB Content Monetization incl. Egypt
18. https://monetag.com/blog/instagram-monetization-requirements/ , https://flowgent.ai/blog/how-many-views-to-get-paid-on-instagram-reels , https://faceless.so/blog/monetize-instagram-reels-transform-clips-into-cash — bonus thresholds, no per-view pay
19. https://www.lilachbullock.com/instagram-monetization-tools/ — country-list availability per tool
20. Stack Overflow threads on Reels crossposting via API (78395174) — no API crosspost path

---

## Contradictions & unconfirmed values (explicit)

- **Publishing quota: 50 vs 100 posts/24 h** — the same official page states both (100 in the Rate Limit section, 50 in the carousel section and the endpoint reference). Treat 50 as enforced, read live values.
- Short-lived Instagram token exact lifetime (~1 h) — not restated in current docs [unconfirmed].
- HTTPS literal requirement for `video_url` — reachability is confirmed mandated; scheme wording is not [unconfirmed, assume HTTPS].
- `total_*` metrics on the Unified Login surface — documented for Facebook Login; Unified availability untested [unconfirmed].
- Whether > 3-minute API-created reels get normal Reels distribution — docs allow 15 min containers but do not promise Reels-tab placement [unconfirmed].
- Subscriptions follower threshold and any API surface for monetization status — not published / does not exist [unconfirmed].
