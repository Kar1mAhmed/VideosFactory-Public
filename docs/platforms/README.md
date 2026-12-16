# Platform data (Phase 1: collect)

Everything the Compatibility & Monetization Gate needs to know about the four target platforms: technical specs, publishing APIs, AI-content policies, monetization rules, and analytics APIs.

**Every rule in here carries a "verified" date.** Platform rules changed repeatedly through 2025 and 2026 (YouTube's inauthentic-content policy July 2025, YPP thresholds Feb 2027, Meta's label enforcement Dec 2026, Facebook program merge Aug 2025). Before any rule is enforced in code, check it is still current, and update the date here when it changes.

## Files

| File | Platform |
|---|---|
| [youtube.md](youtube.md) | YouTube (Shorts) |
| [tiktok.md](tiktok.md) | TikTok |
| [instagram.md](instagram.md) | Instagram (Reels) |
| [facebook.md](facebook.md) | Facebook (Reels) |
| [analytics-data.md](analytics-data.md) | What each platform's API gives about a posted video and a channel, the permission each figure needs, and what the dashboard collects |
| [rules-matrix.md](rules-matrix.md) | The combined rule table the gate runs, with verdict logic |
| [FRAMEWORK.md](FRAMEWORK.md) | How the rules stay current and channels stay paid: registry, weekly watcher, project checklist, gate, channel health |

## How this is used

Phase 1 of the plan is data collection: this folder. The gate's rules are in the `platform_rules` table in D1 (migration 0033, editable without a deploy on Publishing > Rules; see FRAMEWORK.md) and a `video_checks` table stores the per-video per-platform verdicts. The review queue shows the verdict card; publishing blocks only on FAIL.

## What "verified" means here

A rule is **confirmed** only when an agent opened the official documentation page and read the value there; such facts are marked official in the platform files. Everything else is marked [unconfirmed] and must be re-verified before coding against it.

Key corrections from the deep pass (2026-12): YouTube upload quota is a 100-uploads/day bucket (not 1,600 units); the exact AI-label fields exist on all four platforms (`status.containsSyntheticMedia`, `post_info.is_aigc`, `is_ai_generated`); Instagram Reels cap 300 MB and 3 min in-app / 15 min API; Facebook Reels are 3–90 s; TikTok Creator Rewards is limited to 8 countries (Egypt excluded). See [rules-matrix.md](rules-matrix.md) for the strategic consequences.
