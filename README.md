<div align="center">

<img src="brand/app-icon.svg" alt="VideosFactory" width="96" height="96" />

# VideosFactory

**A production system for AI-made short videos: a dashboard for people, an MCP server for Claude, and an automatic publisher for YouTube, TikTok, Instagram and Facebook.**

![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)
![D1](https://img.shields.io/badge/D1-SQLite-003B57?logo=sqlite&logoColor=white)
![R2](https://img.shields.io/badge/R2-object%20storage-F38020?logo=cloudflare&logoColor=white)
![Hono](https://img.shields.io/badge/Hono-API-E36002?logo=hono&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![MCP](https://img.shields.io/badge/MCP-server-D97757?logo=anthropic&logoColor=white)
![Remotion](https://img.shields.io/badge/Remotion-render-0B84F3)
![Python](https://img.shields.io/badge/Python-Modal%20GPU-3776AB?logo=python&logoColor=white)
![Vitest](https://img.shields.io/badge/tests-1100%2B-6E9F18?logo=vitest&logoColor=white)

<br />

<img src="public/home/paper-cutout-01.jpg" alt="Paper Cutout style" width="19%" />
<img src="public/home/isometric-cutaway-01.jpg" alt="Isometric Cutaway style" width="19%" />
<img src="public/home/abyss-01.jpg" alt="Abyss style" width="19%" />
<img src="public/home/sports-desk-01.jpg" alt="Sports Desk style" width="19%" />
<img src="public/home/dark-dream-01.jpg" alt="Dark Dream style" width="19%" />

<sub>Frames from five of the eleven starter styles. Every video is motion graphics written as code and rendered with Remotion.</sub>

</div>

> [!NOTE]
> **About this repository.** This is a public snapshot of a system that runs in production for a small team making videos for many channels. The day-to-day work happens in a private repository; this copy has the same code without its git history, and without secrets, account IDs, business plans, research notes and media the team doesn't own. Everything here builds, type-checks and passes its tests on its own.

---

## Contents

- [The problem](#the-problem)
- [What it does](#what-it-does)
- [Architecture](#architecture)
- [How a video gets made](#how-a-video-gets-made)
- [Engineering highlights](#engineering-highlights)
- [Tech stack](#tech-stack)
- [Run it locally](#run-it-locally)
- [Tests and quality checks](#tests-and-quality-checks)
- [Repository map](#repository-map)
- [Deploy your own](#deploy-your-own)
- [Further reading](#further-reading)

---

## The problem

Making one good short video with AI is easy. Making **hundreds** for **many channels**, where every video on a channel looks like the same hand made it, is not. Prompts drift, rules live in someone's chat history, a fix to one channel's look never reaches the next video, and posting by hand to four platforms doesn't scale.

VideosFactory turns that into a system:

- Everything an AI needs to make a video (the channel's concept, its visual style, voice, rules and reusable code) lives in a database **as data**, edited by people in a dashboard.
- Claude connects to the same backend through an **MCP server**, reads a generated _production brief_, writes scripts, renders videos in code and uploads them for review.
- People review, approve and schedule. A cron job checks each video against each platform's rules and **posts it automatically** to YouTube, TikTok, Instagram and Facebook, then reads the stats back.

## What it does

| Area | What's in it |
| --- | --- |
| 🏭 **Production** | Projects (one per channel), a versioned **style** library, global skills, scripts with a review workflow, voiceovers, generated footage, image and sound libraries (~10,000 sounds), videos, source packages and reusable Remotion components |
| 📋 **Production brief** | One document built on demand per project: settings, instructions, the style as numbered binding rules, a generated `theme.ts`, examples, components and skills. It's what Claude works from, and people can read exactly what Claude sees |
| ✅ **Platform checks** | Every video is checked against YouTube, TikTok, Instagram and Facebook rules (length, size, aspect, AI-content disclosure…) from a rules registry with sources and staleness tracking |
| 📤 **Publishing** | OAuth "Connect with…" for every platform, encrypted self-renewing tokens, **Post now** or **Schedule** per channel, retries, failures explained in plain words |
| 📊 **Analytics** | Views, likes, watch time, % watched and subscribers read every 6 hours; filters, charts, breakdowns, CSV export |
| 🤝 **Team** | Users and roles, ideas, tasks, a community feed shared by people and Claude sessions, expenses, an activity log |
| 🤖 **MCP server** | 120+ tools so a Claude session can do everything a person can, except the things only a person should decide (approving, deleting, managing people) |
| 🎙️ **GPU services** | Python apps on Modal: text-to-speech on open voice models with word timing, and image/video generation (FLUX, Wan 2.2), each with credit checks and failover |

<details>
<summary><b>Dashboard pages</b></summary>

<br />

| Area | Pages |
| --- | --- |
| **Work** | Projects (Style, Instructions, Voice, Branding, Scripts, Voiceovers, Videos, Sources, Components, Settings, _What Claude sees_, Distribution) · Ideas · Tasks · Videos |
| **Library** | Styles · Sounds |
| **Workspace** | Publishing · Channel health · Analytics · Community · Accounts · Expenses |
| **Settings** | Configuration (API keys and their credits) · Skills · Claude (instructions and access tokens) · Team |
| **Public** | Landing page at `/`, privacy policy and terms |

Light and dark themes, and a phone layout with a bottom navigation bar.

</details>

---

## Architecture

One Cloudflare Worker serves everything: the React dashboard, the JSON API it calls, and the MCP endpoint Claude calls. **Both doors call the same service layer**, so every rule enforced for a person is enforced for Claude.

```mermaid
flowchart LR
    subgraph Clients
        B["🧑‍💻 Browser<br/>React dashboard"]
        C["🤖 Claude session<br/>(renders with Remotion)"]
    end
    subgraph W["☁️ Cloudflare Worker"]
        S["Static site<br/>(Vite build)"]
        A["/api/*<br/>session cookie"]
        M["/mcp<br/>Bearer token"]
        L["features/*<br/>services · rules · repos"]
        J["Cron jobs"]
        A --> L
        M --> L
        J --> L
    end
    B --> S
    B --> A
    C --> M
    L --> D[("🗄️ D1 (SQLite)<br/>47 migrations")]
    L --> R[("🪣 R2<br/>images, audio, video, sources")]
    C -. "large MP4 via<br/>presigned S3 URL" .-> R
    L --> P["📤 YouTube · TikTok<br/>Instagram · Facebook APIs"]
    L --> E["🎙️ ElevenLabs"]
    L --> MO["⚙️ Modal (Python, GPU)<br/>voices · footage"]
    L --> G["📁 Google Drive<br/>sound library"]
```

**Inside the Worker**, every domain is a feature folder with the same four layers, and an ESLint rule plus a circular-import check keep them honest:

```text
src/worker/features/<name>/
  <topic>.routes.ts    HTTP routes (Hono)          ┐ the two "doors":
  <topic>.mcp.ts       MCP tools                   ┘ parse input, call the service
  <topic>.service.ts   business rules              ← the only place rules live
  <topic>.repo.ts      SQL                          ← the only place SQL lives
  *.test.ts            unit tests next to the code
```

Cross-cutting plumbing (errors, validation, signing, storage, crypto) lives in `src/worker/platform/`, outside services in `src/worker/integrations/`, and the pure rules both the Worker and the React app need (statuses, platform specs, voice choice…) in `shared/domain/`, with response shapes in `shared/contracts/`.

**Scheduled work** runs on Worker cron triggers:

| Schedule | Job |
| --- | --- |
| every 5 min | Post everything that's due; mark stuck posts failed |
| every 6 h | Renew platform tokens, read video stats, check API-key and GPU credits |
| daily | Storage cleanup: delete large files of videos confirmed live everywhere (ships in dry-run mode) |

---

## How a video gets made

```mermaid
sequenceDiagram
    autonumber
    actor P as Person
    participant D as Dashboard (Worker)
    participant C as Claude session
    participant R as R2 storage

    P->>D: Set up a channel: concept, style, voice, rules
    P->>D: Ask for N scripts
    C->>D: get_started, get_script_work
    C->>D: add_scripts
    P->>D: Comment, approve or reject (optional)
    C->>D: get_production_brief (the style is binding)
    Note over C: Voiceover (Modal or ElevenLabs),<br/>footage if needed, Remotion render
    C->>D: add_voiceover, save_video_source, add_video
    C->>R: PUT the MP4 straight to R2 (up to 2 GB)
    D->>D: Platform checks: pass · warn · fail
    P->>D: Approve, then Post now or Schedule per channel
    D->>D: Cron posts what is due, then reads the stats
```

Scripts and videos move through explicit state machines (`draft → review → approved → published`), and a video counts as _published_ only when a platform confirms it's live. Approving is always a person's decision: the MCP layer refuses it unless a person asked for it in the session, and records who asked.

---

## Engineering highlights

**One backend, two kinds of users.** People use a cookie-authenticated JSON API; AI agents use an MCP endpoint with per-machine bearer tokens. Both are thin adapters over the same services, so permissions, validation and history are identical. The MCP layer adds an explicit policy on top: what Claude may do on its own, what it may do only when a person asks (and the request is logged), and what it can never do.

**Security built on Web Crypto, no extra dependencies.**
- Passwords hashed with PBKDF2-SHA256; sessions in `HttpOnly; Secure; SameSite=Lax` cookies; account lockout after repeated failures.
- Platform OAuth tokens encrypted at rest with **AES-256-GCM**, a random IV per value and the value's purpose bound in as authenticated data (`src/worker/platform/token-cipher.ts`).
- Uploads and downloads for agents use **HMAC-signed, expiring links**, and large videos go straight to R2 through **presigned S3 URLs signed with AWS SigV4**, implemented by hand for the Workers runtime (`src/worker/platform/storage.ts`).
- The Google Drive integration uses the narrow `drive.file` scope and also checks every file id against the app's own folder tree.

**Publishing that survives real platforms.** Four different OAuth flows and upload APIs (YouTube resumable upload, Instagram containers that fetch from a signed URL, TikTok's direct post with its mandatory user choices, Facebook Pages), tokens that renew themselves, a queue driven by cron, idempotent retries, and platform errors translated into one sentence on what went wrong and one on what to do.

**Rules as data.** Platform specs and policies live in a registry with a source link per rule and a _stale_ badge after 45 days; a weekly Claude task verifies them and proposes changes for an admin to approve. Channel styles are versioned packages: every save is a new version, each project edits a private copy, and the brief turns the style into numbered binding rules plus a generated `theme.ts`.

**Reproducible videos.** A rendered MP4 is 100+ MB; the code that rendered it is about 0.1 MB. Every video stores its **source package** (deduplicated by content hash, media as pointers), so a video can be re-rendered, edited, translated or remixed later, and the MP4 itself can be deleted to save storage.

**GPU services on Modal.** `services/tts` renders voiceovers on open models (Chatterbox, VoxCPM, Qwen3-TTS…), aligns every word for captions, normalises loudness and uploads the result through signed links. `services/footage` generates stills (FLUX) and clips (Wan 2.2). Both are fire-and-poll jobs deployed to a pool of workspaces, with per-workspace credit checks and automatic failover.

**Built to be worked on by people and AI agents at once.** [`CLAUDE.md`](CLAUDE.md) and [`docs/engineering/`](docs/engineering/README.md) define where code goes and how it's written; a pre-push hook and CI run the full check; `main` is protected and deploys to production on merge; migrations may only add things. Much of the code was written with Claude Code under these rules, and the repo is structured so that an agent can't easily put code in the wrong place.

---

## Tech stack

| Layer | Choice | Why |
| --- | --- | --- |
| Runtime | **Cloudflare Workers** | One deploy for site, API, MCP and cron; no servers; free tier covers a small team |
| API | **Hono** | Small, typed, made for Workers |
| Database | **D1** (SQLite) | Relational data with plain SQL migrations, next to the Worker |
| Storage | **R2** | S3-compatible, no egress fees for serving video |
| Frontend | **React 18**, React Router, **Vite** | Plain CSS with design tokens, light/dark, no UI framework |
| AI interface | **Model Context Protocol** (JSON-RPC over HTTP) | Claude Code connects with one command |
| Rendering | **Remotion** | Motion graphics as React code: diffable, reusable, re-renderable |
| ML services | **Python on Modal** | GPU jobs for TTS, image and video models |
| Voice | **ElevenLabs** + open models | ElevenLabs for Arabic, open models for English and German |
| Tooling | TypeScript (strict), ESLint, Prettier, madge, Vitest, GitHub Actions | One `npm run check` runs everything |

---

## Run it locally

Everything runs offline: Wrangler simulates the Worker, D1 and R2 on your machine. No Cloudflare account or API keys are needed to explore the dashboard.

**Needs:** Node.js 22.12 or newer.

```bash
git clone https://github.com/Kar1mAhmed/VideosFactory-Public.git
cd VideosFactory-Public
npm install
npm run db:local                  # create the local database (applies all migrations)
npm run seed:build                # pack seed/ into the Worker bundle
npm run seed:assets -- --local    # put the starter styles' example frames in local R2
echo "SETUP_CODE=letmein" > .dev.vars
npm run dev                       # builds the site and serves everything on http://localhost:8787
```

Open <http://localhost:8787/projects>, enter the setup code (`letmein`) and create the admin account. The starter library (11 styles, 12 skills, Claude's instructions) installs itself right after.

<details>
<summary><b>Try the MCP server with Claude Code</b></summary>

<br />

1. In the dashboard, open **Settings → Claude** and create an access token.
2. Add the server:

   ```bash
   claude mcp add --transport http videos-factory http://localhost:8787/mcp --header "Authorization: Bearer YOUR_TOKEN"
   ```

3. Start a session with: _"Connect to the videos-factory MCP server and call get_started."_

Claude can now create a project, pick a style, write scripts and read the production brief. Generating voiceovers, footage or posting needs the matching keys (see [Deploy your own](#deploy-your-own)).

</details>

| Command | Does |
| --- | --- |
| `npm run dev` | Build the site and serve everything on `:8787` |
| `npm run dev:api` + `npm run dev:web` | Worker and Vite with hot reload, in two terminals |
| `npm test` | All tests |
| `npm run check` | Everything CI runs: tracked files, format, lint, type check, import cycles, tests, build |

---

## Tests and quality checks

About **1,100 tests in 186 files**, in three Vitest projects:

| Project | Runs in | Covers |
| --- | --- | --- |
| `unit` | Node | Pure rules and helpers, next to the code (`src/worker/**/*.test.ts`, `shared/`) |
| `integration` | the real **Workers runtime** (Miniflare) with a fresh D1 that has every migration applied, and R2 | Whole HTTP and MCP flows: auth, scripts, publishing to every platform (with the platform APIs mocked at `fetch`), uploads, cron jobs, contract tests on API response shapes |
| `ui` | jsdom + Testing Library | React components and pages |

```bash
npm test                    # everything
npm run test:unit           # or test:integration, test:ui
npx vitest run <file>       # one file
```

Tests never reach a real account: every secret is blanked in the test config and outside calls are mocked. `npm run check` (also the CI job on every pull request) runs format, lint, type check of the Worker, the web app and the tests, the import-cycle check, all tests and the production build.

---

## Repository map

```text
.
├── src/
│   ├── worker/                Cloudflare Worker (Hono)
│   │   ├── index.ts           entry: /api, /mcp, static files, cron
│   │   ├── features/<name>/   one folder per domain: routes, MCP tools, service, repo, tests
│   │   ├── platform/          errors, validation, db, storage (SigV4), signing, token cipher
│   │   ├── integrations/      YouTube, TikTok, Meta, Google, ElevenLabs, Modal, Drive
│   │   ├── mcp/               the MCP endpoint and its tool registry
│   │   ├── jobs/              what the cron runs
│   │   └── seed/              installs the starter library
│   └── web/                   React app
│       ├── app/               routes, shell, navigation, auth state, theme
│       ├── ui/                shared components (buttons, fields, dialogs, tables…)
│       ├── features/<name>/   pages, components, API calls and hooks per domain
│       └── styles/            design tokens and one CSS file per component
├── shared/                    used by both sides: contracts/ (API shapes), domain/ (pure rules)
├── migrations/                D1 schema, applied in order
├── tests/                     integration, contract and UI tests, helpers
├── services/                  Python on Modal: tts/ (voices), footage/ (stills and clips)
├── tools/                     Python: the sound library's indexer and Drive sync
├── remotion/                  the renderer's shared code and example compositions
├── seed/                      starter styles, skills and Claude's instructions, as plain files
├── docs/                      architecture, engineering rules, platform specs, decisions
└── CLAUDE.md, AGENTS.md       rules for every person and AI agent working in the repo
```

---

## Deploy your own

<details>
<summary><b>Steps</b></summary>

<br />

1. `npx wrangler login`, then create the resources:

   ```bash
   npx wrangler d1 create videos-factory-db
   npx wrangler r2 bucket create videos-factory-assets
   ```

2. In `wrangler.jsonc`, put the new database id in `database_id`, your account id in `R2_ACCOUNT_ID`, and the address the Worker will have in `PUBLIC_ORIGIN`.
3. Set the secrets you need with `npx wrangler secret put <NAME>`:

   | Secret | For |
   | --- | --- |
   | `SETUP_CODE` | Creating the first admin (only works while there are no users) |
   | `TOKEN_KEY` | Encrypting platform tokens: `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"` |
   | `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Direct uploads up to 2 GB (without them, 95 MB through the Worker) |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Connect with Google (YouTube) |
   | `META_*`, `INSTAGRAM_*`, `TIKTOK_*` | Facebook, Instagram and TikTok, see [docs/connect-platforms.md](docs/connect-platforms.md) |

   ElevenLabs, Modal and Google Drive keys are added later in the dashboard, under **Settings → Configuration**.

4. Deploy:

   ```bash
   npm run db:remote
   npm run seed:assets -- --remote
   npm run deploy
   ```

In the team's setup, a merge into `main` deploys through Cloudflare Workers Builds and applies new migrations first; a failing migration stops the deploy and leaves the previous version live.

</details>

---

## Further reading

| Doc | Covers |
| --- | --- |
| [docs/OVERVIEW.md](docs/OVERVIEW.md) | The idea and the parts of the system |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Code layout, every table, R2 layout, auth and security, every MCP tool |
| [docs/engineering/](docs/engineering/README.md) | Where each kind of code goes, code style, testing, how to add a feature |
| [docs/STYLES.md](docs/STYLES.md) | What a style package is made of and how it's versioned |
| [docs/CLAUDE.md](docs/CLAUDE.md) | How a Claude session connects and works, step by step |
| [docs/platforms/](docs/platforms/README.md) | Platform specs and policies behind the checks |
| [docs/decisions.md](docs/decisions.md) | Why things are the way they are |
| [docs/DESIGN.md](docs/DESIGN.md) | The dashboard's own design system |
| [seed/README.md](seed/README.md) | How starter styles and skills are written |
