# YouTube (Shorts) — Developer & Policy Reference

Last verified: 2026-12 (all facts below fetched directly from official Google documentation unless marked [unconfirmed]). This file supersedes the earlier draft; a change log of contradictions is at the bottom.

Audience: an automated system ("the factory") publishing 1–5 AI-generated motion-graphics vertical shorts per day per channel and pulling analytics. Operator may be based in Egypt / Arabic-speaking markets.

---

## 1. Overview & account prerequisites

- **Channel types** (official, support.google.com/youtube/answer/4429311 family): standard personal/brand channel, Official Artist Channel (music-label-linked), and channels linked to a music Content Owner. Only the "standard channel" case matters to us. A Google Account can hold one channel per account page (channel IDs are distinct from account IDs), but Google's Terms allow only one personal channel per account plus channels managed via Brand Accounts. [Channel-per-account limit: [unconfirmed] — treat multiple factory channels as separate Google Accounts to avoid the "bulk channel creation" enforcement pattern.]
- **To upload via API you need**: a Google Cloud project with the **YouTube Data API v3** enabled; an **OAuth 2.0 client** (desktop or web); a user consent grant on the owning Google Account; a channel with uploads not disabled (channel not suspended, "advanced features" upload access, 2-Step Verification on for YPP-related flows). Verified against developers.google.com/youtube/data/guides/authentication (fetched 2026-12).
- **Platform upload constraint (independent of API quota)**: every channel has a **daily video upload limit over a rolling 24-hour window, enforced across desktop, mobile and the API** (support.google.com/youtube/answer/10383400, fetched 2026-12). The API surfaces this as `badRequest (400) uploadLimitExceeded` ("The channel's daily video upload limit has been reached... This is a YouTube platform restriction and is entirely separate from your Google Cloud project's API quota" — developers.google.com/youtube/data/reference/rest/v3/errors, fetched 2026-12). The numeric limit is not published; historically ~10–15/day for standard channels. [Exact per-channel number: [unconfirmed]]
- Monetization and analytics need the channel to be in the YouTube Partner Program (YPP) — nothing API-side gates analytics: the Analytics API works for any channel owner regardless of YPP; the *monetary* metrics need the additional monetary scope and YPP.

## 2. App / OAuth setup

### 2.1 Google Cloud Console steps
1. Create a project at console.cloud.google.com.
2. API Library → enable **YouTube Data API v3** (and, later, **YouTube Analytics API** and **YouTube Reporting API** for the analytics pull; they are separate services to enable).
3. Credentials → **Create credentials → OAuth client ID** (Web application for the factory; Desktop app also works). Download the client secret JSON.
4. Configure the **OAuth consent screen**: app name, support email, app domain/privacy policy, and add the scopes. Choose user type **External**.
5. API key (optional) for public-data-only calls; restrict it.

Source: developers.google.com/youtube/data/guides/authentication (fetched 2026-12).

### 2.2 Scope classification: is `youtube.upload` sensitive?
- The YouTube OAuth scopes are **sensitive** scopes, not restricted scopes. Google's own verification doc gives "deleting a YouTube video" as an example of a **sensitive** scope; the full list is in the OAuth 2.0 Scopes for Google APIs (developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification, fetched 2026-12). [The precise per-scope "sensitive" badge for `youtube.upload` is visible only in the Cloud Console scope picker — classify it as sensitive.]
- Consequences of sensitive scope + external user type while **unverified**:
  - Users see the "Google hasn't verified this app" warning screen (they can click through for an internal/single-tenant tool).
  - Unverified apps are **capped at 100 new users** total (support.google.com/a/answer/9352843, support.google.com/cloud/answer/7454865, fetched 2026-12).
  - Full verification requires a privacy policy, a domain, and possibly a short review; **restricted**-scope verification additionally requires an annual security assessment — YouTube scopes do **not** fall in the restricted tier (restricted = Gmail, Drive, etc.).
- Because the factory authorizes only its own channel-owner accounts, staying unverified (internal use, <100 users) is workable; the consent warning is cosmetic for a first-party tool. If the factory is ever exposed to third-party channel owners, complete verification.

### 2.3 Token flow
- **Web-server flow with `access_type=offline`**: exchange authorization code at `https://oauth2.googleapis.com/token` → get `access_token` (expires ~1 hour) + `refresh_token` (long-lived). Desktop apps get a refresh token automatically. (developers.google.com/youtube/data/guides/authentication, fetched 2026-12.)
- Refresh: `POST https://oauth2.googleapis.com/token` with `client_id`, `client_secret`, `refresh_token`, `grant_type=refresh_token`.
- Revoke: `POST https://oauth2.googleapis.com/revoke?token=<REFRESH_TOKEN>`. Users can also revoke at myaccount.google.com/permissions — **any revocation kills the pipeline silently**, so store the grant's status and re-auth on `401 invalidCredentials`/`invalid_token`.
- Google limits refresh tokens **per client-user combination and per user across all clients**; repeatedly re-running the consent flow for the same user can invalidate the older refresh token. Store one refresh token per channel per OAuth client and never re-consent unless the token is dead.
- **No offline access via the TV/limited-input flow** — irrelevant to us but documented.

### 2.4 Exact scope strings
- Upload + full video management: `https://www.googleapis.com/auth/youtube.upload` ("Manage your YouTube videos" — accepted by `videos.insert`; the narrower of the write scopes).
- Channel read (list own channel, upload playlist): `https://www.googleapis.com/auth/youtube.readonly`.
- Full alternative (only if you also need playlists, comments, thumbnails on other resources): `https://www.googleapis.com/auth/youtube` or `https://www.googleapis.com/auth/youtube.force-ssl`.
- Analytics (activity metrics): `https://www.googleapis.com/auth/yt-analytics.readonly`.
- Analytics (revenue/ad metrics): `https://www.googleapis.com/auth/yt-analytics-monetary.readonly`.
- Recommended factory scope set: `youtube.upload` + `youtube.readonly` + `yt-analytics.readonly` (+ `yt-analytics-monetary.readonly` once in YPP).

## 3. Upload API in depth

### 3.1 Endpoint and method
- `videos.insert`, upload URI: **`POST https://youtube.googleapis.com/upload/youtube/v3/videos`** (metadata-only URI `POST https://youtube.googleapis.com/youtube/v3/videos` **fails with 400 badRequest** — media upload is mandatory). (developers.google.com/youtube/data/reference/rest/v3/videos/insert, fetched 2026-12.)
- Query params: `part=snippet,status` (every part written must appear in `part`); `notifySubscribers` (boolean, default `true` — **set `notifySubscribers=false`** for factory channels to avoid subscriber-notification spam, which is both a policy and a UX risk at 5 videos/day).
- Max file size **256 GiB**; MIME `video/*` or `application/octet-stream`.
- `snippet.title` falls back to the `Slug` header, then "unknown", if omitted; `status.privacyStatus` defaults to `public`.

### 3.2 Resumable upload protocol (raw HTTP; developers.google.com/youtube/data/guides/using_resumable_upload_protocol, fetched 2026-12)
1. **Initiation** — `POST https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status` with headers `Authorization: Bearer ...`, `Content-Type: application/json; charset=UTF-8`, `X-Upload-Content-Length: <file bytes>`, `X-Upload-Content-Type: video/mp4`; body = the `video` resource JSON. Response `200 OK` with `Location` header = session URI.
2. **Session URI** `https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&upload_id=...` — start uploading immediately; session URIs expire.
3. **PUT the bytes** to the session URI, `Content-Range: bytes 0-LAST/TOTAL`. Single-request full upload is fine; chunked uploads must use chunk sizes that are **multiples of 256 KB** (last chunk exempt). Success = `201 Created` with the video resource (containing `id`).
4. **Recovery**: on interruption or `500/502/503/504`, query status with an empty `PUT` + `Content-Range: bytes */TOTAL` → `308 Resume Incomplete` with `Range: bytes=0-N`; resume from byte N+1 exactly (no overlap, no gap — a noncontinuous block uploads nothing). `404` on the session URI means the session expired → restart from step 1. Honor `Retry-After`. Exponential backoff on 5xx.
- Client libraries do all this via `MediaFileUpload(resumable=True)`; the official sample uploads with `chunksize=-1` (single PUT) and retries 5xx with jittered backoff up to 10 times.

### 3.3 Request body fields that matter
```
{
  "snippet": {
    "title": "...",              // required in practice (invalidTitle on empty)
    "description": "...",
    "tags": ["..."],             // invalidTags on bad values
    "categoryId": "22",          // invalidCategoryId if not from videoCategories.list
    "defaultLanguage": "ar",     // optional; needed if using localizations
    "defaultAudioLanguage": "ar"
  },
  "status": {
    "privacyStatus": "public" | "private" | "unlisted",
    "selfDeclaredMadeForKids": false,
    "publishAt": "2027-01-01T10:00:00Z",   // only when private, never-yet-published
    "embeddable": true,
    "publicStatsViewable": true,
    "license": "youtube",
    "containsSyntheticMedia": true|false
  }
}
```
- **`status.containsSyntheticMedia` (boolean) is the real API field for the altered/synthetic disclosure.** Confirmed on the `videos` resource reference (fetched 2026-12): settable in `videos.insert` and `videos.update`; it "allows the channel owner to disclose that a video contains realistic Altered or Synthetic (A/S) content"; it is echoed in write responses but **not returned by `videos.list`**, so persist the value you sent. It maps to the YouTube Studio "AI use: Yes/No" attribute. **Set it to `true` when (and only when) the video contains photorealistic synthetic content or realistic synthetic human speech; stylised motion graphics do not require it.** Once set for a video it cannot be unset via the ads/Display-video surface ("it cannot be unmarked and can only be updated to ON or OFF") — treat the factory's disclosure decision as permanent per video.
- `status.selfDeclaredMadeForKids`: set `false` for our content (channel-owner audience designation; `madeForKids` itself is output-only).
- `status.embeddable` / `publicStatsViewable` default `true` on insert but **reset to `false` if omitted in a later `videos.update` with `part=status`** — always send the whole status object on updates.
- **`snippet.categoryId`** comes from `videoCategories.list` (1 quota unit). `22` = People & Blogs (the sample default); Arabic-market defaults could also be `27` Education / `24` Entertainment. Note: there is **no "Shorts" category** — Shorts is determined by geometry and duration (section 4). The factory sends the project's **YouTube category** (project Settings tab, default 22) and sets `defaultLanguage` and `defaultAudioLanguage` from the project's language (`ar-EG` → `ar`).

### 3.4 Thumbnails
- `thumbnails.set` (`POST https://www.googleapis.com/youtube/v3/thumbnails/set?videoId=...`, media body = image, JPG/PNG, max 2 MB, ideally 1280×720). Quota cost **50 units** (determine_quota_cost table, fetched 2026-12). Eligibility: the channel must be verified (or Google Ads-linked) to set custom thumbnails. For Shorts, custom thumbnails are largely ignored by the Shorts Feed (frame is picked from the video) but still used on the channel page/search. Cost note: at 1 unit per upload, thumbnails become the most expensive per-publication API call after `videos.update`.

### 3.5 Quota model (major 2026 change — contradicts the earlier draft)
- **Default allocation per project** (determine_quota_cost + quota_and_compliance_audits, fetched 2026-12):
  - `videos.insert`: **1 unit per call in its own bucket, default 100 calls/day** (and 100/minute).
  - `search.list`: its own bucket, 100 calls/day, 1 unit each.
  - **Everything else: 10,000 units/day combined.**
- Selected unit costs (same table): `videos.list` 1, `videos.update` 50, `videos.delete` 50, `thumbnails.set` 50, `channels.list` 1, `playlists.insert`/`playlistItems.insert` 50 each, `commentThreads.insert` 50.
- **Implication for the factory**: 100 uploads/day per project (way above our 1–5/day/channel), but avoid `videos.update` for cosmetic fixes (50 units each) and don't use `search.list` in the pipeline loop.
- Daily quota resets at **midnight Pacific Time**.
- **Requesting more**: complete the **YouTube API Services Audit and Quota Extension Form** (https://support.google.com/youtube/contact/yt_api_form) after demonstrating compliance with the YouTube API Services Developer Policies; audits are valid 12 months; failed audits can be appealed (yt_api_appeals). Public/unlisted uploads do **not** require an audit within default quota.
- **Rate limits**: per-minute buckets (e.g. 100 inserts/minute) surface as `403 rateLimitExceeded` — wait and retry.

### 3.6 Common error codes (errors reference, fetched 2026-12)
- `403 quotaExceeded` — daily quota gone; back off to the next PT-midnight window; log and re-queue.
- `403 rateLimitExceeded` — too fast; exponential backoff with `Retry-After`.
- `400 uploadLimitExceeded` — **channel-level** 24-hour upload cap reached; separate from API quota; stop for 24h, this is a hard platform limit.
- `400 invalidTitle / invalidTags / invalidCategoryId / invalidDescription / invalidPublishAt` — validation; fix and retry once.
- `400 invalidVideoMetadata` — bad `video` resource fields.
- `403 forbidden` — not properly authorized to upload, or uploads paused for channel security (e.g., after a Community Guidelines strike); treat as a channel-state alarm.
- `403 forbiddenPrivacySetting` / `forbiddenLicenseSetting` — bad enum.
- `401 expired` / `invalidCredentials (authError)` — refresh the token; if refresh fails, the grant is revoked → human re-auth.
- `403 accountSuspended/channelSuspended/channelClosed` — channel dead; halt the channel permanently in the factory.
- `403 uploadTooLarge` variants (`requestTooLarge 413`) — >256 GiB (never for Shorts).
- `501 notImplemented` — media PUT without a prior resumable session (protocol misuse).
- `308 Resume Incomplete` — not an error: status probe during resumable upload.
- Upload-side failures visible later in `status.uploadStatus`/`failureReason`: `conversion`, `invalidFile`, `emptyFile`, `tooSmall`, `codec`, **`uploadAborted`** (an aborted session leaves the video in `uploaded`/`aborted` state — re-run the insert, don't reuse). Rejection reasons: `duplicate`, `copyright`, `inappropriate`, `uploaderAccountSuspended`, `length`, `claim`, `trademark`, `legal`, `termsOfUse`.

### 3.7 Checking the result
- Poll `videos.list?part=status,processingDetails&id=...` (1 unit) until `status.uploadStatus == processed`, `public`, or a terminal `failed`/`rejected` value. Shorts segmentation (being featured in the Shorts Feed) is decided server-side after processing; the API does not return "is a Short" directly. [Detection of final Short classification via API only: [unconfirmed] — infer from aspect ratio + duration at publish time.]

## 4. Shorts technical specs

| Rule | Value | Source / verified |
|---|---|---|
| Length for a Short | **Up to 3 minutes (180 s)** for square or vertical uploads; videos over 3 min with vertical aspect are long-form videos | support.google.com/youtube/answer/15424877, 2026-12 |
| Change dates | **Oct 15 2024**: 3-min Shorts become possible for standard channels (uploads before that date stay long-form regardless of length). **Dec 8 2025**: the same 3-minute rule begins applying to **Official Artist Channels** (their earlier cutoff was 1 minute) | same page, 2026-12 |
| Aspect | **Square or vertical**; vertical 9:16 fills the Shorts player. Landscape uploads are always long-form | same page + answer/10059070, 2026-12 |
| Resolution | **Maximum 1080p** ("You can upload Short videos with a maximum resolution of 1080p") | support.google.com/youtube/answer/10059070, 2026-12 |
| Format/codec | MP4 container with H.264 video + AAC audio is the practical safe profile. API accepts any `video/*` MIME; the platform transcodes. **Recommended: 1080×1920, H.264, AAC, 30 or 60 fps, ≤ 60 Mb/s**. [The official pages no longer publish a codec table; H.264/AAC 24–60 fps is the accepted industry-safe profile — [unconfirmed as a published spec]] | 2026-12 |
| How YouTube decides Short vs video | Geometry (square/vertical) **and** duration ≤ 3 min, applied at upload time. No category, no API flag | answer/15424877, 2026-12 |
| If specs are exceeded | >3 min vertical → categorized as a regular long-form video (still published, monetized under the Watch Page model, no Shorts Feed distribution). Resolution above 1080p is downscaled/transcoded (no rejection). Horizontal aspect → long-form regardless of length | 2026-12 |
| Views metric | Since **Mar 31 2025**, Shorts "views" count any play/replay with no minimum watch time; the old metric survives as **"Engaged views"**. **YPP eligibility and Shorts revenue still use Engaged views** | answer/10059070, 2026-12 |
| Music | 3-min Shorts: most Shorts Audio Library songs usable up to 90 s (some 60/30 s); royalty-free YouTube Audio Library tracks get no Content ID claim. **A Short over 1 minute with an active copyright claim of any type is blocked globally** (not playable, not recommended, no monetization; no channel penalty; unblocks when the claim resolves) | answer/15424877, 2026-12 |
| Category | No special categoryId for Shorts; use the topical category | developers.google.com, 2026-12 |

**Factory encoding decision: render 1080×1920 H.264/AAC MP4, 30 fps, ≤ 3 minutes (target 30–50 s), audio from the cleared sound library only.**

## 5. Scheduling

- **Yes — `status.publishAt` (ISO 8601) is supported by `videos.insert` and `videos.update`.** Exact rules from the `videos` resource reference (fetched 2026-12):
  - Can be set **only when `privacyStatus` is `private`** and the video **has never been published**.
  - When setting `publishAt` via `videos.update`, you must **also send `privacyStatus: "private"`** in the same request, even if it's already private (otherwise `400 invalidPublishAt`).
  - **A `publishAt` in the past publishes the video immediately.**
  - So the scheduled-publish recipe is: insert with `status.privacyStatus = "private"` + `publishAt = <future ISO instant>` (+ `selfDeclaredMadeForKids`, `containsSyntheticMedia`, `notifySubscribers=false`). YouTube flips it to public at the scheduled time.
- Constraints (2026-12):
  - YouTube Studio also offers "Scheduled" but the API path is the one above; scheduling via Studio and API are equivalent states.
  - Publish-time precision: minute-level; treat it as approximate. [Sub-minute precision: [unconfirmed]]
  - Once published, `publishAt` cannot be used again for that video (never-published-only).
  - A scheduled video occupies quota at insert time, not publish time.
  - `invalidPublishAt` fires on malformed/past-invalid values.
- Implication: the factory can upload at 02:00 and set publishAt to the channel's best slot; keep each channel's schedule in the factory DB and use publishAt purely as the trigger.

## 6. Content policies

### 6.1 Community Guidelines & automated content
- All Community Guidelines apply to AI content (stated on the disclosure page). Relevant automated-content strikes: **spam & deceptive practices** (mass-created, templated uploads, repeated submissions of identical content), **impersonation** (AI personas posing as real people/experts), **fake engagement** (bots, purchased views). The monetization page adds a dedicated rule (below) for AI personas on sensitive topics.

### 6.2 Inauthentic content (July 15 2025 renaming) — the core factory risk
From support.google.com/youtube/answer/1311392 (fetched 2026-12):
- **July 15 2025**: "repetitious content" policy renamed **"inauthentic content"**, clarified to cover "repetitive **or mass-produced**" content. Reused-content policy unchanged.
- What reviewers check: main theme, most-viewed videos, newest videos, biggest watch-time share, metadata, channel About.
- **Not allowed to monetize** (the list that names us):
  - "Similar or repetitive content with low educational value, commentary, narratives, or minimal variation across videos."
  - "Videos where characters are put in the same situation over and over again with the same outcome (i.e., using a highly similar storyline template across multiple videos)."
  - "Image slideshows, templated storylines, or scrolling text with minimal or no narrative, commentary, or educational value."
  - "**AI-generated content made with generic or unoriginal templates giving the impression of mass production without adding the creator's original, authentic insights or perspective.**"
- **Allowed to monetize** (our target profile):
  - Same intro/outro with different substance; a series following characters across episodes where each video has a distinct storyline/focus/concept.
  - "Content that expresses your unique creative voice, like **using AI to visualize a unique character and narrative you invented**."
  - "Content that utilizes creative tools to assist in delivering a unique, well-researched, or creative narrative... like **using AI to... generate a unique background visual**."
- Related adjacent policies in the same page:
  - **Unsatisfying or off-putting content**: emotionally manipulative formulas, interchangeable videos, shock-stitched unrelated AI clips; deceptive realistic imagery (fake celebrity death, fake disaster).
  - **AI Personas Related to Sensitive Topics**: AI "doctor"/"lawyer"/financial-advisor personas are demonetized outright. The factory must never let a synthetic human voice deliver health/legal/financial/political advice.
  - **Creator integrity**: no engagement inflation; no channel-hopping after suspension (all linked channels terminated).
  - Enforcement ladder: limited ad earnings → suspend from YPP → terminate channel; earnings can be withheld/charged back up to 90 days.

### 6.3 Disclosure of realistic synthetic content
From support.google.com/youtube/answer/14328491 + 15447836 (fetched 2026-12):
- **Required to disclose** (via the Studio "AI use" attribute / `status.containsSyntheticMedia=true`): content where a real person appears to say/do something they didn't; altered footage of a real event or place; **a realistic scene that didn't occur**; music that is AI-generated and the main focus.
- **Not required** (explicit): non-realistic content (animation, fantasy scenes, "AI-generated or altered animation of a missile in a fully animated video" — i.e., **our stylised motion graphics**); minor/aesthetic edits (filters, sharpening, upscaling, captions, voice cloning of *one's own* voice, script/outline/thumbnail generation, "AI generating or extending a backdrop").
- **Disclosure alone does not limit audience or monetization** (official statement).
- **Non-disclosure risk**: consistent failure to disclose → manual label application, content removal, or YPP suspension.

### 6.4 Auto-labeling (May 2026) and C2PA
From blog.google "Improving AI labels for viewers and creators" (May 27, 2026, fetched 2026-12):
- Since **May 2026** YouTube rolls out **internal detection signals**: if a creator hasn't disclosed and systems detect **significant photorealistic AI use**, a label is applied automatically.
- Label placement: long-form — directly below the player; **Shorts — overlay on the video itself**. Non-realistic/animated content: disclosure appears in the expanded description only.
- Creators can correct a wrong auto-label in Studio **except** where: content was made with YouTube's own AI tools (Veo, Dream Screen), or **content carries C2PA metadata indicating fully generative AI** — those labels are permanent.
- **C2PA Content Credentials**: YouTube carries forward disclosures from tools/creators with secure Content Credentials **C2PA 2.1+** indicating the entire video is made with AI; signed "info from" attributions shown. (support.google.com/youtube/answer/15447836.) Practical note: if our render pipeline embeds C2PA AI credentials, expect an automatic, unremovable label; if it doesn't, we control the disclosure ourselves. The factory should **strip or not embed AI provenance manifests** unless the video is photorealistic, so `containsSyntheticMedia` remains our own decision per video.

## 7. Monetization

### 7.1 YPP eligibility (all verified 2026-12)
| Item | Current (until Jan 31 2027) | From **Feb 1 2027** (new applicants) | Source |
|---|---|---|---|
| Full ad/Premium tier | 1,000 subs + 4,000 qualified watch hours (365 d) **or** 10 M qualified Shorts views (90 d) | 1,000 subs + **8,000** qualified watch hours (365 d) **or 20 M** qualified Shorts views (90 d) | answer/72851 + **answer/12843009** (official change page) |
| Existing YPP members | — | Grandfathered; must **accept updated terms by Jan 31 2027** or lose feature earnings Feb 1 | answer/12843009 |
| Fan-funding tier (unchanged) | 500 subs + 3 public uploads (90 d) + 3,000 watch h (365 d) or 3 M Shorts views (90 d) | unchanged | answer/72857 |
| Activity definition (from Feb 2027) | — | Channel "active" if: 1,000 watch h/365 d, or 1 M Shorts views/90 d, or **2 long-form or 5 Shorts uploaded per 90 days**; 90-day grace to restore | answer/12843009 |
| Shorts monthly revenue gate (from Feb 2027) | — | **10 M qualified Shorts views (90 d)**, measured over the window ending on the 15th of the preceding month, to earn from the Shorts Creator Pool **each month**. Missing it ≠ removal from YPP; long-form earnings unaffected | answer/12504220 + 12843009 |
| Review | Automated + human channel review; ~1 month typical; appeal 21 d; reapply 30/90 d | — | answer/72851 |
| Other join requirements | Follow monetization policies, live in eligible country, no active strikes, 2-Step Verification on, advanced features access, AdSense for YouTube linked (create in Studio only) | — | answer/72851 |

### 7.2 Shorts revenue share model (answer/12504220, fetched 2026-12)
- Requires accepting the **Shorts Monetization Module**; views before acceptance are not eligible.
- Monthly flow: pool Shorts Feed ad revenue → **Creator Pool** computed from **engaged views** (music usage splits revenue toward music licensing: 1 track = half, 2 tracks = a third to the pool, etc.) → pool allocated to creators by **share of engaged views per country** → **creator keeps 45% of their allocation** (regardless of music use).
- YouTube Premium (and Premium Lite from 2027, 60% pool for Lite / 30% for full Premium — answer/12843009): 45% of allocated net revenue.
- **Targeted Shorts Ads (Feb 2027)**: ads targeted at groups of ≤5 channels pay a **direct 45% net share** on top of the pool.
- Ineligible views: non-original Shorts (reuploads, unedited clips, no-original-input compilations), artificial/bot views, advertiser-guideline-violating content.
- Blocked: >1 min Shorts with active claims (see §4).

### 7.3 Demonetization: video vs channel
- **Video-level**: limited/no ad earnings from advertiser-friendly guideline violations, age restriction, copyright; Short-specific blocking for claimed >1 min Shorts.
- **Channel-level (YPP removal)**: inauthentic content, reused content, unsatisfying/off-putting content, AI personas on sensitive topics, fake engagement, 6-month inactivity (no upload/post), strikes; **new from Feb 2027: failing the activity definition for 90+ days**. Enforcement includes withholding/offsetting unpaid earnings up to 90 days.

### 7.4 Payout minimums (answer/14727140, fetched 2026-12) — Egypt row confirmed
- Tax info: required at $0 for all YPP creators (up to **24% worldwide withholding** if not submitted — note US-source withholding rules; Egypt–US tax treaty rate [unconfirmed], submit W-8BEN regardless).
- Verification threshold: $10 equivalent. Payment method selection: currency-specific.
- **Payment threshold USD: $100. EGP account: EGP£5,000** (payment-method EGP£500, cancellation EGP£500).
- Payments issue between the 21st and 26th of the month once threshold + no holds (answer/7164703).

### 7.5 Eligible countries — **Egypt is eligible**
- Egypt appears on the YPP availability list (support.google.com/youtube/answer/7101720, fetched 2026-12). MENA neighbors on the list: Algeria, Bahrain, Iraq, Jordan, Kuwait, Lebanon, Libya, Morocco, Oman, Qatar, Saudi Arabia, Tunisia, UAE, Yemen, Western Sahara. (Russia suspended.)
- AdSense for YouTube linkage: create **only inside YouTube Studio** (Earn tab), not a standalone AdSense signup; one AdSense for YouTube account can be linked to multiple channels but each channel must be linked through Studio.

## 8. Analytics

### 8.1 The two APIs
- **YouTube Analytics API (targeted queries)**: `GET https://youtubeanalytics.googleapis.com/v2/reports` (the current v2 endpoint; documented via the `reports.query` reference) with params `ids=channel==MINE` or `ids=video==<VIDEO_ID>` (or `filter=video==<ID>` with `ids=channel==MINE`), `start-date`/`end-date`, `metrics=...`, `dimensions=day` etc. All requests require OAuth. Scopes: `yt-analytics.readonly` (activity) / `yt-analytics-monetary.readonly` (adds `estimatedRevenue`, `grossRevenue`, `cpm`, `adImpressions`, `playbackBasedCpm`). [Analytics API default quota: separate Cloud Console quota, units not published on the metrics page — [unconfirmed], check the Quotas page after enabling.]
- **YouTube Reporting API (bulk)**: `reportTypes.list` → `jobs.list/insert` → poll `reports.list`, download CSV/JSON from `hostUrl`. Channel-owner bulk report types include `channel_owner_video_revenue_summary`? [exact report IDs: from the Reporting API channel_reports page, fetched 2026-12: video metrics (views, likes, dislikes, comments, shares, minutes watched...), plus combined-country/province and daily reports]. Bulk reports are daily-generated full snapshots covering channel/video dimensions — ideal for the nightly ETL.

### 8.2 Per-video per-day metrics to store (all confirmed metric names on the Analytics API metrics page, fetched 2026-12)
`views`, `engagedViews`, `likes`, `comments`, `shares`, `subscribersGained`, `subscribersLost`, `averageViewDuration` (seconds), `estimatedMinutesWatched`, `averageViewPercentage`, plus (YPP) `estimatedRevenue`. Retention curves: `audienceWatchRatio` with dimension `elapsedVideoTimeRatio` (per-segment watch ratio) and `relativeRetentionPerformance`. Core (deprecation-protected) metrics include views, likes, comments, shares, averageViewDuration, estimatedMinutesWatched, estimatedRevenue, subscribersGained/Lost.
- Query shape: `ids=video==<id>&start-date=YYYY-MM-DD&end-date=...&metrics=views,likes,comments,shares,averageViewDuration,estimatedMinutesWatched,subscribersGained&dimensions=day` — one call per video per day-range, or batch by channel with `dimensions=day,video` [up to 200 videos per `video==` IN filter — [unconfirmed]].
- **Shorts note**: since Mar 31 2025 the public "views" metric = any play; **revenue and YPP use Engaged views** — store both (`views` and `engagedViews`) or you will mis-model the revenue driver.

### 8.3 Lighter alternative: Data API `videos.list`
- `GET .../youtube/v3/videos?part=statistics&id=<id>` (1 quota unit, API key suffices for public videos) returns `viewCount`, `likeCount`, `commentCount` (strings, cumulative lifetime totals — compute daily deltas yourself), plus `status`/`contentDetails.duration`. `dislikeCount` owner-only since Dec 13 2021. This is the cheap heartbeat between Analytics API syncs; no shares, no retention, no revenue.

## 9. Factory-specific risk register (1–5 AI motion-graphics shorts/day/channel)

| # | Risk | Severity | Mitigation |
|---|---|---|---|
| 1 | **Inauthentic-content demonetization**: 1–5 templated videos/day is the exact profile the July 15 2025 policy names ("mass-produced", "highly similar storyline template", "AI-generated content made with generic templates"). Channel-level YPP loss. | **CRITICAL** | Enforce per-video originality: distinct topic + distinct narrative structure per video, a "series with episodes" framing (explicitly allowed), topic dedup against the channel's last N videos, per-video original angle field mandatory in the brief, per-channel daily cap (≤2–3), human review of each script's uniqueness vs the last 10 uploads. |
| 2 | **Auto AI-label misfire / provenance leakage**: May 2026 detection can label photorealistic AI; C2PA-embedded exports get permanent labels. | Medium | Keep visuals stylised (non-photorealistic) by design; don't embed C2PA manifests unless the video is photorealistic; gate `containsSyntheticMedia` per video: `true` iff photorealistic scene or synthetic-realistic human voice present; keep an audit trail of the decision. |
| 3 | **AI-persona-on-sensitive-topics demonetization**: synthetic narrator voices advising on health/legal/finance/politics are auto-demonetized. | High | Topic blocklist for synthetic narration; human-voiced or no-voiceover for sensitive topics; never present an AI persona as a credentialed expert. |
| 4 | **Channel-level daily upload cap** (`uploadLimitExceeded`, platform-side, separate from API quota). | Medium | Queue per channel, ≤ 24h-window budget, exponential retry only on API-side errors, alert on `uploadLimitExceeded` and pause the channel for 24h. |
| 5 | **Quota exhaustion via `videos.update`/`thumbnails.set`** (50 units each vs 1 for insert). | Low | Send complete metadata at insert; reserve updates for errors; skip `search.list` in loops; batch analytics. 100 inserts/day default is ample. |
| 6 | **OAuth token death** (user revocation, password change, refresh-token limits). | Medium | Persistent encrypted token store, health check on each publish, `401` → refresh → re-auth alarm; never re-consent a healthy grant. |
| 7 | **Copyright claims on >1 min Shorts** (global block, no monetization) and Shorts Audio Library commercial-use errors (answer/10383400: commercial/branded channels can be blocked from library sounds). | High | Target 30–50 s durations (under the 1-min claim-block threshold), royalty-free/cleared library sounds only with license source recorded, never label content as branded if using library music. |
| 8 | **`publishAt` invalid use** (must be private + never published; past date publishes immediately). | Low | Validation in the scheduler: future ISO instant, insert as private, include privacyStatus in any update. |
| 9 | **YPP 2027 threshold doubling** (8,000 h / 20 M views, plus 10 M monthly Shorts gate) makes Shorts-only monetization far harder for new channels. | High (business) | Plan channels for the fan-funding tier (500 subs) or long-form mix; the "5 Shorts per 90 days" activity floor is trivially met; revenue projections must assume a 10 M-view/90-day monthly bar from Feb 2027. |
| 10 | **Made-for-Kids mislabeling**: mistaken `selfDeclaredMadeForKids=true` disables personalized ads, memberships. | Low | Always send `false` explicitly; content is adult-general. |
| 11 | **Subscriber-notification spam** at 5/day (engagement + trust damage). | Medium | `notifySubscribers=false` on every insert. |
| 12 | **Duplicate/rejection on upload** (`rejectionReason: duplicate` from byte-identical or content-identical uploads). | Low | Content-hash dedup before insert; never re-upload the same render. |
| 13 | **Upload session expiry / `uploadAborted`** on flaky networks. | Low | Resumable protocol with status probe; retry from exact `Range` byte; restart on 404. |
| 14 | **Egypt/Arabic-market specifics**: YPP + AdSense available in Egypt (EGP payout threshold EGP£5,000); tax info must be submitted (W-8BEN) or 24% withholding; Arabic titles/descriptions need `defaultLanguage=ar` for correct localized handling. | Low | Configure per-market metadata defaults; submit tax info at first YPP entry. |
| 15 | **Unverified-app 100-user cap** if the factory ever authorizes third-party channels. | Low | Keep the OAuth client first-party; verify the app before any multi-tenant use. |
| 16 | **Bulk channel creation** across one Google Account is itself a spam-pattern enforcement trigger. [unconfirmed as a documented rule] | Medium | One Google Account per channel; separate phone/2FA. |

## 10. Sources (all fetched 2026-12 unless noted)

Official — developers.google.com:
- https://developers.google.com/youtube/v3/guides/uploading_a_video — upload guide + sample
- https://developers.google.com/youtube/v3/guides/using_resumable_upload_protocol — resumable protocol
- https://developers.google.com/youtube/data/reference/rest/v3/videos/insert — insert method, quota bucket, parts
- https://developers.google.com/youtube/data/reference/rest/v3/videos — Video resource (containsSyntheticMedia, publishAt, selfDeclaredMadeForKids, statistics)
- https://developers.google.com/youtube/data/determine_quota_cost — all quota costs
- https://developers.google.com/youtube/data/guides/quota_and_compliance_audits — audit/quota-extension process
- https://developers.google.com/youtube/data/reference/rest/v3/errors — error codes
- https://developers.google.com/youtube/data/guides/authentication — OAuth, scopes, tokens
- https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification — sensitive-scope verification
- https://developers.google.com/youtube/analytics — Analytics/Reporting API overview
- https://developers.google.com/youtube/analytics/metrics — all metric names
- https://developers.google.com/youtube/analytics/channel_reports — channel report types
- https://developers.google.com/youtube/analytics/reference/reports/query — query endpoint, scopes
- https://developers.google.com/youtube/reporting/v1/reports/channel_reports — bulk report types

Official — support.google.com:
- https://support.google.com/cloud/answer/13463073 — OAuth app verification
- https://support.google.com/a/answer/9352843 — unverified-app 100-user cap
- https://support.google.com/youtube/answer/15424877 — three-minute Shorts, claim-blocking, music
- https://support.google.com/youtube/answer/10059070 — Shorts basics, 1080p cap, views-counting change
- https://support.google.com/youtube/answer/72851 — YPP eligibility
- https://support.google.com/youtube/answer/72857 — feature thresholds
- https://support.google.com/youtube/answer/12843009 — **Feb 1 2027 YPP changes** (8,000 h / 20 M views, 10 M monthly Shorts gate, activity rules, Premium Lite)
- https://support.google.com/youtube/answer/7101720 — YPP country list (Egypt included)
- https://support.google.com/youtube/answer/1311392 — channel monetization policies (inauthentic content)
- https://support.google.com/youtube/answer/12504220 — Shorts monetization policies, 45% share
- https://support.google.com/youtube/answer/14328491 — altered/synthetic disclosure rules
- https://support.google.com/youtube/answer/15447836 — "How this content was made", C2PA 2.1 carry-forward
- https://support.google.com/youtube/answer/10383400 — upload errors, daily upload limit
- https://support.google.com/youtube/answer/14727140 — payout thresholds incl. EGP
- https://support.google.com/youtube/answer/7164703 — payment timelines

Official — blog.google:
- https://blog.google/intl/en-in/products/platforms/improving-ai-labels-for-viewers-and-creators/ — May 27 2026: auto-detection rollout, label placement, permanent-label cases

Third-party (corroboration only):
- Forbes / TechTimes / streamer.guide / vidiq / techjournal.org (Aug–Nov 2026) — 2027 threshold change (now also officially confirmed by answer/12843009)
- Ars Technica, Search Engine Journal, TheNextWeb (May 2026) — auto-labeling rollout
- developers.google.com Display Video 360 SDF AI-labeling guide — containsSyntheticMedia ON/OFF permanence note

---

## Contradictions vs the earlier draft (resolved)

1. **Upload quota cost**: draft said 1,600 units/upload, ~6 uploads/day. **Wrong now**: `videos.insert` costs **1 unit** in a dedicated bucket with a default of **100 uploads/day** (100/min) per project; other methods share 10,000 units/day. Quota is no longer a binding constraint for the factory.
2. **"Since Dec 8 2025, any square/vertical upload up to 3 min is a Short"**: that date applies only to **Official Artist Channels**. For standard channels the 3-minute rule has applied since **Oct 15 2024**. Both confirmed on answer/15424877.
3. **Draft implied scheduled publishing needed clarification**: confirmed — `publishAt` works on insert (private, never-published) and updates must resend `privacyStatus=private`; past timestamps publish immediately.
4. **Draft's "containsSyntheticMedia or equivalent — check if it exists"**: it exists exactly as `status.containsSyntheticMedia` (boolean), settable on insert/update, not returned by `videos.list`.
5. **Feb 2027 changes were third-party-sourced in the draft**: now officially confirmed (8,000 h / 20 M views; plus new facts the draft lacked — 10 M monthly Shorts revenue gate, activity definition, Premium Lite pools).
6. **Egypt**: confirmed on the official YPP availability list, with EGP payout thresholds (EGP£5,000).
