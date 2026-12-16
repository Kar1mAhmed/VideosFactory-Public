# Stay paid, stay safe: the platform rules framework

Every video the factory makes should be able to earn money, and no channel should be limited, demonetized or closed because of a platform rule. Platform rules change several times a year, so this is not a one-time check: it is a loop that keeps running.

The framework has five parts. Each one has an owner, a place in the dashboard and a rhythm.

| #   | Part                  | What it protects                                                             | Where it lives                                                                   | Rhythm                                                                  |
| --- | --------------------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| 1   | Rules registry        | The truth about each platform's rules, with source and date                  | `platform_rules` table (Rules page), `docs/platforms/*.md` as the written record | Changes only through part 2 or a person                                 |
| 2   | Rule watcher          | The registry stays current                                                   | Scheduled Claude task, weekly                                                    | Every Monday                                                            |
| 3   | Monetizable by design | Every new series can earn before its first video                             | `monetizable-by-design` skill, project setup                                     | Once per project, and on each style change                              |
| 4   | Video gate            | Each video is safe on each platform before it publishes                      | `video_checks` (exists), review card                                             | Every video, on entering review and before publish                      |
| 5   | Channel health        | Channels are not drifting into a strike, a demonetization or a reach penalty | Publishing → Channel health page, activity feed, `get_channel_health`            | Every 6 hours (after the stats sync) and on every read, reviewed weekly |

Owner of the whole loop: the publishing owner (Mos). Every rule change is approved by a person before the gate enforces it.

## Where the money actually is (2026-12)

This decides what the framework protects first. Re-check it in the weekly watch.

- **YouTube: the only platform that pays Egypt-based channels reliably.** YPP is open to Egypt (payout threshold EGP 5,000). The biggest risk is the _inauthentic content_ policy (renamed from repetitious content, July 2025): it judges the whole channel, and names "generic or unoriginal templates" and "highly similar storylines". A channel that fails it loses YPP entirely, not one video.
- **TikTok: reach only for Egypt accounts.** Creator Rewards is limited to 8 countries; Egypt and MENA are excluded, and views from non-eligible countries never count. Videos under 61 s earn nothing even where it is open.
- **Facebook: invite-only Content Monetization.** Egypt is on the country list; apply through the Professional dashboard. Reels must be 3 to 90 s.
- **Instagram: no per-view pay** for Egypt. Reach and brand only.

So: protect YouTube monetization first, use the others to grow the audience, and never let a reach platform's habits (very high volume, reused templates) leak into the YouTube channel.

## 1. Rules registry

Each rule is one row, editable on the Rules page without a deploy:

| Field          | Meaning                                                              |
| -------------- | -------------------------------------------------------------------- |
| `id`           | Stable id, e.g. `YT-M2` (matches rules-matrix.md)                    |
| `platform`     | youtube, tiktok, instagram, facebook, or all                         |
| `kind`         | technical, policy, monetization, account                             |
| `level`        | fail, warn, info                                                     |
| `params`       | JSON: the numbers the check uses (e.g. `{"maxSeconds": 90}`)         |
| `message`      | What the reviewer sees                                               |
| `source_url`   | The official page the rule comes from                                |
| `source_quote` | The exact sentence on that page (short), so a change can be detected |
| `verified_at`  | When a person or the watcher last confirmed it                       |
| `status`       | active, proposed (from the watcher, waiting for approval), retired   |

The check _logic_ stays in code (`shared/domain/platforms.ts`); the _numbers, levels, messages and on/off_ come from the table, so a changed limit or a new warning needs no deploy. A rule whose `verified_at` is older than 45 days shows as "stale" on the Rules page.

**Built** (migration 0033, `src/worker/features/publishing/platform-rules.*.ts`, page `/publishing/rules`): the table also keeps `uid` (the row; a rule has at most one active row), `title`, `reason` and `retire` (a proposal to switch the rule off), `created_by` and a fourth status, `rejected`, for proposals a person turned down. The code defaults are in `shared/domain/platform-rules.ts`; a rule with no row uses them. Admins edit, switch rules on or off and approve or reject proposals; approving re-checks every video in review. The watcher's MCP tools are `list_platform_rules`, `propose_rule_change` and `mark_rules_verified` (for rules found unchanged). Details: ARCHITECTURE.md, "Platform rules and the video gate".

## 2. Rule watcher (weekly)

A scheduled Claude task, every Monday:

1. For each active rule, open `source_url` and look for `source_quote`. Also read the change feeds: YouTube Help "What's new" and Creator Insider, YouTube monetization policies, TikTok newsroom and Creator Rewards page, Meta Transparency Center and the Facebook/Instagram partner monetization policies.
2. Classify each finding: **unchanged** (update `verified_at`), **changed** (the quote or number differs), **new** (a policy that affects us and has no rule yet), **source gone** (page moved).
3. For anything changed or new, write a **proposed** rule row and open a pull request that updates `docs/platforms/*.md`. Then post one summary in the dashboard (activity feed, and the Community page once it exists): what changed, which rule, which videos or channels it affects.
4. A person approves on the Rules page. Only then does the gate enforce it.

The watcher never changes an active rule by itself and never blocks publishing on its own.

## 3. Monetizable by design (per project)

Before a series makes its first video, it passes the `monetizable-by-design` checklist (the skill of that name). In short:

- **Original:** our own script and our own narration or character; no reuploaded clips, no reading someone else's text over stock footage.
- **Transformative:** every video adds commentary, a story, a joke or an explanation; footage and photos support it, they are not the content.
- **Varied:** the format is fixed but the structure is not identical every time: hooks, beats and visuals change per episode. No two videos in a row from the same template with only the words swapped.
- **Licensed:** every sound, image and clip is from our libraries with a recorded licence, or made by us.
- **Labelled:** the style says whether it is realistic (real photos, AI footage or people, a cloned or realistic voice). Realistic styles set the AI label on every platform.
- **Paced:** a sustainable upload rate per channel (default at most 2 a day on YouTube), never bursts.
- **Safe topics:** nothing in a platform's restricted categories; advertiser-friendly language in titles and the first seconds.
- **Lengths:** the project's target length is chosen per platform: 61 s or more where TikTok pays, 90 s or less for Facebook Reels.

## 4. Video gate (exists; to extend)

`video_checks` already stores a verdict per video per platform (see rules-matrix.md). Extensions:

- Read levels, numbers and messages from the rules registry.
- `photorealistic` and the synthetic-voice flag come from the **style** (`realistic: true` on styles with real photos, AI footage or realistic voices), not a hard-coded `false`. The publisher sets `containsSyntheticMedia`, `is_aigc` and `is_ai_generated` from it.
- Each finding links to its rule and source.

**Built:** the style token `disclosure.realistic` (style editor, "AI label") drives `photorealistic`; a voiceover counts as a synthetic voice; `needsAiLabel()` decides, and the four publishers send that decision. Each finding carries its rule id and source, linked from the review card.

## 5. Channel health (built)

**Publishing → Channel health** (`/publishing/health`) has one row per connected channel. It is computed on every read; the facts no platform API gives are entered by a person (admins) in the channel's dialog. Code: `shared/domain/channel-health.ts` (the rules), `src/worker/features/publishing/health.*.ts`, tables `channel_health` and `channel_incidents` (migration `0034_channel_health.sql`).

| Column               | Where it comes from                                                                                                                                                                                                                                                                                                                               |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Monetization         | Set by hand. YouTube: not set, not eligible yet, eligible, applied, in YPP, suspended (the Data API has no YPP field: read it in YouTube Studio, Earn). Facebook: not invited, invited, expressed interest, monetized, suspended. TikTok and Instagram are always **reach only** (Creator Rewards excludes Egypt; Instagram has no per-view pay). |
| Strikes and warnings | Entered by hand from the platform's notice, with its date and a note. Each counts for 90 days from its date, or until a person resolves it (expired, appealed, removed).                                                                                                                                                                          |
| Pace                 | Posted uploads in the last 24 h and 7 days against the channel's limit: default 2 a day on YouTube and 3 elsewhere, 7 times that a week. An admin can set a channel's own daily limit.                                                                                                                                                            |
| Originality          | The last 10 posted videos: each script's highest `scriptOverlap` with another of them, averaged.                                                                                                                                                                                                                                                  |
| Posted with WARN     | Of the last 30 posted videos, how many had a WARN verdict for that platform in `video_checks`.                                                                                                                                                                                                                                                    |

Status, worst reason first:

- **Red:** an active strike; monetization suspended; over the week's upload limit; average overlap 60% or more (the gate's own M2 threshold); half or more of the posted videos with WARN (from 4 videos).
- **Amber:** an active policy warning; over the daily limit; overlap 40% to 60%; a quarter or more posted with WARN; the connection needs attention.
- **Green:** none of these.

When a channel's status changes it is stored, and a turn to amber or red (or back to green) writes one line in the activity feed ("YouTube channel X turned red: ..."). The stats cron (every 6 hours) recomputes every channel after reading stats, so the line appears even when nobody opens the page.

Claude checks before publishing with the MCP tool **`get_channel_health`** (a project's channels, or one channel id). The publishing instructions in every brief tell a session to call it: a red channel gets nothing new until a person fixes the reason, and amber reasons are said and worked around (a different hook and structure for overlap, a later slot for pace).

Not covered yet: posts recorded by hand (manual posts name a platform, not a channel) are not counted in pace or WARN share.

## How a rule change flows

```
platform changes a page
  -> Monday: watcher finds it, writes a proposed rule + docs PR + one dashboard post
  -> owner reviews on the Rules page: approve / edit / reject
  -> approved: gate uses it from the next check; affected videos are re-checked
  -> channel health shows the effect
```
