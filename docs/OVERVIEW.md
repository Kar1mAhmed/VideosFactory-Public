# VideosFactory: the idea

VideosFactory makes short vertical motion videos for many channels with as little manual work as possible. A person sets up a channel once in the dashboard. Claude then produces videos for it: script, voiceover, motion graphics in code (Remotion), sound, render.

The hard part is consistency. Ten videos for one channel must look like one hand made them, and a change to the look must reach the next video without anyone repeating it in a prompt. So everything Claude needs to know lives in the dashboard as data, not in someone's head or chat history.

## The four parts

| Part | What it does | Status |
|---|---|---|
| 1. Dashboard and production setup | Projects, styles, skills, sounds, scripts, voiceovers, videos, sources, users, and the connection Claude uses | Built (this repo) |
| 2. Publishing | Platform checks on each video (pass, warn, fail), then scheduling and posting it to each platform (a cron every 5 minutes posts what is due) | Built: checks and posting to YouTube, TikTok, Instagram and Facebook |
| 3. Account linking | Connect each project's YouTube, TikTok, Instagram, Facebook accounts | YouTube: Connect with Google (refresh token), several channels per project, connect links for channel owners ([how-to](connect-youtube.md)). Facebook Pages, Instagram, TikTok: Connect with … sign-in, tokens renewed automatically ([setup](connect-platforms.md)); a pasted token still works |
| 4. Analytics | Performance data fed back into what gets made next | YouTube stats read every 6 hours into `publication_stats` (one snapshot per video per day) and shown on Analytics (Mine only for the projects you own; filters by project, platform, channel and posting date; daily gains chart; compare by project, platform or channel; sortable table with chosen columns; CSV export; reads fresh numbers when opened). Feeding them back into instructions: not yet |

## The pieces of part 1

**Project.** One channel. It has a name, a language, a private style, custom instructions and settings (video length, videos per day, voice, audience, tone).

**Style.** A full description of a look: palette, typography, how things are drawn, captions, motion, characters, sound, format, plus written guides and example frames. Styles live in a shared library. A project gets its own private copy, which can be edited freely without touching the library or other projects. See [STYLES.md](STYLES.md).

**Skill.** Working knowledge that applies to every project: how to pace motion, direct a voiceover, mix sound, run a production. Skills are global, editable in the dashboard, and can be switched off.

**Instructions.** Two levels. The Claude page holds the instructions every session reads first. Each project holds its own rules.

**Production brief.** One document the dashboard builds on demand for a project: the project's settings and instructions, its style as binding rules, the guides, the example list and the enabled skills. This is what Claude works from. The "What Claude sees" tab on a project shows it.

## How a video gets made

1. A Claude session connects to the dashboard's MCP endpoint with an access token.
2. It calls `get_started` and receives the working instructions and the list of projects.
3. It calls `get_production_brief` for the project it is working on.
4. It writes and renders the video in the renderer repo, following the style contract.
5. When it builds something reusable (a character rig, a scene set) it records it on the style with `update_style`, so the next video reuses it.

People and Claude edit the same data. Every change to a style or skill is a new version with the author's name, and any version can be restored.

## Access

Accounts use email and password. An admin adds a person and sends them a one-time link to choose a password. Everyone who can sign in sees and edits everything. Admins also manage people and Claude's access tokens, and the channel accounts (Accounts: the email, username, password and phone number each channel is signed up with); passwords are stored encrypted, only admins can reveal one, and every reveal is logged.
