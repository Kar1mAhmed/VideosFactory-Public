# Facebook (Reels & video posts on Pages) — developer & policy reference

Last verified: 2026-12 (all facts below fetched directly from the cited pages unless marked **[unconfirmed]**; Graph API current version referenced by Meta docs: **v27.0**).

Audience: the Reels Factory — a system that programmatically publishes 1–5 AI-generated motion-graphics Reels per day per Page, possibly operated from Egypt / Arabic-speaking markets, and pulls analytics.

---

## 1. Overview & account prerequisites

- Publishing via the Graph API is **only possible to Facebook Pages**. Personal profiles are not supported. The Reels Publishing guide states the limitation explicitly: "You can only publish Reels to Facebook Pages." (verified 2026-12, Reels Publishing API guide)
- The app user (the human who authorizes the app via Facebook Login) must be able to perform the **`CREATE_CONTENT` task** on the target Page (publishing guide); the Video API overview alternatively accepts admin-equivalent tasks or an Admin role granted via Business Manager. Insights require the **`ANALYZE` task** (Insights guide).
- Required permissions, granted via Facebook Login (both guides, Video API overview):
  - `pages_show_list`
  - `pages_read_engagement`
  - `pages_manage_posts`
- **All permissions require App Review** (Video API overview, "Requirements → App Review"). Permissions reference adds:
  - **Business Verification is required for all apps requesting Advanced Access.**
  - Data-handling questions may be required, plus an annual **Data Use Checkup**.
  - Requesting unneeded permissions is a common App Review rejection reason; request only the three permissions above.
  - If the app does not use a permission for 90 days, the app user must re-grant it.
- Reels metrics become available automatically once the app already holds the appropriate permission access levels — no separate App Review for insights (Meta developer blog, "Introducing Reels metrics to the video insights API", 2022-12-15).
- Token/permission chain in practice: Page access token requested from an app user with `CREATE_CONTENT` on the Page → app has `pages_manage_posts` (advanced access) → publish works against any Page the operator admins.

## 2. OAuth setup & token hierarchy

Token types (official "Access Tokens for Meta Technologies" doc, verified 2026-12):

| Type | Purpose | Lifetime |
| --- | --- | --- |
| App access token | Read/modify app settings; server-to-server via app secret | Non-expiring (app-bound) |
| Client token | App identification on native/desktop | Non-expiring, not secret |
| User access token | Act on behalf of a person (Facebook Login) | Short-lived ~1–2 h; long-lived ~60 days |
| Page access token | Read/write Page data | Short-lived by default; **long-lived Page tokens have no expiration date** |
| System User access token | Programmatic/automated actions on Pages/Ad objects without re-authentication | Non-time-expiring (Business Manager) |

Getting a durable Page token (verified 2026-12, "Long-lived access tokens" guide):

1. User logs in (Facebook Login) → short-lived user token (~1–2 h).
2. Exchange for a long-lived **User** token, server-side:
   `GET https://graph.facebook.com/{v}/oauth/access_token?grant_type=fb_exchange_token&client_id={app-id}&client_secret={app-secret}&fb_exchange_token={short-lived-user-token}`
   → long-lived user token, ~60 days (`expires_in` ≈ 5,183,944 s in the docs example). You **cannot** exchange an expired token; the user must re-login.
3. Get the Page token:
   `GET https://graph.facebook.com/{v}/{app-scoped-user-id}/accounts?access_token={long-lived-user-token}`
   → per-Page `access_token` plus the Page's `tasks` array (look for `CREATE_CONTENT`, `ANALYZE`, `MANAGE`). **Long-lived Page access tokens derived from a long-lived user token do not have an expiration date** — they are invalidated only by events such as the user losing their Page role, password change, or app secret rotation (debugging-and-error-handling doc).

Refresh behavior: SDK-driven tokens refresh once per day if the person uses the app; a long-lived user token expires after ~60 days of inactivity. Page tokens, once obtained, don't need time-based refresh — but plan a re-login runbook for the 60-day user-token death and for involuntary invalidations. Store tokens as variable-length strings (Meta changes token length over time). Use `GET /debug_token` (or the Access Token Tool) to inspect `data_valid_until`, scopes, and `tasks`.

Recommended for a headless factory: a **System User** in Business Manager (Business settings → System Users → create Admin or Employee system user → assign the app and the Page as assets → Generate token). System User tokens do not expire on a timer and don't depend on a human's login. **[unconfirmed: whether pages_manage_posts publishing works identically with a system-user token — the Pages API docs say system users can perform automated actions on Pages; validate once in production. Third-party (bundle.social) reports this works.]**

## 3. Publishing API in depth

### 3.1 Hosts — the critical detail

- **All Graph API calls, including the Reels upload-session start and the publish call, go to `graph.facebook.com`.** (Reels Publishing guide, repeated per step)
- **The actual video bytes for Reels go to `rupload.facebook.com`**, with `Authorization: OAuth {page_access_token}` and `offset`/`file_size` headers, `application/octet-stream` body. This is stated verbatim in the official guide: "calls to upload videos for reels use rupload.facebook.com." (verified 2026-12 — this resolves the earlier [unconfirmed] third-party report; the bundle.social report was correct)
- **`graph-video.facebook.com` is deprecated** for video uploads; the Video API overview carries an explicit warning to use `graph.facebook.com`. Note: the "Publish with the Video API" guide still shows a `graph-video.facebook.com/v27.0/{PAGE_ID}/videos` example for regular videos — the overview's deprecation warning is the authoritative statement; treat graph-video as legacy. (verified 2026-12)

### 3.2 Reels: `POST /{page_id}/video_reels` (three phases)

**Phase 1 — start upload session** (`graph.facebook.com`):
```
POST /v27.0/{page_id}/video_reels
{ "upload_phase": "start", "access_token": "{page_token}" }
→ { "video_id": "...", "upload_url": "https://rupload.facebook.com/video-upload/{video_id}" }
```

**Phase 2 — upload bytes** (`rupload.facebook.com`):
```
POST https://rupload.facebook.com/video-upload/v27.0/{video_id}
Headers: Authorization: OAuth {page_token}
         offset: 0
         file_size: {bytes}
Body: raw MP4 (application/octet-stream)
→ { "success": true }
```
- Hosted-file alternative: header `file_url: https://cdn/...mp4` instead of a body. Host must allow the `facebookexternalhit/1.1` user agent (robots.txt-restricted hosts are rejected). **fbcdn URLs are rejected** — use crossposting to reuse a video across Pages.
- Interrupted upload: `GET /v27.0/{video_id}?fields=status` on graph returns `status.uploading_phase.bytes_transfered`, which becomes the new `offset` header. Errors: `OffsetInvalidError` (bad offset), `PartialRequestError` (body length ≠ file_size), `ProcessingFailedError` (re-init the session).
- Status object: `uploading_phase`, `processing_phase`, `publishing_phase` (with `publish_status`: draft/error/published/scheduled and `publish_time`), overall `video_status`: error / expired / processing / ready / uploading / upload_failed / upload_complete. Processing errors surface here, e.g. "Resolution too low. Video must have a minimum resolution of 540p."

**Phase 3 — publish** (`graph.facebook.com`):
```
POST /v27.0/{page_id}/video_reels
  ?video_id={id}
  &upload_phase=finish
  &video_state=PUBLISHED        (or DRAFT / SCHEDULED)
  &description=... #hashtags
  &title=...
  &scheduled_publish_time={unix ts}
  &is_ai_generated=true
  &place={place_id}
→ { "success": true }
```

Publish fields (from the Page Video Reels reference, v27.0):

| Field | Notes |
| --- | --- |
| `video_id` | required |
| `upload_phase` | enum {START, FINISH}, required |
| `video_state` | enum {DRAFT, PUBLISHED, SCHEDULED}, required |
| `description` | UTF-8, supports emoji + hashtags |
| `title` | UTF-8, supports emoji |
| `scheduled_publish_time` | **Reels CAN be scheduled**: must be > 10 minutes from now and within 29 days; requires `video_state=SCHEDULED` |
| `is_ai_generated` | boolean — **the AI self-label API field** (see §6) |
| `place` | Page ID with a valid location (find via Pages Search API, `location` field) |
| `feed_targeting` / `targeting` | geo/age/locale targeting objects (countries, regions, cities, zips, locales, age_min ≥ 13, genders, interests, education, relationship_statuses) |

**Scheduling a Reel is confirmed**: `video_state=SCHEDULED` + `scheduled_publish_time` (>10 min ahead, <29 days out). Meta also advises the app itself enforce the publish-rate cap when offering scheduling (see §5).

- **Privacy**: "Publishing to a Page has implicit public scope, and only the 'Public' option should be available." The `privacy` parameter maps to the app-user-facing audience selector; for Pages it is effectively always Public.
- **Description/caption limits**: the docs give no numeric character cap for Reels `description`/`title` (only "UTF-8 string"). **[unconfirmed — no published limit in the official guide; keep descriptions well under ~2,200 chars (the general Facebook post cap) and test]**.
- **Cover/thumbnail**: handled through the Video node's `thumbnails` edge — "Add a custom cover photo for your reel" links to `graph-api/reference/video/thumbnails#Creating`. Reels-specific cover options are otherwise limited; the docs' customization pointers are thumbnails, music, and music recommendations.
- **Collaborators**: `POST /{video_id}/collaborators` with `target_id` (collaborating Page ID; New Pages Experience → delegate Page ID). Max **10 invitations per Page per 24 h**. Accepting auto-publishes the reel on the collaborator's Page.
- **List reels**: `GET /v27.0/{page_id}/video_reels` (supports `since`/`until`: today/yesterday, epoch, or `yyyy-mm-dd`; until must be after since).
- **Copyright check**: `GET /{video_id}?fields=copyright_check_information` (needs `pages_read_engagement`); returns matches with TRACK/BLOCK actions by territory, matched segments (audio). Takes a couple of minutes post-upload. Owner-only.
- **Webhooks**: Page webhooks `feed` and `videos` fields give publishing-status/viewer-interaction notifications (no notifications for `secret`/`no_story` uploads).

### 3.3 Regular video posts: `POST /{page_id}/videos`

- Upload the file first via the **Resumable Upload API** (generic, graph.facebook.com):
  1. `POST /{app_id}/uploads?file_name&file_length&file_type=video/mp4&access_token={user_token}` → `id: upload:{SESSION_ID}`
  2. `POST /v27.0/upload:{SESSION_ID}` with headers `Authorization: OAuth {user_token}`, `file_offset: 0`, raw file body → `{ "h": "2:..." }` (file handle)
  3. Resume: `GET /upload:{SESSION_ID}` returns current `file_offset`.
  Valid MIME types: `application/pdf`, `image/jpeg`, `image/jpg`, `image/png`, `video/mp4`. (Note: this generic session uses a **User** access token, not the Page token.)
- Publish: `POST /{PAGE_ID}/videos` with `access_token` (Page token), `title`, `description`, `fbuploader_video_file_chunk={file handle}`. The guide's example URL still shows the deprecated `graph-video` host — use `graph.facebook.com` per the overview.
- The `videos` edge on a Page is the correct route for long-form video posts (Reels' 3–90 s constraint doesn't apply there).

### 3.4 Crossposting

- "You can only crosspost Reels to Facebook Pages" (limitation in the Reels guide) — i.e., Reel crossposting targets other Pages you administer, without re-uploading; fbcdn-hosted files are rejected in upload, so crossposting is the official multi-Page mechanism (Video API overview + Reels guide pointer to the crossposting guide: developers.facebook.com/documentation/video-api/guides/crossposting).
- Each crossposted copy has its own `<VIDEO_ID>` per Page (Insights guide limitation).
- **Instagram → Facebook Reels crossposting**: the Instagram Content Publishing API (used for publishing Reels to Instagram Business accounts) explicitly states "Reels and stories are not supported" for its media-publish flow (Instagram content-publishing docs, verified 2026-12) — that statement concerns publishing *to Instagram*. Crossposting an Instagram reel so it also appears on a Facebook Page is configured in the Instagram app's Advanced Settings (cross-post to Facebook), not via the Graph API. **[unconfirmed — no Graph API field to trigger IG→FB reel crosspost on publish; Meta routes this through app settings]**

## 4. Technical specs (Reels, official table, verified 2026-12)

| Property | Spec |
| --- | --- |
| File type | .mp4 (recommended) |
| Aspect ratio | 9:16 |
| Resolution | 1080×1920 recommended; **minimum 540×960** |
| Frame rate | 24–60 fps, fixed |
| Duration | **3–90 seconds**; a Reel published as a Page story ≤ 60 s |
| Video codec | H.264 or H.265 (VP9 and AV1 also supported) |
| Chroma subsampling | 4:2:0 |
| GOP | Closed, 2–5 s |
| Scan | Progressive |
| Audio | AAC Low Complexity, 48 kHz, stereo, ≥ 128 kbps |

No maximum file size is published for Reels in the official table. **[unconfirmed — file-size cap not stated in the Reels guide; large files are why the resumable/rupload path exists]**

For comparison, a regular Page **video post** has no 90-second cap (long-form supported; aspect ratio allowed between 16:9 and 9:16 per error 1363040). Practical factory choice: 1080×1920, H.264 4:2:0, closed GOP ~2 s, 30 fps, AAC 48 kHz stereo 128 kbps, 20–60 s duration — comfortably inside every constraint.

## 5. Rate limits

**Reels publishing cap (official):** "Reels API is limited to **30 API-published posts within a 24-hour moving period**", enforced on `POST /{page_id}/video_reels` at publish time. Meta recommends the app also enforce the limit client-side, *especially if the app schedules future posts*. (verified 2026-12) — 1–5 Reels/day is far below this.

**General Graph API / Pages rate limits** (Rate Limiting doc, verified 2026-12):

- Pages API calls with a **Page or System User token** are subject to **Business Use Case (BUC)** rate limits: `Calls within 24 hours = 4800 × Number of Engaged Users` (users who engaged with the Page in 24 h). With a user/app token, Platform Rate Limits apply instead (`Calls/hour = 200 × app's DAU` for app-level).
- Usage headers: `X-App-Usage` (platform) and `X-Business-Use-Case-Usage` (BUC; per business-object: `call_count`, `total_cputime`, `total_time`, `estimated_time_to_regain_access`, `type: pages`).
- Throttle error codes: **4** (app), **17** (user), **32** (Page request limit, user-token Pages calls), **613** (custom rate limit; 613/subcode 1996 = inconsistent request volume), **80001** (Page calls with Page/system-user token), 80004 (Ads Mgmt), 80002 (Instagram), etc. Reels-specific publish-limit errors surface as code 613-style custom limits per the Reels guide's error table for specs (see below).
- Reels guide error codes (content-validation, distinct from throttles): **100** missing parameter; **1363040** aspect ratio outside 16:9–9:16; **1363127** resolution (min 540×960); **1363128** duration (3–90 s); **1363129** frame rate (24–60 fps).
- Collab invitations: 10 per Page per 24 h.

## 6. AI content policy (Meta / Facebook)

Verified from the official Facebook-for-Creators blog "AI content labels and Page labels" (creators.facebook.com, announcement effective **December 2, 2026**; the blog's "starting today" rollout, corroborated by multiple press reports of the 2 Dec 2026 date):

- Scope: content that "could reasonably be mistaken for a real photo, video or audio recording" must carry an AI info label. This now explicitly includes **photorealistic AI images**, on top of the pre-existing realistic video and realistic-sounding audio rules. Minor AI edits and clearly stylized content (cartoons, animation) do **not** require the label — relevant for motion-graphics: our animated/stylized output is at low risk, but photorealistic AI imagery used inside a reel would need the label.
- Enforcement: unlabeled realistic AI content is **ineligible to appear in recommendations** until the creator adds the label; a notification is sent, and the creator can self-label or **request a review** (most reviews processed quickly; a successful appeal restores recommendation eligibility without a label).
- Repeat offenders: a profile or **Page** that keeps posting unlabeled realistic AI content can become entirely ineligible for recommendations, along with all its content. Recommendation-eligibility status is visible in-app.
- Labeling is informational; Facebook imposes no penalty merely for having the label.
- Since 2024 Meta also labels content when it detects **industry-standard provenance signals such as C2PA and IPTC** metadata indicating AI involvement.
- **How to self-label via API (confirmed): the `is_ai_generated` boolean field on `POST /{page_id}/video_reels`** — "Set to true to disclose that the reel was created or edited using AI. Defaults to false." (Reels Publishing guide + Page Video Reels reference "A boolean flag for developers to self-claim whether the video was created with AI".) There is no equivalent field documented on the plain `videos` edge. **[unconfirmed — check whether the videos edge accepts an AI-disclosure parameter; not present in current reference]**
- **New "AI-created Page" label**: Meta replaced the AI-creator label with a Page-level "AI-created" label (analogous to Instagram's August 2026 profile label). Pages that *regularly* feature an AI-generated person (not a real human) should apply it via Page settings; unlabelled pages showing AI persons get reach-restricted. It applies to Pages only, not profiles. Pure motion-graphics without an AI persona likely doesn't need it; if the factory ever renders an AI "presenter", this label becomes mandatory.

## 7. Monetization

- **Facebook Content Monetization** merged **In-stream ads, Ads on Reels, and the Performance Bonus** into one program (official announcement, Oct 2024: about.fb.com/news/2024/10/monetize-content-facebooks-new-streamlined-program/ and creators.facebook.com blog "Introducing Facebook Content Monetization"). Earnings come from **Reels, longer videos, photos, and text posts** based on the engagement, views and plays of eligible public content (performance-based payout model, same basis as the old programs). Consolidated earnings insights live in the Professional dashboard / Meta Business Suite.
- Legacy programs were retired as separate paths on **August 31, 2025** (last earning day under the old programs). **[unconfirmed at the primary source — the Aug 31, 2025 date is consistently reported by third parties (publisherinabox.com, lilachbullock.com, ghanamma.com, biogpt.io); the official blog only says the new program "will eventually replace" the old ones "sometime next year" (from Oct 2024), and the creators tool page now presents only the merged program.]**
- **Entry is invite-only.** Invitations go to eligible creators via official in-product channels only (Facebook app, email, Meta Business Suite, Professional dashboard). Millions of invitations were sent through the beta; registration "opening soon". An **interest form** exists in-app: Professional dashboard → Monetization tab → "Content Monetization". Meta explicitly welcomes expressions of interest from creators with an established presence on other platforms even if new to Facebook — the practical path for a new factory Page: publish consistently, build plays, submit the interest form, wait for an official invite.
- Policy gates: Partner Monetization Policies + Content Monetization Policies compliance; qualifying public content only. Content with AI labels can still monetize (labels are informational), but recycled/spammy automation risk is governed by the Content Monetization Policies. **[unconfirmed — Meta's Content Monetization Policies page was not fetched; review it before launch]**
- **Eligible countries**: Meta maintains a country + language availability list for Facebook Content Monetization. **Egypt appears on that list alongside Algeria, Iraq, Jordan, Morocco, Saudi Arabia, Tunisia and the UAE, and Arabic is a supported content language.** **[unconfirmed at primary source — based on third-party reporting of Meta's availability page (lilachbullock.com, Dec 2026); the official facebook.com/help availability article could not be fetched. Verify in-app: Professional dashboard → Monetization → eligibility card, which shows the live country/language status for the operator's account.]**
- What a third party can read programmatically: the Page Insights metric **`content_monetization_earnings`** ("amount of money you may have earned from content monetization", page-level day/week/days_28, breakdown `earning_source`; still marked "in development" in the reference) and **`monetization_approximate_earnings`** (page: day/week/days_28/month; post: day/lifetime), plus **`creator_monetization_qualified_views`**. Payout basis per the metric description: qualified views for eligible public videos, **total plays for eligible public Reels**, and reach/comments/reactions/shares for other eligible public posts.
- Stars (500 followers for 30 consecutive days) and Subscriptions (5,000 followers) are separate tools, not Reels pay, and their country lists are narrower than Content Monetization's.

## 8. Analytics

All verified 2026-12 from the Video Insights guide, `video_insights` metric reference, Page Insights reference, and the Reels-metrics developer blog.

**Requirements**: Page access token from a person with the `ANALYZE` task; `pages_read_engagement` (Page Insights also lists `read_insights`). No group/user-published videos. Third-party apps read these after standard App Review of the same permissions.

- **`GET /{video_id}/video_insights`** (Reels are Video nodes, so this works on the `video_id` returned by the upload session): lifetime metrics, all `total_video_*`, including:
  - views: `total_video_views`, `..._unique`, `..._autoplayed`, `..._clicked_to_play`, `..._organic`, `..._paid`, `..._sound_on`
  - complete views (97%+), 10s/15s/30s/60s views
  - `total_video_avg_time_watched`, `total_video_view_total_time` (+ organic/paid splits, ms)
  - impressions (total/unique/paid/organic/viral/fan) 
  - engagement: `total_video_stories_by_action_type` (likes, comments, shares), `total_video_reactions_by_type_total`
  - audience: view time and views by age bucket & gender, by region, by country
  - `total_video_retention_graph` (40-interval retention), views by distribution type (page_owned vs shared)
  - crosspost views: the guide/overview state crossposted-video insights come back **aggregated across Pages or broken down by Page** (each crosspost copy has its own video ID).
  - Request specific metrics via `?metric=a,b,c`.
- **Reels-specific metrics** (developer blog, 2022-12-15, added to the Video Insights API): **plays, post reach, average minutes viewed, number of reactions, comments, shares, and minutes viewed** — per video, lifetime. Exact metric identifiers (e.g. `fb_reels_*` names) are **[unconfirmed — the reference page's reels-metric list did not render in our fetch; community threads reference metrics like `fb_reels_total_plays` on the Page/video insights endpoints. Enumerate live with `GET /{video_id}/video_insights` or `GET /{page_id}/insights?metric=` against a test reel to pin the names.]**
- **`GET /{page_id}/insights`** (Page Insights, New Page Experience supported): permission `read_insights` + `pages_read_engagement`, ANALYZE task. Limitations: **only Pages with 100+ likes** have insights data; most metrics refresh once per 24 h; two-year window; max 90-day range per query; **"Interactions on Reels are not included"** in general Page post metrics (use video-level endpoints above); resharer metrics return 0. Omitting `metric` yields error 3001/subcode 1504028.
- **Deprecation warning**: "By June 15, 2026, a number of the Page Insights metrics will be deprecated for all API versions" (invalid-metric errors) — re-verify the metric list at implementation time; the video-level `video_insights` metrics above are the safer foundation.
- **Video node edges** for raw engagement: `/likes`, `/comments`, `/sharedposts`, `/captions`; node fields include `picture` (thumbnail), `source` (playable file URL), `format` (renditions), `place`, `created_time`, `updated_time`.
- Page-level video metrics also exist (`page_video_views` family, `page_posts_impressions` family, ad-break earnings metrics `page_daily_video_ad_break_*` for legacy crossposted ad breaks).
- Metric cadence for the factory: poll each reel's `video_insights` daily (lifetime metrics, so one poll per reel per day is enough); subscribe to Page webhooks (`feed`, `videos`) for push notifications on publishing status instead of polling status.

## 9. Factory-specific risk register

| # | Risk | Severity | Mitigation |
| --- | --- | --- | --- |
| 1 | **Host confusion** (graph vs rupload vs deprecated graph-video): session-start and publish on `graph.facebook.com`, bytes on `rupload.facebook.com`. Wrong host fails silently or with confusing OAuth errors. | High | Hard-code hosts per phase; integration test that uploads and polls `status` until `publishing_phase.status=completed` before declaring success. |
| 2 | **App Review / Advanced Access**: without advanced access to `pages_manage_posts`/`pages_read_engagement` + Business Verification, publishing only works for app-role testers. | High | Complete App Review with a screencast of the real publish flow; Business Verification of the operating company; request only the three needed permissions; do the annual Data Use Checkup. |
| 3 | **Token invalidation**: 60-day user token death, password change, role removal kills the Page token. | Medium | Prefer a Business Manager **System User** token; monitor `GET /debug_token` daily; alert + re-auth runbook; keep the long-lived-user-token exchange automated. |
| 4 | **30-Reels/24 h API cap** (well above our 1–5/day, but scheduling bursts could collide with manual posts). | Low | Track published count per Page per rolling 24 h before each publish, as Meta itself recommends for scheduling apps; leave ≥ 5 slots of headroom. |
| 5 | **BUC rate limit 80001 / code 32** on Pages calls (4800 × engaged users/24 h — tiny for a new Page with few engaged users). | Medium | Batch insights reads (multi-ID requests count per ID), poll once daily, watch `X-Business-Use-Case-Usage` header, back off on `estimated_time_to_regain_access`. |
| 6 | **AI label non-compliance** (post-Dec 2 2026): unlabeled *realistic* AI content loses recommendation eligibility; repeat offenses can remove the whole Page from recommendations — that kills reach for a reach-driven monetization play. | High | Default `is_ai_generated=true` for anything photorealistic or with synthetic voiceover (our synthetic-VO motion graphics qualify for "realistic-sounding audio"); stylized animation may be exempt, but labeling is penalty-free — label when in doubt. Note: label applies to the *reel*; the separate **"AI-created Page"** label only if regularly featuring an AI-generated person. |
| 7 | **Automation-detection / spam policy**: 1–5 identical-template posts/day from a fresh Page can trip integrity systems and Content Monetization Policies (engagement bait, recycled content). | High | Vary descriptions/hashtags, keep original audio/visuals, human-review queue for output quality, don't repost the same asset across Pages (use official crossposting/collaborators), warm the Page up gradually rather than 5/day from day one. |
| 8 | **Monetization gate**: program is invite-only; a new Page earns nothing for months regardless of volume. Egypt eligibility itself is reported but unconfirmed at source. | Medium | Treat monetization as long-horizon: express interest via the in-app form immediately, aim for plays (payout basis includes total Reel plays), verify country status in the Professional dashboard before relying on revenue. |
| 9 | **Processing failures** (low resolution, wrong aspect, stuck `processing_phase` — a known community issue). | Medium | Enforce specs pre-upload (§4) client-side; poll `status` with timeout; on `expired`/`error`, re-init session from Step 1. |
| 10 | **Spec drift**: Graph API versions move (v27.0 current); June 15 2026 Page Insights deprecations show metrics churn. | Medium | Pin a version, review the changelog each release, encapsulate metric names behind config. |
| 11 | **Copyright matches** on licensed audio (auto-check runs at upload; BLOCK in any territory blocks there). | Low | Use original/synthetic audio only; check `copyright_check_information` after upload and before scheduling. |
| 12 | **Resumable Upload session for plain videos uses the User token**, not the Page token — mixed-token bug class. | Low | Separate token store keyed by upload path. |
| 13 | **fbcdn/robots-restricted source URLs rejected** when using `file_url` upload. | Low | Serve assets from R2/CDN with permissive robots for `facebookexternalhit/1.1`. |

## 10. Sources

Official (developers.facebook.com / Meta):

1. Reels Publishing API guide — https://developers.facebook.com/documentation/video-api/guides/reels-publishing (fetched 2026-12)
2. Publish with the Video API — https://developers.facebook.com/documentation/video-api/guides/publishing (fetched 2026-12)
3. Video API Overview (host deprecation) — https://developers.facebook.com/documentation/video-api/overview (fetched 2026-12)
4. Get Insights using the Video API — https://developers.facebook.com/documentation/video-api/guides/insights (fetched 2026-12)
5. Graph API Reference: Page Video Reels (v27.0) — https://developers.facebook.com/docs/graph-api/reference/page/video_reels (fetched 2026-12)
6. Graph API Reference: Total Video Insights metrics — https://developers.facebook.com/docs/graph-api/reference/video/video_insights (fetched 2026-12)
7. Graph API Reference: Video node — https://developers.facebook.com/docs/graph-api/reference/video (fetched 2026-12)
8. Graph API Reference: Page Insights — https://developers.facebook.com/docs/graph-api/reference/page/insights (fetched 2026-12)
9. Access Tokens for Meta Technologies / Pages — https://developers.facebook.com/docs/pages/access-tokens (fetched 2026-12)
10. Long-lived access tokens (Facebook Login guide) — https://developers.facebook.com/documentation/facebook-login/guides/access-tokens/get-long-lived (fetched 2026-12)
11. Graph API Rate Limiting — https://developers.facebook.com/docs/graph-api/overview/rate-limiting (fetched 2026-12)
12. Permissions reference (incl. pages_manage_posts, App Review, Business Verification) — https://developers.facebook.com/docs/permissions/reference/pages_manage_posts (fetched 2026-12)
13. Reels metrics developer blog (2022-12-15) — https://developers.facebook.com/blog/post/2022/12/15/introducing-reels-metrics-api/ (fetched 2026-12)
14. Instagram Content Publishing ("Reels and stories are not supported" for IG media publish) — https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/content-publishing (search-result snippet, 2026-12)
15. Facebook for Creators: AI content labels and Page labels (Dec 2 2026 enforcement) — https://creators.facebook.com/blog/evolving-our-approach-to-labeling-ai-generated-content/ (fetched 2026-12)
16. Facebook for Creators: Introducing Facebook Content Monetization — https://creators.facebook.com/blog/introducing-facebook-content-monetization/ (fetched 2026-12)
17. Facebook for Creators: Content Monetization tool page (invite-only, interest form) — https://creators.facebook.com/tools/facebook-content-monetization (fetched 2026-12)
18. Meta newsroom: streamlined monetization announcement (Oct 2024) — https://about.fb.com/news/2024/10/monetize-content-facebooks-new-streamlined-program/ (search-result snippet, 2026-12)

Third-party (used only where marked [unconfirmed] above):

19. bundle.social — Facebook posting API / page token blogs (host mix, system-user Page tokens) — https://bundle.social/blog/facebook-posting-api, https://bundle.social/blog/facebook-page-access-token
20. lilachbullock.com — Egypt / eligible-country reporting on Meta's Content Monetization availability list — https://www.lilachbullock.com/facebook-reels-monetization-requirements-egypt/, https://www.lilachbullock.com/facebook-monetization-requirements-eligible-countries/
21. publisherinabox.com, biogpt.io, ghanamma.com — Aug 31 2025 legacy-program retirement date — https://publisherinabox.com/facebook-performance-bonus-2026, https://www.biogpt.io/facebook-content-monetization-for-new-creators-a-complete-guide/
22. i10x.ai, relevantaudience.com, thurrott.com — Dec 2 2026 label enforcement date corroboration.
23. developers.facebook.com community threads — `fb_reels_total_plays` metric naming, stuck `processing_phase` reports (unofficial, 2026-12).
