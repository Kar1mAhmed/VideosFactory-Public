# Analytics data per platform

What each platform's API gives about a posted video and a channel, which permission (scope) it needs, and what the dashboard collects today with the permissions its connections already ask for. Claude reads the stored figures with `get_video_stats`, `list_video_stats`, `get_video_comments` and `get_channel_stats` ([../CLAUDE.md](../CLAUDE.md)); nothing there calls a platform live.

The same facts are in code, in `src/worker/features/analytics/video-stats.rules.ts` (`VIDEO_AVAILABILITY`, `CHANNEL_AVAILABILITY`, `COMMENT_AVAILABILITY`): the tools print a missing figure as **n/a** with the reason from those tables, never as 0. Change both together.

Sources: the platform files in this folder (youtube.md section 8, instagram.md section 8, facebook.md section 8, tiktok.md section 8) and the official pages they cite. Written 2026-12-13.

## How it is collected

The stats cron (`src/worker/jobs/sync-stats.ts`, every 6 hours) and the Analytics page's refresh call `syncStats`, which reads every **connected** YouTube channel, Instagram account and Facebook Page (`features/analytics/collect.service.ts`). Each read stores:

| Table | What | Kept |
|---|---|---|
| `publication_stats` | One row per publication per day (UTC): lifetime totals at that day's last reading. Migration 0015, extended by 0045 with `saves`, `reach`, `retention` | Every day: the history |
| `channel_stats` | One row per account per day: followers, channel views, videos | Every day |
| `publication_comments` | The newest top-level comments of a video, as the platform returned them | Updated when read again |
| `publication_comment_reads` | When a video's comments were last read, the comment count then, and the error if the read failed | One row per publication |

Limits per account per run (`READ_CAPS` in `video-stats.rules.ts`), to stay inside the rate limits:

- YouTube: all posted videos' counts in batches of 50 (1 quota unit each), one Analytics report, then retention curves for at most 5 videos (videos 3+ days old, each read once a week), then comments for at most 10 videos whose comment count changed (newest 100 top-level comments, 1 unit each), then the channel (1 unit).
- Instagram and Facebook: at most 25 Reels per run, the ones read least recently first, one or two calls each; then the account (1 call).
- A part that fails is recorded (the account's `stats_error`, or the publication's comment read) and the rest is still stored. A comment read refused for the connection's permissions is not retried until the comment count changes.

## YouTube

Connection scopes (`integrations/google.ts`): `youtube.upload`, `youtube.readonly`, `yt-analytics.readonly`.

| Figure | API | Scope | Collected |
|---|---|---|---|
| Views, likes, comments (count) | Data API `videos.list` `part=statistics` | `youtube.readonly` | Yes, every run |
| Shares, minutes watched, average view duration, average % watched, subscribers gained | Analytics API `reports` (`dimensions=video`) | `yt-analytics.readonly` | Yes, every run (lags 2-3 days) |
| Retention curve | Analytics API `audienceWatchRatio` by `elapsedVideoTimeRatio`, one video per call | `yt-analytics.readonly` | Yes, 10 points, weekly per video |
| Engaged views, subscribers lost, revenue | Analytics API | revenue needs `yt-analytics-monetary.readonly` | No: not asked for (engaged views and subscribers lost could be added to the same report) |
| Saves, reach | none | | Not available on YouTube |
| Comment text | Data API `commentThreads.list` | Google documents `youtube.force-ssl` for authorized calls; public comments also work with an API key | **Attempted** with the channel's token (`youtube.readonly`). If Google refuses the scope, the refusal is stored and `get_video_comments` says so. Getting comments for sure needs either `youtube.force-ssl` (a scope that can also write: not added without the owner's decision) or a Data API key for public videos |
| Channel subscribers, views, videos | Data API `channels.list` `mine=true` | `youtube.readonly` | Yes, every run (subscribers n/a when the channel hides them) |

## Instagram (Reels)

Two kinds of connection:

- **Instagram Login** (`platform-auth.ts`): `instagram_business_basic`, `instagram_business_content_publish`, `instagram_business_manage_insights`. Read on `graph.instagram.com`.
- **Through a Facebook Page**: the Facebook sign-in asks for `instagram_manage_insights`, and the stored scope (`via_facebook,...`) lists the Instagram permissions the person actually granted (`GET /me/permissions` at sign-in). With it, insights are read; accounts connected before it was asked for have none until connected again. Read on `graph.facebook.com`.
- A token pasted by hand counts as having no insights permission unless its stored scope says so.

| Figure | API | Permission | Collected |
|---|---|---|---|
| Likes, comments (count) | media fields `like_count`, `comments_count` | basic | Yes, every connection |
| Views, reach, shares, saves, average watch time, total watch time | `GET /{media-id}/insights` `views,reach,likes,comments,shares,saved,ig_reels_avg_watch_time,ig_reels_video_view_total_time` | `instagram_business_manage_insights` / `instagram_manage_insights` | Yes when the connection holds it (Instagram Login); **n/a** through a Facebook Page |
| % watched, retention curve, followers gained per Reel | none for Reels | | Not available |
| Comment text | `GET /{media-id}/comments` | `instagram_business_manage_comments` / `instagram_manage_comments` | **Not collected**: the connection does not ask for it |
| Followers, media count | account fields `followers_count`, `media_count` | basic | Yes |
| Account views, reach (daily) | `GET /{ig-user-id}/insights` | insights permission | Not collected yet |

Insights can lag up to 48 hours; a fresh Reel's 0 may be "not yet".

## Facebook (Page Reels)

Connection permissions (`platform-auth.ts`): `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `read_insights`, `business_management` (plus the Instagram ones). The Page token is used. Video insights need `read_insights`: without it Facebook answers `(#200) read_insights permission missing`, shown on the Analytics page, and the Page must be connected again.

| Figure | API | Permission | Collected |
|---|---|---|---|
| Views (plays), reach, average time watched, total time watched, likes (reactions), comments, shares, retention graph | `GET /{video-id}/video_insights` with no `metric` list, so Facebook returns every metric it has for the video (it refuses the whole call when one asked-for name is invalid, and Reels do not report the `total_video_*` names plain videos do). Read in order: `fb_reels_total_plays`, `blue_reels_play_count` or `total_video_views`; `post_impressions_unique`; `post_video_avg_time_watched` or `total_video_avg_time_watched`; `post_video_view_time` or `total_video_view_total_time`; `post_video_likes_by_reaction_type`, `post_video_social_actions` or `total_video_stories_by_action_type`; `post_video_retention_graph` or `total_video_retention_graph` (`facebookReelFigures` in `meta-stats.ts`) | `pages_read_engagement`, and the person who connected must have the ANALYZE task on the Page | Yes (retention cut to 10 points). A figure Facebook does not return is n/a. If Meta refuses, the error is on the account |
| Saves, % watched, followers gained per Reel | none | | Not available |
| Comment text | `GET /{video-id}/comments` | `pages_read_user_content` | **Not collected**: the connection does not ask for it |
| Page followers | Page field `followers_count` | `pages_read_engagement` | Yes |
| Page views and other Page insights | `GET /{page-id}/insights` | `read_insights` | Not collected yet |

## TikTok

Connection scopes (`platform-auth.ts`): `user.info.basic`, `video.publish`. Nothing about a posted video can be read with them, so TikTok accounts are not read at all.

| Figure | API | Scope | Collected |
|---|---|---|---|
| Views, likes, comments (count), shares | Display API `POST /v2/video/query/` | `video.list` | **Not collected**: scope not asked for |
| Followers, video count | `GET /v2/user/info/` `follower_count`, `video_count` | `user.info.stats` | **Not collected**: scope not asked for |
| Watch time, % watched, retention, saves, reach | none in the Display API | | Not available |
| Comment text | none for apps (Research API only) | | Not available |

## Adding a figure that needs a new permission

A new scope changes the sign-in every account owner sees, may need the platform's app review, and existing connections keep the old grant until they reconnect. It needs the owner's OK. Then, in one change: add the scope to the connect flow (`integrations/google.ts` or `integrations/platform-auth.ts`, and the Meta app or TikTok app settings), read the figure in `integrations/*-stats.ts` and `collect.service.ts`, update the availability tables in `video-stats.rules.ts`, this page, `public/privacy.html` when it names scopes, and the tests.
