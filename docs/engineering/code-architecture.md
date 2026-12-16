# Code architecture

One repository, three code areas: the Worker (`src/worker`), the website (`src/web`) and what both use (`shared`).

```
Browser ─► src/web  ──HTTP /api──►  src/worker  ─► D1, R2, outside services
Claude  ──────────────MCP /mcp───►  src/worker
                 shared/  (types and pure rules used by both)
```

## Worker

```
src/worker/
  index.ts              assembles the app: mounts routers, error handler, cron entry. No logic
  platform/             building blocks with no business rules
    env.ts              Env (bindings and secrets), AppEnv (Hono variables), Actor
    errors.ts           AppError, fail(), notFound(), forbidden()...
    http.ts             readJson(), file and stream responses, the error handler
    validate.ts         text(), email(), oneOf(), int(), bool(), tags(): the only way input is read
    db.ts               first(), all(), run(), batch(), json columns, paging
    storage.ts          R2: put by content hash, get, serve with headers
    signing.ts          signs and checks a link with a secret it is given (pure; the settings feature holds the secret)
    format.ts           sizes, lengths and counts as text, for Markdown and messages
    public-origin.ts    the dashboard's public address (the PUBLIC_ORIGIN var), for links an outside service fetches
    ids.ts crypto.ts time.ts slug.ts
  features/<name>/
    <name>.repo.ts
    <name>.service.ts
    <name>.routes.ts
    <name>.mcp.ts
    <name>.view.ts
    <name>.test.ts
    index.ts            what other features may use: service functions, types, and shared text or middleware. Never a repo
  integrations/<service>.ts   one file per outside service; plain functions that take a key and return data
  mcp/
    server.ts           JSON-RPC: initialize, tools/list, tools/call, prompts
    registry.ts         collects each feature's tools in a fixed order
    schema.ts           obj(), S(), enumOf(): JSON-schema helpers
    format.ts           json() and toBase64() for tool results
  jobs/                 cron bodies: publish-due.ts, sync-stats.ts, renew-tokens.ts, storage-cleanup.ts
  seed/                 installs the starter library
```

### The four layers of a feature

| File | Job | May import | Must not |
|---|---|---|---|
| `*.repo.ts` | SQL. Takes `db` and plain values, returns rows. One function per query | `platform/db`, its own row types | Throw HTTP errors, call R2 or `fetch`, know about users or actors beyond the ids it stores |
| `*.service.ts` | The rules: validate meaning, decide, call repos, storage and integrations, write the activity log | repos of its own feature, `platform/*`, `integrations/*`, other features' `index.ts`, `shared/*` | Import `hono`, write SQL, build HTTP responses, write Markdown for Claude |
| `*.routes.ts` | HTTP. Read params and body with `platform/validate`, call the service (one use case = one service function), build the view, return `c.json(view satisfies XView)` | its service and view, `platform/http`, `platform/validate`, auth middleware | Hold rules, call a repo, touch `env.DB` or `env.ASSETS_BUCKET` |
| `*.mcp.ts` | MCP tools. Read args, call the same service functions, return Markdown | its service and view, `mcp/schema`, `mcp/format` | Hold rules, call a repo |

`*.view.ts` turns a row into the shape sent out (`imageView(row): ImageView`). The `ImageView` type itself lives in `shared/contracts/images.ts`.

### File names

Every file in a feature folder is `<topic>.<layer>.ts`. The topic is the feature name for the main files; a big feature adds topics (`publishing/publications.service.ts`, `publishing/social.repo.ts`, `settings/keys.service.ts`). The layer says what kind of code is inside, and there is no other suffix:

| Suffix | Holds |
|---|---|
| `.repo.ts` | SQL and row types |
| `.service.ts` | Rules that need `env`: they read or write something |
| `.rules.ts` | Pure rules: no `env`, no I/O. Tested by `.rules.test.ts` |
| `.files.ts` | Reading and writing the feature's files in R2, and the file `Response`s (headers, ranges). The one place outside routes that may build a `Response` |
| `.markdown.ts` | Text written for Claude: tool output, brief sections, the fixed rule texts (`SCRIPT_RULE`) |
| `.view.ts` | Row to wire shape |
| `.routes.ts`, `.middleware.ts` | HTTP |
| `.mcp.ts` | MCP tools |
| `.types.ts` | Internal types shared by the layers of one feature, when they fit nowhere above |
| `.test.ts` | Tests of the file with the same name |

### Conventions every feature follows

- **Signatures:** `(env, input, actor)`. At most three positional arguments; more input goes in one object.
- **Names say the action, not the caller:** `reviseScript`, not `reviseScriptByClaude`. When the dashboard and Claude do different things, the names say the difference in the action (`patchStyle` and `saveStyle`).
- **Services return rows or domain objects; routes and tools build the view.** A route ends in `c.json(view satisfies XView)` with the type from `shared/contracts`.
- **The service that performs an action writes its activity line.** Never a route, never a tool.
- **Repos take the time (`at`) and ids as arguments**, so a batch shares one timestamp, and use `batch()` from `platform/db`.
- **A table has one owner** (`users`, sessions and invites belong to auth; team builds on it). Only the owning feature's repo writes it; others call the owner's service. A repo may JOIN another feature's table read-only for a display field (a name, a count) in its own list query; anything more goes through that feature's `index.ts`.
- **Enumerations are declared once**, in `shared/contracts` or `shared/domain`, and imported everywhere else.

A route and an MCP tool that do the same thing call the same service function. If you find yourself writing a rule in a route or a tool, it belongs in the service.

### Dependencies between features

- Feature A may import from `features/b` (its `index.ts`), never from `features/b/b.repo`.
- No cycles between features at the service level and below (`service`, `rules`, `files`, `markdown`, `repo`): if B's services import A, nothing under A's services may import B. When two features need each other, the shared part moves down into the one that owns the data, or the caller passes what is needed as an argument.
- Routes and MCP tools are the edge. They may call the service of any feature, so a use case that needs two features is composed in the higher feature's service (publishing builds on media, never the other way round) and called from whichever route or tool needs it.
- `platform/` and `integrations/` import nothing from `features/`.

### Context

Service functions never see a Hono context. They take `env: Env` first, then their input, then `actor: Actor` last when the action is logged or depends on who asks:

```ts
export async function archiveImage(env: Env, id: string, actor: Actor): Promise<void>
```

Routes pass `c.env` and `actorOf(c.get("user"))`, MCP tools receive `env` and the token's actor from the server, cron jobs build a `system` actor. Repo functions take `db: D1Database` first.

### Errors

Throw `fail(status, message)` (an `AppError`) from a service. The message is written for the person who will read it: what is wrong and what to do. The error handler in `platform/http.ts` turns it into `{ error }` for the API and into a tool result for MCP. Never catch an error only to rethrow a vaguer one.

## Shared

```
shared/
  contracts/<feature>.ts   types that cross the wire: views, request bodies, enums as const arrays
  domain/<topic>.ts        pure rules both sides run: style, captions, branding, platforms, publishing, voice
```

Nothing in `shared/` imports from `src/`. Nothing in it touches the network, the DOM or the database.

## Web

```
src/web/
  main.tsx
  app/                  App.tsx (the route table only), pages.ts (the lazy page registry), Shell, nav,
                        AuthProvider, ThemeProvider. The only folder that knows every feature
  ui/                   the kit: one reusable component per file, with no knowledge of any feature
  lib/
    http.ts             request(), sendFile(), ApiError. The only place that calls fetch
    query.ts            the cache: useQuery, invalidate, setQueryData, optimisticUpdate, prefetchQuery
    hooks/              useAction, useUrlState, useUrlFields, useLocalState, useSessionUrlFlag, useServerDraft, useRefreshWhile,
                        useShowMore, useCopy, useDocumentTitle, useHotkey
    format.ts           dates, sizes, durations, counts
  features/<name>/
    index.ts            the feature's public surface (see below)
    api.ts              the feature's calls and query keys: `listImages()`, `IMAGES_KEY`. Types from shared/contracts
    labels.ts           the words and tones for the feature's enums, as `Record<Enum, …>`
    hooks.ts            feature hooks (a `hooks/` folder past about 150 lines)
    pages/              route components
    components/         pieces used by those pages, one component per file
    <topic>.ts          pure helpers (kebab-case), tested by `<topic>.test.ts`
  styles/
    tokens.css          every design value, light and dark
    base.css            reset, type, layout primitives
    ui/<Component>.css
    features/<name>.css
```

| Layer | May import | Must not |
|---|---|---|
| `ui/` | `lib/`, other `ui/`, `shared/` | Import a feature or `app/`, call the API |
| `lib/` | `shared/` | Import `ui/`, a feature or `app/` |
| `features/x/` | `ui/`, `lib/`, `shared/`, another feature's `index.ts` | Import another feature's inner files, import `app/`, call `fetch` |
| `app/` | everything | Hold feature logic |

### A feature's public surface

A feature folder is private except its `index.ts`. Other features and `app/` import only `features/<name>`. An `index.ts` exports four kinds of thing and nothing else:

- **Code-split modules** made with `lazyModule` (`lib/lazy.ts`): the feature's route pages and the components other features show lazily. Normally one per feature.
- **Small components** another feature shows inline (`PlatformStrip`, `StyleThumb`).
- **Labels and pure helpers** another feature needs (`languageLabel`).
- **Read calls and their query keys** another feature shares (`listProjects`, `PROJECTS_KEY`), so each endpoint is called from exactly one `api.ts` and cached under one key.

An `index.ts` sits in the first-load chunk, so it must stay cheap: it never re-exports a large component or a module that does work when it loads. Run `npx vite build` and compare the entry chunk when you add to one.

### Data, actions and state

- **Reading:** `useQuery(key, fetcher)` from `lib/query.ts`, wrapped in `QueryState` with a skeleton. Cached data shows at once on a return visit and refreshes in the background. The key is the API path (with its query string); the owning feature exports it.
- **Changing:** `useAction(fn, { success })` gives the pending state for the button and a toast, and ignores a second click while the first runs. After a change, update the cache: `setQueryData` when the server returned the new record, `invalidate(prefix)` otherwise. Optimistic updates only where a failure is cheap to undo; never for anything that posts to a platform.
- **A form that edits server data** starts from the server's value, takes newer server data while it has no unsaved change, keeps the person's draft once it has, and sends only the fields that changed. It never remounts because a background refresh arrived.
- **State that should survive a reload or be shared by a link** (filters, sort, page, the open record, the open tab) lives in the URL through `useUrlState` (one key) or `useUrlFields` (several keys in one change).
- **A page keyed by an id** resets its local state when the id changes.
- **A dialog that sends a request** stays open with a pending button until it succeeds; on failure it keeps the input and shows the error.

### Pages

A page file reads the URL, loads data through the feature's `api.ts`, and lays out components. Past about 250 lines, split it: a form, a table, a dialog each become a file in `components/`. Every list page has the same parts in the same order: `PageHead`, `Toolbar`, `QueryState` with a skeleton, an `EmptyState` that offers the next step, paging.

### Styling and themes

- `tokens.css` defines semantic variables (`--surface`, `--text`, `--border`, `--tile-lilac`...) twice: `:root` (light) and `:root[data-theme="dark"]`.
- Components use variables only. A hex or `rgb()` value anywhere else is a lint error. Colours that are data (a style's palette, the brand presets) live in the two declared data files.
- The theme is Light, Dark or Match system, chosen in Account → Appearance, saved on the user and mirrored in `localStorage` (`vf:theme`). `index.html` sets `data-theme` before first paint.
- Inline `style` is for values computed at run time, passed as CSS variables (`style={{ "--w": pct }}`). Everything else is a class.
- A feature's CSS styles only that feature's markup. A look two features share becomes a kit component.
- Features use kit controls (`Button`, `Field`, `Input`, `Select`, `Menu`, `Modal`...), never a raw `<button>` or `<input>`.

## What keeps it this way

`npm run check` runs the format check, lint, typecheck, the cycle check, every test and the build; it runs in the pre-push hook and in CI. Inside it:

| Guard | Enforces |
|---|---|
| ESLint import boundaries (`eslint.config.js`) | The layer tables above, on the Worker and the web |
| `npm run format:check` (Prettier) | One formatting for the dashboard's code |
| `npm run check:cycles` (madge) | No circular imports in `src/worker` and `shared` |
| `src/worker/architecture.test.ts` | File names by layer, tests next to their file, no cycle between features, tools defined in `*.mcp.ts`, every `c.json` typed by a contract, no `newId(`/`now(` in a repo, one feature writing each table |
| `src/web/architecture.test.ts` | Features meet only through `index.ts`; `ui/` and `lib/` import no feature |
| `src/web/styles/css-classes.test.ts` | No CSS class that no component uses |
| `src/web/styles/contrast.test.ts` | Text and its background keep WCAG AA contrast in light and dark |
| `tests/contract/` | The MCP tool list and prompts, the route table, the auth gate of every route, and the JSON of every dashboard endpoint, byte for byte |

When a guard fails, fix the code. Change the guard only when the rule itself changes, in the same commit as this document.

## Where things go

| You are adding | It goes in |
|---|---|
| A query | The feature's `*.repo.ts` |
| A rule ("a video needs captions before review") | The feature's `*.service.ts`, with a unit test |
| An endpoint | The feature's `*.routes.ts`, its types in `shared/contracts`, a call in the web feature's `api.ts` |
| An MCP tool | The feature's `*.mcp.ts`, listed in `mcp/registry.ts` |
| A call to an outside service | `integrations/<service>.ts` |
| A scheduled task | `jobs/`, wired in `index.ts` and `wrangler.jsonc` |
| A button, dialog, table used by more than one feature | `src/web/ui/` |
| A formatter (date, size) | `src/web/lib/format.ts` |
| A colour or spacing value | `src/web/styles/tokens.css` |
| A table or column | A new file in `migrations/`, never an edit to an old one |
