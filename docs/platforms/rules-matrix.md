# Rules matrix — the Compatibility & Monetization Gate

Rebuilt 2026-12 from the deep platform references (youtube.md, tiktok.md, instagram.md, facebook.md — every value there is sourced from official pages or marked [unconfirmed]). It is loaded into the `platform_rules` table (D1, migration 0033) and runs when a video enters `review`. Rule ids in the table add a platform prefix: T4 on YouTube is `YT-T4`; a letter suffix is a second check under the same rule (`YT-T1S` square frame, `YT-T3F` frame rate, `IG-T6MIN`/`IG-T6MAX` Instagram's length bounds). The table, not this file, is what the gate enforces; this file is the written record.

Verdict levels:
- **PASS** — fine.
- **WARN** — publishable after the reviewer acknowledges it.
- **FAIL** — that platform is skipped for this video; others can still publish.
- **INFO** — context only (account/monetization state).

## 1. Technical checks (video metadata: duration, width, height, fps, codec, size, bitrate)

| # | Platform | Check | Level | Message | Verified |
|---|---|---|---|---|---|
| T1 | all | aspect 9:16 (square allowed on YouTube only) | FAIL | "wrong aspect ratio for {platform}" | 2026-12 |
| T2 | YouTube | resolution ≤ 1080p (hard cap) | FAIL | "over 1080p: YouTube caps Shorts at 1080p" | 2026-12 |
| T3 | all | codec H.264 (or HEVC/VP9/AV1 for FB), AAC audio, 23–60 fps, 4:2:0, closed GOP 2–5 s (FB) | FAIL | "unsupported format for {platform}" | 2026-12 |
| T4 | YouTube | duration ≤ 180 s | FAIL if over | "uploads as a regular video, not a Short" | 2026-12 |
| T5 | Facebook | **3 s ≤ duration ≤ 90 s** (hard range; 60 s as story) | FAIL if outside | "not Reels-compliant on Facebook; posts as a video instead" | 2026-12 |
| T6 | Instagram | 3 s ≤ duration ≤ 180 s (in-app limit; API container accepts to 15 min but > 3 min not recommended to new audiences) | WARN if 180 s < d ≤ 900 s | "over 3 minutes: publishable via API but reach-reduced" | 2026-12 |
| T7 | Instagram | **file ≤ 300 MB** | FAIL | "over Instagram's 300 MB Reel cap" | 2026-12 |
| T8 | TikTok | file ≤ 4 GB | FAIL | "over TikTok's API upload cap" | 2026-12 |
| T9 | Facebook | resolution ≥ 540×960, fps fixed (not variable), AAC-LC 48 kHz stereo ≥ 128 kbps | FAIL | "Reels encoding spec violation" | 2026-12 |
| T10 | Instagram | width ≤ 1920, VBR ≤ 25 Mbps, AAC ≤ 128 kbps | WARN | "encoding above Instagram's spec" | 2026-12 |

## 2. Policy checks

| # | Platform | Check | Level | Message | Verified |
|---|---|---|---|---|---|
| P1 | YouTube | realistic synthetic content or realistic synthetic human voice? → set `status.containsSyntheticMedia = true` in videos.insert | WARN | "disclosure required: set containsSyntheticMedia; YouTube also auto-labels since May 2026" | 2026-12 |
| P2 | TikTok | AIGC label: set `post_info.is_aigc = true` in the publish init (realistic content or synthetic voice) | WARN | "set the AIGC label: unlabeled realistic AI content may be removed or restricted" | 2026-12 |
| P3 | Meta (IG/FB) | set `is_ai_generated = true` on the container/reel (realistic content/voice) | WARN | "since Dec 2 2026 unlabelled realistic AI loses recommendations; repeat offenders lose profile reach" | 2026-12 |
| P4 | all | all sounds from our library with licence recorded? | WARN if not | "unlicensed sound: YouTube blocks >1 min Shorts with active claims" | 2026-12 |
| P5 | all | script topic vs restricted categories | FAIL | "content category not allowed on {platform}" | 2026-12 |

## 3. Monetization checks (video-level)

| # | Platform | Check | Level | Message | Verified |
|---|---|---|---|---|---|
| M1 | TikTok | duration ≥ 61 s | WARN | "under 1 minute: posts fine, earns $0 in Creator Rewards" | 2026-12 |
| M2 | YouTube | similarity to channel's last N videos (topic/structure) | WARN | "inauthentic-content risk: too close to recent uploads; policy explicitly names 'generic or unoriginal templates' and 'highly similar storyline'" | 2026-12 |
| M3 | all | videos already published today on this channel | WARN | "Nth video today: mass-production signal" | 2026-12 |
| M4 | Facebook | duration ≤ 90 s already T5; crosspost note: Egypt is on the Content Monetization country list (invite-only) | INFO | "FB Reels must also be ≤ 90 s; crossposted Reels allowed" | 2026-12 |

## 4. Account checks (INFO)

| # | Platform | Check | Message | Verified |
|---|---|---|---|---|
| A1 | YouTube | in YPP? (Egypt is YPP-eligible; payout threshold EGP 5,000; Feb 2027: new applicants need 1k subs + 8k hours or 20M Shorts views/90 d) | "not in YPP: publishes, no revenue yet" | 2026-12 |
| A2 | TikTok | account + country in Creator Rewards? **eligible countries: US, UK, DE, JP, KR, FR, MX, BR — Egypt/MENA excluded; non-eligible-country views never count as qualified** | "Creator Rewards unavailable for this account's country" | 2026-12 |
| A3 | Instagram | no per-view pay; Egypt not in any IG payout list | "reach platform only" | 2026-12 |
| A4 | Facebook | Content Monetization invite-only | "invite-based: express interest in the Professional dashboard" | 2026-12 |
| A5 | TikTok | app audit passed? | "unaudited: all posts SELF_ONLY, 5 posting users/24 h, private accounts only" | 2026-12 |

## Verdict logic

```
for platform in project.linked_accounts:
  checks = technical(policy(monetization(account)))
  verdict = FAIL if any FAIL else WARN if any WARN else PASS
  publish if not FAIL and (no WARN or reviewer acknowledged)
```

## Publishing capability matrix (confirmed)

| | YouTube | TikTok | Instagram | Facebook |
|---|---|---|---|---|
| Endpoint | `videos.insert` resumable | `/v2/post/publish/video/init/` + chunked PUT | container → media_publish (or rupload resumable) | `video_reels` start → rupload bytes → publish |
| AI label field | `status.containsSyntheticMedia` | `post_info.is_aigc` | `is_ai_generated` (container) | `is_ai_generated` (video_reels) |
| Scheduling | `status.publishAt` (private until then) | draft only | no (do it ourselves) | `video_state=SCHEDULED` + time (10 min–29 d) |
| Rate limit | 100 uploads/day (own bucket) | ~15 posts/day/creator; 6 init/min | 50/24 h (query `content_publishing_limit` live; docs also say 100) | 30 Reels/24 h per Page |
| Token | refresh token, no expiry | access 2 h / refresh 180 d, rotation | long-lived 60 d, refresh ≥24 h | Page token, no timer expiry |
| Analytics | YT Analytics API + video statistics | video/list counts only (no watch time) | media insights (views, reach, watch time) | video_insights (retention, plays, reach) |

## Biggest strategic facts for our plan

1. **TikTok monetization is closed to Egypt-based accounts** (8 eligible countries). If the channels' audience is MENA, TikTok is reach-only. Where the operator can register accounts in eligible markets, that changes — a business decision, not a technical one.
2. **YouTube is the only reliably payable platform** for us (Egypt YPP-eligible, EGP 5,000 threshold), and its inauthentic-content policy is the factory's main existential risk (M2, M3).
3. **Facebook Reels' 90-second cap** means our standard video length must be decided per project: a 2-minute video is a YouTube Short + Instagram Reel, but a Facebook *video post*, not a Reel.
4. **Instagram's 300 MB cap** is far tighter than expected: ~3 min at 1080p must stay well under 25 Mbps to fit.
5. All four platforms now have exact API fields for AI self-labelling — the gate can set them automatically from one per-video flag (realistic scene / synthetic voice).

## Open items for Phase 2

1. Similarity algorithm for M2 (topic embeddings vs hook-pattern list) and N.
2. Reviewer acknowledgement UX: per-WARN tick vs single acknowledge button.
3. Re-verify IG's 50 vs 100 posts/24 h discrepancy in production (read `content_publishing_limit` live).
4. TikTok unaudited mode: decide whether to run private-test posts during development.
5. Confirm FB `fb_reels_*` metric identifiers live and the videos-edge AI-disclosure parameter.
