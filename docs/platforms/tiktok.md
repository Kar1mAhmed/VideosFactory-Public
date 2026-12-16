# TikTok — Developer & Policy Reference (for the reels video-publishing factory)

Last verified: 2026-12 (live fetch pass of official developers.tiktok.com / tiktok.com / newsroom.tiktok.com pages; every [official-fetched] value below was read from the page body this pass, not from a search snippet).

Scope: programmatic publishing of 1–5 AI-generated motion-graphics videos per day per account, plus analytics pull. Operator may be Egypt/MENA-based — see §7 for the monetization consequence (short version: Creator Rewards is unavailable; the eligible-country list has 8 entries, all outside MENA).

Legend:
- **[official-fetched]** — value read from an official page body during this pass.
- **[official-snippet]** — official-domain page, but the page is JS-rendered; value confirmed via the official page's search snippet.
- **[unconfirmed]** — could not be confirmed against an official page; best available source given.

Doc dates seen on the official pages this pass: creator_info (Last updated Nov 26, 2026), status fetch (no date, current), token management (Nov 30, 2026), user/info (Nov 25, 2026), video/list + video/query (Nov 26, 2026), app review guidelines (Nov 30, 2026), scopes overview (Nov 30, 2026).

---

## 1. Overview & account prerequisites

- TikTok offers **personal** and **business** account types. Content Posting API works for both, but **Creator Rewards monetization is personal-account-only**; business, organization, and political/government accounts are excluded (see §7) [official-snippet, creator-academy eligibility].
- To connect a creator, the creator must: have a TikTok account, log in through your **Login Kit** OAuth flow, and manually grant the scopes you request. **Users may grant a subset of scopes**; the token then fails on un-granted-scope calls with `scope_not_authorized` [official-fetched, scopes-overview + login-kit-web + endpoint error tables].
- Your app must be registered on TikTok for Developers, have **Login Kit**, **Content Posting API** (with the Direct Post configuration enabled), and **Display API** products added, and the scopes approved [official-fetched, content-posting-api-get-started + display-api-get-started].
- `open_id` is stable per app; `union_id` is stable across all apps under one developer account [official-fetched, get-user-info].
- Unaudited-app quirk (critical): with an unaudited client, all posting-user accounts must be **private at posting time** and posts are `SELF_ONLY` [official-fetched, content-sharing-guidelines].

## 2. App / OAuth setup

### 2.1 Developer console & app creation [official-fetched: getting-started-create-an-app]
- Create a TikTok developer account (email signup); create or join an **organization** (recommended, not required); **Connect an app** under Manage apps.
- Credentials section holds **client key + client secret**.
- App icon: **1024×1024 px, JPEG/JPG/PNG, ≤5 MB**. Name must not reference social brands (e.g. not "TikTok app") and must match the app/website name, not describe the app.
- Platforms: Web/Desktop (requires official website URL), Android (package name, Play Store URL, signature, signing certificate), iOS (App Store URL, Bundle ID).
- **Sandbox mode** exists (restricted test environment, no review needed). First-time review applicants must demo via sandbox.
- Review statuses: `Draft` → `In review` (no changes allowed; can **Recall** back to draft) → `Live` (approved; revisions create a Draft clone, live config keeps serving) or `Not approved` (review comments + suggested actions shown in History; fix and resubmit).
- Apps created **after 2024-09-09** must also verify the Terms of Service URL, Privacy Policy URL, and web/desktop URL. **All apps using the Content Posting API upload URL or Link Sharing URL must verify those URLs regardless of app age.** Verification: signature-file upload via the "URL properties" button, by **domain or URL prefix**.

### 2.2 Audit / approval process in detail [official-fetched: app-review-guidelines + our-guidelines-developer-guidelines]
What to submit:
- **A detailed written explanation of how each product and each scope is used** in your app/website (first-time: every product; revisions: old and new products).
- **At least one demo video** (max 5, ≤50 MB each) of the **complete end-to-end flow**: real UI, user interactions, all selected products and scopes clearly demonstrated. Web apps: the domain shown in the video must match the registered website URL. Mobile: video starts by showing the app being opened. Unused products/scopes must be removed before review or the result is delayed.
- First-time applicants: demo **through the sandbox environment** on the Developer Portal.
- **A fully developed external website** — not a landing or login page — with **visible, active Privacy Policy and Terms of Service links** (no menu-click needed). Ours: `/` is always, signed in or not, the home page (`src/web/features/auth/pages/HomePage.tsx`: what the product is, its features and steps, how posting to TikTok works and what we read, access by invitation, Privacy and Terms in the footer); `/login` and every other address show sign-in. `public/privacy.html` names the TikTok scopes (`user.info.basic`, `video.publish`) and how to remove access. Keep all three true to how the product is used: the audit judges the description against the app.
- Demo accounts and capabilities provided to approvers free of charge if requested (developer guidelines).
- App must be **functioning during review**. Incomplete/beta/test versions are not approved; use Sandbox for those.

Rejection triggers (app review guidelines):
- Name referencing TikTok or other social brands; icon unclear, sensitive, or confusable with a known brand.
- **Apps must not be for private or personal use** and must target a wide audience.
- Listed unacceptable use (content-sharing guidelines, verbatim intent): "A utility tool to help upload contents to the account(s) you or your team manages. ❌" and "An app that copies arbitrary contents from other platforms to TikTok. ❌" — the single most important policy line for this factory; see §9 risk 2.
- Adult content in the app.

Timeline: **"We do not provide an official review timeline or any guarantees for approval… this is a manual process and response times may vary."** Budget weeks and treat it as a hard launch dependency [official-fetched, developer guidelines]. Violations found via auditing or complaints "will likely lead to immediate revocation of your integration and a permanent ban on all future integrations by your account and business entity" [official-fetched].

### 2.3 State of posts before approval [official-fetched, content-sharing-guidelines]
- **All content posted by unaudited clients is restricted to private viewing (`SELF_ONLY`)**. No parameter overrides this.
- **Unaudited clients may allow up to 5 users to post in a 24-hour window, and all those user accounts must be set to private at the time of posting.**
- To later make an unaudited post public: the account owner switches the account to public first, then changes each post's privacy to "Everyone".
- Init is additionally blocked with `unaudited_client_can_only_post_to_private_accounts` (403) if the posting account isn't private.

### 2.4 Client-level caps after approval (audited AND unaudited) [official-fetched, content-sharing-guidelines]
- **Creator cap**: a 24-hour **active-creator cap per API client**, sized from the usage estimate in the audit application form (`reached_active_user_cap` when hit).
- **Posting cap**: a per-creator 24-hour Direct Post limit, "typically around 15 posts per day / creator account", **shared across all API clients**.
- **Watermark rule**: apps must not superimpose brand names, logos, watermarks, promotional branding, links, or promotional text on content shared to TikTok — violation "may also lead to deleted content or disabled accounts".

### 2.5 Login Kit OAuth flow [official-fetched: login-kit-web]
1. Create a CSRF `state` (crypto-random).
2. Redirect to `https://www.tiktok.com/v2/auth/authorize/` (HTTPS only) with query params in `application/x-www-form-urlencoded` form: `client_key`, `scope` (comma-separated), `redirect_uri`, `state`, `response_type=code`, optional `disable_auto_auth` (int: 0 = skip consent page for valid sessions, 1 = always show).
   - Redirect URI rules: **max 10 registered; each <512 chars; absolute, begins with https; static (no parameters); no fragment/#**. Old `https://www.tiktok.com/auth/authorize/` must be migrated to `/v2/auth/authorize/`.
3. User logs in (or signs up) and consents — **can grant a subset of scopes**. Callback carries `code`, `scopes` (granted set), `state`, optional `error`/`error_description` (user not eligible for third-party login).
4. Exchange code: `POST https://open.tiktokapis.com/v2/oauth/token/` with `grant_type=authorization_code`, `client_key`, `client_secret`, `code`, `redirect_uri`; `Content-Type: application/x-www-form-urlencoded` [endpoint confirmed via token-management doc; the sub-pages for Get/Refresh/Revoke return 404 to fetch, so exact body spellings: [unconfirmed], but grant types and endpoint host are standard v2 and referenced by the fetched token-management page].
5. Refresh: same endpoint, `grant_type=refresh_token`.
6. Revoke: `POST https://open.tiktokapis.com/v2/oauth/revoke/`.

### 2.6 Token lifetimes & rotation [official-fetched: oauth-user-access-token-management, "Last updated November 30, 2026"]
| Token | Lifetime | Response field |
|---|---|---|
| Access token | **2 hours** | `expires_in` (seconds) |
| Refresh token | **180 days** | `refresh_expires_in` (seconds) |

- **Refresh token rotation enforced**: "A refresh request will return a different refresh_token from the one you sent. Replace your stored refresh token with the returned value every time you refresh." Continuing to use a replaced refresh token makes later refreshes fail and forces re-authorization. (A third-party report, data365.co, dates the introduction of this wording to a Nov 5, 2026 doc update.)
- Store per user on the server only: access_token, refresh_token, open_id, scope, and both expiry timestamps. Never expose client_secret client-side.
- **Stale-data warning**: the Display API get-started page still shows an example token response with `expires_in: 86400` (24 h) and `refresh_expires_in: 31536000` (365 d). The dedicated, newer token-management doc says 2 h / 180 days. Build against 2 h / 180 d and, better, schedule off the returned `expires_in`/`refresh_expires_in` rather than hard-coding.
- `user/info` has an active **migration plan** noted on its doc page (no detail fetched) — watch that space [official-fetched note, detail unconfirmed].

### 2.7 Scope strings [official-fetched: scopes-overview + endpoint docs]
- `user.info.basic` (default for all Login Kit apps), `user.info.profile`, `user.info.stats` — user info, field-level.
- `video.list` — Display API, own public videos + video query.
- `video.publish` — Direct Post (also creator_info query, status fetch).
- `video.upload` — inbox/draft upload (also status fetch).
- Scope approval alone grants nothing: each user must authorize each scope at consent time and can revoke any time in the TikTok app.

### 2.8 How the dashboard meets the posting UX rules
The send dialog's TikTok panel (`src/web/features/publishing/components/TikTokPostOptions.tsx`, checks in `shared/domain/tiktok-post.ts`) is built to the content-sharing guidelines' required UX, so the app-audit demo video can show it:
- the creator's nickname, username and avatar from `creator_info`, read fresh when the dialog opens; a `creator_info` error (daily cap, ban) is shown and blocks the send;
- privacy as a dropdown of `privacy_level_options` only, **with no default** (the person must pick);
- Comment, Duet and Stitch unticked by default, disabled and labelled when `comment_disabled` / `duet_disabled` / `stitch_disabled`;
- "Disclose commercial content" off by default; when on, Your brand (`brand_organic_toggle`, "Promotional content") and/or Branded content (`brand_content_toggle`, "Paid partnership"); branded content cannot be `SELF_ONLY`;
- the video's length checked against `max_video_post_duration_sec`;
- the declaration "By posting to TikTok, you agree to TikTok's Music Usage Confirmation" (plus the Branded Content Policy when branded content is on) beside the send button;
- after sending, a note that TikTok can take a few minutes to process the video.
No post goes without the person's choices: a TikTok post a Claude session schedules (`schedule_video`), or one sent again, reuses the choices the person made for that video on that channel, and with none it is refused with a link to the send dialog. A post queued without choices before this rule fails at posting without calling TikTok.

## 3. Content Posting API in depth

Base host: `https://open.tiktokapis.com`. Upload host: whatever `upload_url` is returned (host `open-upload.tiktokapis.com` in examples; note the init-response example shows path `/video/…` while the PUT example shows `/upload/…` — a doc inconsistency; **always PUT to the entire returned `upload_url` verbatim, including query params**). All API calls: `Authorization: Bearer {user_access_token}`.

### 3.1 Query creator info — `POST /v2/post/publish/creator_info/query/` [official-fetched, doc dated Nov 26, 2026]
- Scope `video.publish`. **Rate: 20 requests per minute per user access token.**
- **Required before every post** — the UX guidelines make rendering the latest creator info mandatory (nickname display, privacy options, interaction toggles, duration cap).
- Response `data`:
  - `creator_avatar_url` (TTL 2 hours), `creator_username`, `creator_nickname`.
  - `privacy_level_options`: public account → `PUBLIC_TO_EVERYONE`, `MUTUAL_FOLLOW_FRIENDS`, `SELF_ONLY`; private account → `FOLLOWER_OF_CREATOR`, `MUTUAL_FOLLOW_FRIENDS`, `SELF_ONLY`.
  - `comment_disabled`, `duet_disabled`, `stitch_disabled` (booleans; true if the creator's settings block that interaction — your UI must grey these out).
  - `max_video_post_duration_sec` (int32; per-creator duration privilege; example 300).
- Error codes: 200 `ok` **and, intentionally, 200 with** `spam_risk_too_many_posts` (daily API post cap reached), `spam_risk_user_banned_from_posting`, `reached_active_user_cap` (client-level daily quota); 401 `access_token_invalid`, `scope_not_authorized`; 429 `rate_limit_exceeded`; 5xx retry later.

### 3.2 Direct post init — `POST /v2/post/publish/video/init/` [official-fetched]
- Scope `video.publish`. **Rate: 6 requests per minute per user access token.**
- `post_info` (all fields per official table):
  - `privacy_level` (string, required) — enum of the four values above; must match one of the creator's `privacy_level_options` else 403 `privacy_level_option_mismatch`.
  - `title` (string) — the caption. "Hashtags (#) and mentions (@) will be matched, or deliminated by spaces or new lines. The maximum length is 2200 in UTF-16 runes." Omitted → no caption.
  - `disable_duet`, `disable_stitch`, `disable_comment` (bool) — server also forces these when the creator's own settings/private account disable the feature.
  - `video_cover_timestamp_ms` (int32) — invalid/missing → first frame.
  - `brand_content_toggle` (bool) — paid partnership / branded content ("Paid partnership" label).
  - `brand_organic_toggle` (bool) — promoting the creator's own business ("Promotional content" label). (The doc's Required column marks `brand_content_toggle` as true — read as a doc table quirk; treat both as optional booleans, default off. [unconfirmed which is literally required].)
  - **`is_aigc` (bool)** — "Set to true if the video is AI generated content. If set, the video will be labelled with 'Creator labeled as AI-generated' tag in video's description." **This is the AIGC label switch for this pipeline.**
- `source_info`:
  - `source`: `FILE_UPLOAD` or `PULL_FROM_URL`.
  - FILE_UPLOAD: `video_size` (int64 bytes), `chunk_size` (int64), `total_chunk_count` (int64).
  - PULL_FROM_URL: `video_url` (public, on a **verified** domain/URL prefix).
- Response: `publish_id` (≤64 chars; `v_pub_file~…` / `v_pub_url~…`) and, for FILE_UPLOAD, `upload_url` (≤256 chars) **valid 1 hour**.
- Error codes: 400 `invalid_param`; 403 `spam_risk_too_many_posts`, `spam_risk_user_banned_from_posting`, `reached_active_user_cap`, `unaudited_client_can_only_post_to_private_accounts`, `url_ownership_unverified`, `privacy_level_option_mismatch`; 401 `access_token_invalid`, `scope_not_authorized`; 429 `rate_limit_exceeded`; 5xx.

### 3.3 FILE_UPLOAD chunked upload [official-fetched]
- PUT each chunk to the returned `upload_url` (entire URL incl. query params) with headers:
  - `Content-Type`: `video/mp4` | `video/quicktime` | `video/webm`
  - `Content-Length`: byte size of this chunk
  - `Content-Range`: `bytes {FIRST}-{LAST}/{TOTAL}`
- Body: raw chunk bytes. **There is no documented "complete"/finalize endpoint** — docs describe init → PUT chunks → (asynchronous processing begins once the last chunk lands) → poll status. Single-chunk upload (total_chunk_count=1, chunk_size=video_size) is valid and used in the official get-started example [official-fetched; absence of a complete endpoint confirmed against current docs].
- **Chunk size (what the factory does)**: a file up to 64 MB is sent as **one chunk with `chunk_size` = `video_size`**; declaring a smaller `chunk_size` with `total_chunk_count: 1` is refused with `invalid_params` "The chunk size is invalid" (seen live on a 14.8 MB render, 2026-12-13). Bigger files go in 10 MB chunks, `total_chunk_count` = floor(size / chunk), the last chunk taking the remainder (`tiktokChunks` in `src/worker/integrations/tiktok.ts`).
- **Chunk size (docs)**: no official min/max documented. Official examples use 10,000,000 bytes (direct post) and one-chunk-equals-file-size (get-started). Community observation: single-chunk PUTs are reliable up to ~64 MB, split beyond (StackOverflow 79104682) [third-party, unconfirmed].
- Official processing-time guidance (status doc): 512 MB < ½ min; 1 GB ~1 min; **4 GB > 2 min** (also the strongest official signal that 4 GB is the practical max file size).

### 3.4 PULL_FROM_URL flow [official-fetched + content-sharing-guidelines]
- Init with `source_info.source=PULL_FROM_URL` and `video_url`; TikTok downloads it (status `PROCESSING_DOWNLOAD`).
- **If the video is already on your servers, you must use PULL_FROM_URL, not FILE_UPLOAD** (content-sharing guidelines, "Technical Considerations": "If video resources are already on API Clients' servers, do not use FILE_UPLOAD; use PULL_FROM_URL instead."). FILE_UPLOAD is for video on the end user's device.
- Download must complete within a **1-hour timeout** or `video_pull_failed` (retry recommended if the URL is valid and public; check for bandwidth limiting).
- Domain/URL prefix ownership must be verified first (`url_ownership_unverified` otherwise).

### 3.5 Draft (inbox) upload — `POST /v2/post/publish/inbox/video/init/` [official-fetched]
- Scope `video.upload`. **Rate: 6 requests per minute per user access token.**
- Body: `source_info` only (same shape as direct post). No `post_info` — the creator finishes posting in TikTok's own editing flow from an inbox notification; one draft can yield multiple posts. Status `SEND_TO_USER_INBOX`; `PUBLISH_COMPLETE` only when the user actually posts.
- **Cap: at most 5 pending (not yet posted by creator) inbox shares per 24 h per user** — error `spam_risk_too_many_pending_share` (403).
- Photos (direct or draft) use the newer unified `POST /v2/post/publish/content/init/` with `post_mode` (`DIRECT_POST` | `MEDIA_UPLOAD`), `media_type` (`PHOTO`), and photo-specific `source_info` (`photo_images` list of verified URLs, `photo_cover_index`).

### 3.6 Status polling — `POST /v2/post/publish/status/fetch/` [official-fetched]
- Scope `video.upload` and/or `video.publish`. **Rate: 30 requests per minute per user access token.** Body: `{"publish_id": "…"}`.
- Statuses (complete official list): `PROCESSING_UPLOAD` (FILE_UPLOAD only), `PROCESSING_DOWNLOAD` (PULL_FROM_URL only), `SEND_TO_USER_INBOX` (inbox only), `PUBLISH_COMPLETE`, `FAILED`.
- **`PUBLISH_UNDER_REVIEW` is NOT in the current official status enum.** Public posts pass moderation between upload and `PUBLISH_COMPLETE`; `publicaly_available_post_id` (sic — the API field is misspelled) is returned only after a public post clears moderation. Moderation "usually finishes within one minute" but "may take a few hours". Do not code against `PUBLISH_UNDER_REVIEW` [change vs. older drafts].
- Other response fields: `fail_reason`, `uploaded_bytes` (FILE_UPLOAD, 1-indexed), `downloaded_bytes` (PULL_FROM_URL, 1-indexed).
- Errors: 400 `invalid_publish_id`, 400 `token_not_authorized_for_specified_publish_id`, 401 token/scope, 429, 5xx `internal_error`.
- **Webhooks** (configured in the Developer Portal, alternative to polling — the UX guidelines say clients should poll or handle these): `post.publish.failed` (publish_id, reason, publish_type), `post.publish.complete`, `post.publish.inbox_delivered`, `post.publish.publicly_available` (publish_id + post_id; fires only for public posts, incl. later-made-public), `post.publish.no_longer_publicaly_available` (sic).
- **Fail reasons** (full official table with guidance):
  - `file_format_check_failed` (see Video/Photo Restrictions), `duration_check_failed`, `frame_rate_check_failed`, `picture_size_check_failed` → fix the media.
  - `internal` — retryable.
  - `video_pull_failed` / `photo_pull_failed` — 1-hour download timeout or connection error; check public accessibility/bandwidth; retry if URL valid.
  - `publish_cancelled` — developer-initiated cancellation.
  - `auth_removed` — creator removed access mid-flight; **do not retry**.
  - `spam_risk_too_many_posts` — too many posts in 24 h via OpenAPI; "Try to post the videos from the TikTok Mobile App".
  - `spam_risk_user_banned_from_posting` — TnS ban; **do not retry**.
  - `spam_risk_text` — risky/spammy description text; **do not retry**.
  - `spam_risk` — risky publishing request; **do not retry**.

## 4. Technical specs

The dedicated "Video Restrictions" doc page is linked from the official get-started pages but every slug variant returned 404 this pass; the page itself could not be fetched. Table values below are the intersection of multiple independent third parties quoting the official restrictions, plus official adjacent evidence (Content-Types from the fetched upload docs; 4 GB processing-time table; per-creator duration mechanism).

| Spec | Value | Source quality |
|---|---|---|
| Aspect ratio | 9:16 vertical; 1080×1920 recommended | [third-party, consistent] |
| Resolution per side | 360–4096 px (min shortest edge 360) | [third-party echo of official table — unconfirmed at source] |
| Frame rate | 23–60 fps | [third-party echo — unconfirmed at source] |
| File size (API) | **4 GB max** (implied by official processing table up to 4 GB) | [official-adjacent + third-party] |
| Duration | min 3 s [third-party]; max is per-creator via `max_video_post_duration_sec` (commonly 300/600/1800 s) | [mechanism official; 3 s min third-party] |
| Containers | MP4, MOV (video/quicktime), WebM — the three accepted PUT Content-Types | [official-fetched] |
| Codecs | H.264 (recommended), H.265, VP8, VP9 | [third-party echo — unconfirmed at source] |
| Caption (API) | **≤2,200 UTF-16 code units**; hashtags/mentions parsed from title | [official-fetched] |
| Caption (in-app) | up to 4,000 characters when typed in the TikTok app — the 2,200 limit is the API's, not the platform's | [third-party, multiple consistent: recurpost, postboost — unconfirmed at source] |
| Hashtag count | **No documented count cap in the API.** Since ~Aug 2025 the TikTok app shows a "Maximum 5 hashtags" prompt on a 6th tag (soft in-app cap, no Help-Center doc) | [in-app 5-cap: third-party reports; no official page — unconfirmed] |
| Encoding | JSON UTF-8 (`Content-Type: application/json; charset=UTF-8`) | [official-fetched] |
| Photos | JPG/WEBP, ≤20 MB each (no PNG) | [third-party — unconfirmed] |
| Manual fallback (TikTok Studio web) | up to 60 min, 30 GB, MP4/WebM | [third-party] |

**Factory encoding recommendation**: 1080×1920, H.264 MP4, 30 fps, ~2–8 Mbps, ≤100 MB for a 60–90 s render — far inside every confirmed and echoed cap; single-chunk FILE_UPLOAD or a verified-domain URL for PULL_FROM_URL.

## 5. Rate limits

| Limit | Value | Source |
|---|---|---|
| `video/init` (direct post) | 6 req/min per user access token | [official-fetched] |
| `inbox/video/init` (draft) | 6 req/min per user token | [official-fetched] |
| `content/init` (photos) | 6 req/min per user token | [official-fetched] |
| `creator_info/query` | 20 req/min per user token | [official-fetched] |
| `status/fetch` | 30 req/min per user token | [official-fetched] |
| Direct posts per creator per 24 h | **"typically around 15 posts per day / creator account"**, shared across ALL API clients | [official-fetched, content-sharing-guidelines] |
| Active creators per client per 24 h | client-level cap set by audit usage estimate (`reached_active_user_cap`) | [official-fetched] |
| Unaudited client | 5 posting users / 24 h; private accounts; `SELF_ONLY` posts | [official-fetched] |
| Inbox pending drafts | 5 unposted shares / user / 24 h | [official-fetched] |
| Upload URL validity | 1 hour | [official-fetched] |
| PULL_FROM_URL download window | 1 hour | [official-fetched] |
| Display API per-endpoint limits | none published | [unconfirmed — none found] |
| Third-party observed daily-post variance | 15–25 posts/day (client-dependent) | [third-party, getphyllo] |

## 6. AI content policy (AIGC)

All of §6.1 is [official-fetched] from the Community Guidelines "Integrity & Authenticity" page (released August 25, 2026; effective September 24, 2026) unless noted.

- **Labeling rule**: "we require creators to label AI-generated or significantly edited content that shows realistic-looking scenes or people. Unlabeled content may be removed, restricted, or labeled by our team, depending on the harm it could cause." Even labeled, content misleading on matters of public importance or harmful to individuals is not allowed.
- **Enforcement ladder**: removal / restriction / TikTok-applied labeling; plus **For You feed (FYF) ineligibility** for misinformation of moderate harm and for "unoriginal or reused material without anything new".
- **What counts as realistic**: photorealistic synthetic people/scenes and human-sounding synthetic voices trigger the rule; stylized/abstract motion graphics generally do not. No official line-by-line definition exists [interpretation; unconfirmed in precision]. Safe default: label everything AI-generated.
- **Detection (newsroom, fetched)**: creator labeling tools + internal detection models + **C2PA Content Credentials** metadata; "over 1.3 billion videos" labeled to date; testing **invisible watermarks** on AI content made with TikTok tools (e.g. AI Editor Pro) and on uploads carrying C2PA credentials; the label cannot be removed by the uploader. TikTok also embeds C2PA credentials into content made with its own tools, and labels AIGC uploaded from other C2PA-supporting platforms.
- A "Manage topics" AIGC control lets users see less AI-generated content in the FYF — a reach headwind for AIGC-heavy accounts even when fully compliant [official-fetched, newsroom].
- **Unoriginal content**: only post content you created or have rights to; FYF-ineligible if reused without anything new. **Automation**: "We strictly prohibit automation tools, scripts, or other tricks designed to bypass our systems" — bans, restrictions, and enforcement for deceptive accounts; multiple accounts allowed only if not used to deceive.
- **API lever**: `post_info.is_aigc: true` at direct-post init sets the creator-applied label. `video/query` returns `is_aigc` per video so the factory can verify the label landed.

## 7. Monetization — Creator Rewards Program

### 7.1 Thresholds [official-snippet, creator-academy eligibility, cross-checked by ≥4 third parties]
| Requirement | Value |
|---|---|
| Age | 18+ (19+ in South Korea) |
| Followers | ≥10,000 |
| Views | ≥100,000 video views in the last 30 (calendar) days |
| Account | personal, in good standing; business/organization/political-government accounts excluded (political accounts barred from all incentive programs per Community Guidelines [official-fetched]) |
| Country | must **reside in** and have an **account registered in** an eligible country |
| Video length | **over 1 minute** — original, high-quality — to be reward-eligible |

### 7.2 Eligible countries — THE critical fact for an Egypt-based operator [official-snippet + multiple third parties consistent]
**Exactly 8: United States, United Kingdom, Germany, Japan, South Korea, France, Mexico, Brazil.**
- **Egypt is NOT included. No MENA country is included.** An Egypt-based operator/creator cannot enroll, and **views from Egypt (or any non-eligible country) never count as qualified views** for enrolled creators — "A view only counts as qualified if it comes from any of the countries where the Creator Rewards Program is available."
- Consequence: Creator Rewards income for Egypt-based accounts is **$0 by design**. Remaining paths: LIVE gifts, Subscriptions, Series, TikTok Shop (market-limited), TikTok One products, and off-platform brand deals. Product-by-product availability in Egypt: [unconfirmed]. Faking residence in an eligible country violates program terms (rewards depend on "country of residence" per the program terms) and risks the account.

### 7.3 How rewards are calculated
- Rewards accrue on **qualified For You feed views** of >1-min eligible videos. A view is qualified only if from an eligible country. Third parties report accrual starts after the first ~1,000 qualified FYF views [third-party — unconfirmed].
- **RPM** = average gross revenue per 1,000 qualified views, driven by four factors: **originality, play duration, search value, audience engagement** [official-snippet, newsroom + creator-academy RPM article]. The academy article also ties RPM to "watch time, retention rate, completion rate, and search value".
- Rewards = **Standard Reward + Additional Reward** (Additional Reward added spring 2025 to favor high-quality content) [official-snippet].
- Typical RPM figures reported by third parties: ~$0.36–$1.04 per 1,000 qualified views [third-party, unconfirmed].
- **Payout**: redeem on the **15th of each month**, minimum **$50.00 USD**, after completing onboarding incl. **tax information** [official-snippet, creator-academy FAQ]. Rails: PayPal / Hyperwallet per third parties [unconfirmed].
- Disqualification feedback arrives via TikTok Inbox + Creator Rewards dashboard; appeal window **80 days** [official-snippet, video-eligible article].

### 7.4 Content excluded from rewards
- Videos **under 1 minute** — postable, analytics-counted, but $0.
- **Non-original**: "account info or video content is copied from others or has minimal original input or edits" — the highest-risk clause for templated AI motion graphics at 1–5/day.
- Ads, paid promotions, sponsored/branded content.
- Duplicated/reused content (also FYF-ineligible).
- Political/government-adjacent accounts: barred from monetization entirely.
- Broader "content monetization boundaries" (dangerous acts, body image, sexually suggestive, etc.) exist in creator docs; the current full list: [unconfirmed — page not fetchable].

### 7.5 Creator Rewards vs other programs
- **Creator Rewards** (ex-Creator Fund / Creativity Program Beta): FYF qualified views on >1-min original videos; the only RPM-based payout program.
- **LIVE gifts / Subscriptions**: live-stream based; not applicable to automated video posts.
- **Series / TikTok One**: paid content products under separate commercial terms.
- **TikTok Shop**: commerce/affiliate, market-limited.

## 8. Analytics (Display API)

### 8.1 `GET /v2/user/info/` [official-fetched, doc dated Nov 25, 2026; migration plan noted]
- Query param `fields` (comma-separated); field-level scopes: `user.info.basic` → `open_id`, `union_id`, `avatar_url`, `avatar_url_100`, `avatar_large_url`, `display_name`; `user.info.profile` → `bio_description`, `profile_deep_link`, `is_verified`, `username`; `user.info.stats` → **`follower_count`, `following_count`, `likes_count`, `video_count`** (publicly posted videos only).

### 8.2 `POST /v2/video/list/` [official-fetched, doc dated Nov 26, 2026]
- Scope `video.list`; `fields` query param; body: `cursor` (UTC Unix **milliseconds**; pass response cursor to paginate, or a custom timestamp to fetch videos older than it), `max_count` (default 10, **max 20**). Sorted by `create_time` descending. **Only the authorized user's own public videos**; private/deleted excluded.
- Video Object fields (from video/query field list, same object): `id`, `create_time`, `cover_image_url`, `share_url`, `video_description`, `duration`, `height`, `width`, `title`, `embed_html`, `embed_link`, **`like_count`, `comment_count`, `share_count`, `view_count`**, **`is_aigc`**.
- **No 30-day window on any of these fields** — counts are lifetime-to-date per video, fetchable any time the video is public. (No time-window constraint appears anywhere in the fetched docs.)

### 8.3 `POST /v2/video/query/` [official-fetched]
- Refresh up to **20 video_ids** per request by ID; verifies the videos belong to the user; needed to refresh expiring `cover_image_url` TTLs; same field list.

### 8.4 What is NOT available (state explicitly in the metrics model)
- **Comment bodies** — only `comment_count`; no comment-reading endpoint in the Display API.
- **No watch-time / retention / average-watch-time / completion-rate metric exists anywhere in the Display API** — confirmed by the exhaustive field list on video/list + video/query. Retention data exists only inside TikTok Studio's UI (and the Research API, restricted to credentialed non-commercial researchers). TikTok analytics via API = **counts only** (views, likes, comments, shares, followers).
- No follower demographics, no traffic-source split, no per-country view split, no FYF-vs-profile split.
- Reach proxies for the factory: view/like/share/comment deltas per video per poll cycle.

### 8.5 Rate limits & cadence
- None published for Display endpoints [unconfirmed]. The official get-started pattern is a background job refreshing tokens and pulling videos **every 12 hours** [official-fetched].

## 9. Factory-specific risk register (1–5 AI motion-graphics videos/day per account)

| # | Risk | Severity | Mitigation |
|---|---|---|---|
| 1 | **Audit gap**: unaudited app = all posts `SELF_ONLY`, 5 posting users/24 h, private accounts — factory output invisible to the public until approval; no review SLA exists | **Critical** | Submit for audit with an end-to-end demo video (real UI: consent, manual privacy choice with no defaults, interaction toggles, commercial disclosure, AIGC toggle, posted result); demo via sandbox first time; plan weeks of private-mode operation; account-owner flips account + posts public afterwards |
| 2 | **"Utility tool for accounts you manage" is a listed unacceptable use** — an internal-only auto-poster is a rejection/ban profile (revocation + permanent entity ban per developer guidelines) | **Critical** | Build and position a product for independent creators; each connected account authorized by its own owner via Login Kit consent screen; explicit per-post consent in a real UI |
| 3 | **Egypt not monetizable**: no Creator Rewards enrollment for Egypt/MENA; non-qualified views | High (revenue) | Model $0 platform payout for Egypt-based accounts; monetize via brand value/LIVE/Shop where available; only genuine residence in the 8 countries qualifies for rewards |
| 4 | **Under-1-minute videos earn $0** even in eligible countries | High (revenue) | Production brief: ≥61 s for monetization-oriented videos; UI flag: "TikTok — posts, but NOT Creator Rewards eligible" when <61 s |
| 5 | **~15 posts/day/creator cap shared across all clients; 6 init/min; `spam_risk_too_many_posts` is a 200-status error on creator_info** | Medium | Hard per-creator daily counter (cap 15, treat 10 as internal ceiling), ≥10 s spacing between inits, check error body even on HTTP 200 |
| 6 | **`spam_risk_text` / `spam_risk` non-retryable caption failures** | Medium | Caption hygiene: no repeated identical titles, no hashtag stuffing, rotate hooks; on `spam_risk_text` mark failed, rewrite caption, repost later; never auto-retry |
| 7 | **AIGC labeling**: realistic synthetic voice/imagery must be labeled; unlabeled realistic AIGC risks removal/restriction; C2PA metadata is auto-detected and triggers labeling/watermarks | High (compliance) | Default `is_aigc: true` on all AI output; verify with `video/query.is_aigc` post-publish; decide C2PA metadata policy deliberately (TikTok reads it either way) |
| 8 | **Unoriginal-content risk for templated AI motion graphics at volume** — "minimal original input" forfeits rewards AND FYF eligibility | High (reach/revenue) | Vary script, voice, visuals, structure per video; no batch-duplicated captions; track view/engagement trends (no watch-time in API — use deltas as proxies) |
| 9 | **Token lifecycle**: 2 h access tokens, 180 d refresh tokens, rotation invalidates old refresh token; missed rotation = full re-consent | Medium | Schedule refreshes off `expires_in`/`refresh_expires_in`; atomic refresh-token overwrite; alert at T-14 d; ignore the stale 24 h/365 d example in the Display get-started page |
| 10 | **PULL_FROM_URL 1-hour download window + mandatory domain verification** — throttled/signed CDN URLs cause `video_pull_failed` | Medium | Serve from the verified domain, unconstrained bandwidth, long-lived (or unsigned) URLs; retry on `video_pull_failed` after URL check |
| 11 | **Moderation latency**: public `post_id` only after moderation (usually <1 min, sometimes hours); no `PUBLISH_UNDER_REVIEW` status exists | Low | Poll `status/fetch` with backoff (≤30/min); prefer the `post.publish.publicly_available` webhook to capture analytics keys |
| 12 | **Privacy-level mismatch** (`privacy_level_option_mismatch`, 403) when account is private and `PUBLIC_TO_EVERYONE` is sent | Low | Read `creator_info` before every init; map privacy from `privacy_level_options`; unaudited phase: force `SELF_ONLY` |
| 13 | **Account-level posting ban** (`spam_risk_user_banned_from_posting`, non-retryable, sometimes surfaced on HTTP 200) | High | Circuit-breaker per account; halt all posting on this error; human review before resuming |
| 14 | **Spec drift**: per-creator 3–10 min duration caps; `duration/frame_rate/picture_size_check_failed` | Low | Validate against `max_video_post_duration_sec`; standardize 1080×1920@30 fps H.264 MP4; keep ≤4 GB (practically ≤100 MB) |
| 15 | **Automation/deceptive-account enforcement**: Community Guidelines ban tools that bypass systems; AIGC-heavy accounts face "see less AI content" feed controls | High | Post only via the official API with per-creator consent and natural cadence; never create accounts programmatically; diversify content so it survives AIGC feed-tuning |
| 16 | **Inbox-draft path dead-end for automation**: 5-pending-share cap and posts only complete when the creator acts in the TikTok app | Low | Use Direct Post for automation; keep inbox/draft only as a manual fallback |

## 10. Sources

### Official — fetched in full this pass (2026-12)
- https://developers.tiktok.com/doc/content-posting-api-reference-direct-post — init request/response, `is_aigc`, error codes, 6/min, upload PUT headers
- https://developers.tiktok.com/doc/content-posting-api-reference-get-video-status — statuses, fail reasons, webhooks, 30/min, processing times
- https://developers.tiktok.com/doc/content-posting-api-reference-query-creator-info — 20/min, response fields, 200-status spam errors
- https://developers.tiktok.com/doc/content-posting-api-reference-upload-video — inbox init, 5 pending shares, 6/min
- https://developers.tiktok.com/doc/content-posting-api-get-started — direct-post flow, creator info, photo endpoint
- https://developers.tiktok.com/doc/content-posting-api-get-started-upload-content — upload/draft flow, photo init
- https://developers.tiktok.com/docs/en/content-sharing-guidelines — unaudited caps (5 users/24 h, SELF_ONLY, private accounts), ~15 posts/day, intended-use prohibitions, required UX, PULL_FROM_URL mandate, watermark rule
- https://developers.tiktok.com/docs/en/getting-started-create-an-app — app registration, URL verification, review statuses, icon specs
- https://developers.tiktok.com/docs/en/app-review-guidelines — submission criteria, demo video rules, sandbox requirement
- https://developers.tiktok.com/docs/en/our-guidelines-developer-guidelines — no review timeline, maintenance requirements, revocation/ban policy
- https://developers.tiktok.com/docs/en/scopes-overview — scope model, subset grants
- https://developers.tiktok.com/docs/en/login-kit-web — OAuth v2 flow, redirect URI rules, `disable_auto_auth`
- https://developers.tiktok.com/doc/oauth-user-access-token-management — 2 h / 180 d, refresh rotation, storage rules
- https://developers.tiktok.com/doc/tiktok-api-v2-get-user-info — user fields & scopes, migration note
- https://developers.tiktok.com/doc/tiktok-api-v2-video-list — pagination, max 20, cursor semantics
- https://developers.tiktok.com/doc/tiktok-api-v2-video-query — full Video Object field list incl. `is_aigc`, 20 IDs
- https://developers.tiktok.com/docs/en/display-api-get-started — 12 h refresh pattern (and stale 24 h/365 d token example)
- https://www.tiktok.com/community-guidelines/en/integrity-authenticity/ — AIGC labeling rule, enforcement, unoriginal content, automation ban, political-account monetization bar
- https://newsroom.tiktok.com/en-us/more-ways-to-spot-shape-and-understand-ai-generated-content — C2PA, 1.3 B labeled, invisible watermarks, AIGC feed control

### Official — snippet-confirmed (JS-rendered pages)
- https://www.tiktok.com/creator-academy/en/article/eligibility — thresholds, 8-country list
- https://www.tiktok.com/creator-academy/article/monetization-creativity-program-qualified-view — qualified-view country rule
- https://www.tiktok.com/creator-academy/en/article/creator-rewards-program-faq-2 — $50 min, 15th payout, tax onboarding
- https://www.tiktok.com/creator-academy/en/article/RPM-understanding-the-four-key-factors — RPM factors
- https://www.tiktok.com/creator-academy/article/monetization-creativity-program-video-eligible — appeal window, ads excluded
- https://newsroom.tiktok.com/introducing-the-new-creator-rewards-program — four RPM metrics
- https://www.tiktok.com/legal/page/global/tiktok-creator-rewards-program-eea/en — country-of-residence dependency

### Third-party (corroboration only)
- https://www.xconvert.com/blog/best-video-format-for-tiktok — restrictions table echo (360–4096 px, 23–60 fps, 4 GB, codecs)
- https://help.smarterqueue.com/article/640-tiktok-error-unsupported-media-size-see-video-restrictions-and-photo-restrictions — 360 px min edge
- https://stackoverflow.com/questions/79104682 — ~64 MB single-chunk observation
- https://www.getphyllo.com/post/tiktok-api-rate-limits-in-2026-quotas-errors-workarounds — 15–25/day variance
- https://www.lilachbullock.com/how-much-does-tiktok-pay/ — 8-country list cross-check, payout rail
- https://www.recurpost.com/... and https://postboost.co/learn/tiktok-caption-character-limit — 2,200 (API) vs 4,000 (app) caption limits
- https://contentstudio.io/blog/how-to-find-tiktok-hashtags — in-app 5-hashtag prompt
- https://data365.co/news/tiktok-refresh-token-rotation — Nov 5 2026 rotation-doc update
- https://mubert.com/blog/tiktok-creator-rewards-pay-per-1000-views — observed RPM range
- https://fourthwall.com/blog/how-much-does-tiktok-pay — RPM range cross-check

### Known-unreachable this pass
- The dedicated "Video Restrictions" page (linked from both get-started docs; all slug guesses 404) — specs table remains third-party-corroborated.
- The Get/Refresh/Revoke User Access Token reference sub-pages (404) — endpoint URLs/grant types from the token-management doc + Login Kit flow.
- Creator Academy article bodies (JS-rendered).
