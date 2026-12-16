# Connecting YouTube channels

Videos Factory uploads approved videos to YouTube channels. A project can have several channels, and each channel posts for one project. Each project manages its own channels on its **Distribution** tab (open the project, then **Distribution**). **Publishing → Channels** shows an overview of every project's channels and which projects have none.

## Two ways to connect a channel

**1. You own the channel (admins).** On the project's Distribution tab, click **Connect a channel I own**. Sign in with the Google account that owns the channel, pick the channel if Google asks, and allow every permission.

**2. Someone else owns it (a friend, a client).** They do not need a dashboard account.

1. On the project's Distribution tab, type who the link is for (e.g. "Ahmed's channel") and click **Create connect link**.
2. Click **Copy message with instructions** and send it to them privately (WhatsApp, email). The link is shown only once.
3. They open the link, click **Sign in with Google**, and pick their channel. The page explains every step in Arabic and English.
4. The channel appears in the project's YouTube list, with "Connect link: <label>" as who connected it.

A link works for **7 days**, and for any number of channels, so one person can connect all their channels with it. Cancel it under **Connect links** when it is no longer needed. Anyone with the link can connect a channel to that project, so send it only to the person it is for.

## What the channel owner sees

- **"Google hasn't verified this app"**: expected, because our app is internal and not reviewed by Google. They click **Advanced**, then **Go to Videos Factory**.
- **A channel picker**: when one Google account manages several channels (brand accounts), Google asks which one. To connect another, open the link again and pick the next one.
- **Permission checkboxes**: they must tick all of them. Without upload permission the connection is refused with a message saying so.

We ask for three permissions: upload videos, read the channel's name, and read statistics of our videos (for the metrics stage). The channel owner can remove access at any time at [myaccount.google.com/permissions](https://myaccount.google.com/permissions); the channel then shows an error here and needs reconnecting.

## Choosing where a video is uploaded

When you approve a video under Publishing → **To review**, **Upload to** lists the channels of the video's project, ticked. Other projects' channels are under **Show other projects' channels**, unticked; tick them to upload there too. Each channel gets its own publication, so the same video can go to several channels.

## Which channels are connected

A project's Distribution tab lists its channels with their status and whether the token renews itself. **Publishing → Channels** lists every project with its channels, how many videos are live, scheduled or failed on each, and the platforms with no channel; click a channel to see its videos. To move a channel to another project, use **Move to…** on its row.

## Stats (Analytics page)

Every 6 hours the stats job reads each posted video from its channel: views, likes and comments from the YouTube Data API (live), and watch time, average % watched, shares and subscribers gained from the **YouTube Analytics API** (2–3 days behind). The Analytics page also asks for a fresh read when it opens and every 10 minutes while it stays open; the server skips channels read in the last 15 minutes, so this costs little quota. **Refresh** reads them at once (skipping only channels read in the last minute); any member can use it. One snapshot per video per day is kept in `publication_stats`: the page turns those into views gained per day, per video trends and "last 7 / 30 / 90 days" totals compared with the period before. A posted video YouTube no longer returns (the channel deleted it or made it private) is not reported as a problem: the read records when it went missing, keeps its last numbers, and the Analytics page tags it **Not on YouTube**. If it comes back (made public again), the tag clears on the next read.

The Analytics API must be enabled once in Google Cloud: **APIs & Services → Library → YouTube Analytics API → Enable** (same project as the OAuth client). Until then, the live numbers still work and Analytics shows the reason next to the channel.

## Troubleshooting

| Message | What to do |
|---|---|
| Google did not return a refresh token | Remove Videos Factory at myaccount.google.com/permissions, then connect again. |
| Upload permission was not granted | Connect again and tick every box. |
| This Google account has no YouTube channel | Sign in with the account (or brand account) that owns the channel. |
| Could not renew the YouTube token ... Reconnect | Access was removed or expired: click **Reconnect** (or send a new link). |
| This link has expired / was cancelled | Create a new connect link. |
| Enable "YouTube Analytics API" in Google Cloud (on Analytics) | Enable it in APIs & Services → Library, then **Refresh**. |

## Setup (once, already done)

The Google OAuth client lives in Google Cloud (Google Auth Platform). It needs the redirect URI `https://<your-dashboard-host>/api/oauth/google/callback`, a published consent screen ("In production", so refresh tokens do not expire after 7 days), and the Worker settings `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. The code is in `src/worker/integrations/google.ts`, `src/worker/features/publishing/invites.service.ts` and `src/worker/lib/connectPage.ts`.
