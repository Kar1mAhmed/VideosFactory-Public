# Testing

`npm run check` runs everything a merge needs: the tracked-files guard (no video work, media or file over 1 MB in git, see [local-files.md](local-files.md)), the seed bundle (a generated file the code imports), format check, lint, typecheck, import cycles, tests, build. It must pass before every push; the pre-push hook and the pull-request check (`.github/workflows/check.yml`) both run it. The Cloudflare build that deploys `main` runs only `npm run build`, so the check on the pull request is the gate: `main` is a protected branch on GitHub that requires the `check` job to be green, for admins too, and refuses direct pushes. (GitHub: Settings, Branches. A pull request from a fork gets its check only when the repository allows workflows on fork pull requests.)

| Command | What it runs |
|---|---|
| `npm run lint` / `npm run lint:fix` | ESLint, including the import boundaries of the Worker and the web, no colour values in web code, and kit-only controls in web features |
| `npm run format` / `npm run format:check` | Prettier over the dashboard's code and config. `format` rewrites, `format:check` only reports and is the first step of `check` |
| `npm run typecheck` | `tsc` for the Worker, the web, the tests and the config files (`typecheck:app` is the Worker and the web only, as the build runs it) |
| `npm run check:cycles` | `madge`: no import cycle in the Worker or in `shared/` |
| `npm test` | All tests once (builds the seed bundle first) |
| `npm run test:unit` / `test:integration` / `test:ui` | One Vitest project |
| `npm run test:watch` | Tests on change |
| `npm run check` | All of the above, then `npm run build` |

## Kinds of test

| Kind | Where | Runs in | Use it for |
|---|---|---|---|
| Unit | Next to the code: `images.rules.test.ts`, `shared/domain/captions.test.ts` | Node | A rule, a parser, a formatter. No database, no network |
| Integration | `tests/integration/<feature>.test.ts` | The Workers runtime with a real D1 (all migrations applied) and R2, through `@cloudflare/vitest-pool-workers` | A route or an MCP tool end to end: status codes, roles, what is stored, what comes back |
| Contract | `tests/contract/` | Workers runtime | Snapshots of what the outside sees: the MCP tools and prompts (names, descriptions, schemas), the route table with each route's middleware, which routes need a sign-in or an admin, and the JSON of about 110 endpoints byte for byte (`responses.txt`). They change only on purpose |
| Architecture | `src/worker/architecture.test.ts`, `src/web/architecture.test.ts`, `src/web/styles/css-classes.test.ts`, `src/web/styles/contrast.test.ts` | Node and jsdom | The rules of [code-architecture.md](code-architecture.md) that ESLint cannot see: file names by layer, no cycle between features, one feature writing each table, every `c.json` typed by a contract, web features meeting only through `index.ts`, no CSS class that nothing uses, text contrast of the tokens in light and dark. The full list is the table "What keeps it this way" there |
| UI | Next to the code under `src/web/`: `ui/Modal.test.tsx`, `lib/query.test.tsx`, `features/sounds/pages/SoundsPage.test.tsx` | jsdom with Testing Library | What a shared component or hook does (opens, closes, focus, callbacks, the theme switch), and what a page does with the API: what it sends, what it shows, what it does when a save fails |

## What every change needs

- A new rule: a unit test for the normal case and each refusal.
- A new endpoint: an integration test for signed out (401), wrong role (403) when it is admin-only, bad input (400), and success, checking what was stored.
- A new MCP tool: an integration test that calls it through `/mcp` with a token, and an updated contract snapshot.
- A bug fix: a test that fails without the fix.
- A new `ui/` component or `lib/` hook: a UI test.
- A page or dialog with behaviour of its own (a draft that must survive a refresh, an optimistic change, a confirm before something is removed): a UI test of that behaviour. A page that only lists what a query returns needs none.
- Anything a person sees: check it in the browser, in light and dark, at desktop and phone width.

## Writing tests

- Use the helpers in `tests/helpers/`: `signIn(role)` (a cookie for the admin, made through the real setup, or a member, through a real invite), `api()` / `apiOk()`, `mcpToken()`, `mcpCall(tool, args)` / `mcpOk()` / `mcpRequest()`, `seedProject()`, `seedStyle()`, `seedSkill()`, `uploadPackage()` (a source or component, the way the save scripts send it), `linksIn()` (the signed links in a tool reply) and `stable()` / `stableText()` (ids, times, tokens and signatures replaced by placeholders before a snapshot). Do not write SQL in a test to set things up when a helper or the API can do it.
- Each test file starts from an empty database. Tests in a file do not depend on each other's order.
- Outside services are never called: `tests/setup/workers.ts` replaces `fetch` in the Worker with a guard that fails any request a test did not mock. Mock one with `mockFetch(urlPrefix, respond)` from `tests/helpers/fetch-mock.ts`; `blockedRequests()` lists what was refused. Secrets other than `SETUP_CODE` are blank in tests (`vitest.config.ts`), whatever a local `.dev.vars` holds.
- In a UI test, do not mock a feature's `api.ts`. Answer `fetch` with `stubApi` from `tests/ui/fetch-stub.ts` (a table of routes; it keeps every request), so the test checks what was really sent.
- Name a test by the behaviour: `it("refuses a video for review without captions")`.
- No snapshot of large objects except the contract tests. Assert the fields that matter.

## When a contract test fails

It means the API surface or an MCP tool changed. If you meant it, update the snapshot (`npx vitest run --project integration tests/contract -u`), read the diff of the snapshot file, and say so in the pull request: a changed response or MCP tool needs the owner's OK (rule 3 in `CLAUDE.md`). If you did not mean it, your change has a side effect: find it.

An architecture test that fails names the file and the rule. Move the code; do not add the file to an exception list without a reason written next to it.
