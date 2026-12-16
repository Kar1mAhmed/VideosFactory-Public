# Adding something new

Follow the list for what you are adding. Each ends with the same three steps: test, docs, `npm run check`.

## An endpoint in an existing feature

1. Types: add the request and response types to `shared/contracts/<feature>.ts`.
2. Query: add a function to `<feature>.repo.ts` if new SQL is needed.
3. Rule: add or extend a function in `<feature>.service.ts`. It takes `env` (and the `actor` when the change is logged), validates meaning, writes the activity log.
4. Route: add it to `<feature>.routes.ts`. Read input with `platform/validate`, call the service, build the view in `<feature>.view.ts`, return `c.json(view satisfies XView)`.
5. Web: add a typed call (and its query key) to `src/web/features/<feature>/api.ts`, read it with `useQuery`, change it with `useAction`.
6. Test: a unit test for the rule, an integration test for the route (signed out, wrong role, happy path, bad input).
7. Contract snapshots: `npm run test -- -u tests/contract`, then read the diff: only your route may appear in the route table, the auth gates and the responses.

## An MCP tool

1. Make sure the service function exists (steps 1 to 3 above). A tool never has a rule the API lacks.
2. Add the tool to `<feature>.mcp.ts`: name in snake_case, a description that says when to use it, a schema built with `mcp/schema`.
3. If the feature is new, list its tools in `mcp/registry.ts`.
4. Update the MCP contract snapshot (`npm run test -- -u tests/contract`) and read the diff: only your tool may change.
5. Docs: the tool table in `docs/ARCHITECTURE.md`, what a session can do in `docs/CLAUDE.md`, and `seed/claude-instructions.md` when a session should use it by default.

Changing the name, arguments or meaning of an existing tool breaks running Claude sessions. Add a new argument as optional; never rename or remove without the owner's OK.

## A new feature (a new domain)

1. Worker: create `src/worker/features/<name>/` with `<name>.repo.ts`, `<name>.service.ts`, `<name>.routes.ts`, `<name>.view.ts`, `index.ts`, and `<name>.mcp.ts` if Claude uses it (file names: [code-architecture.md](code-architecture.md#file-names)). Mount the router in `src/worker/api.ts`. A new feature may depend on existing ones, never the other way round without moving code.
2. Shared: `shared/contracts/<name>.ts`.
3. Web: create `src/web/features/<name>/` with `index.ts`, `api.ts`, `labels.ts`, `pages/`, `components/`. Export the pages as a lazy module from `index.ts`, register it in `app/pages.ts`, add the route in `app/App.tsx` and the link in `app/nav.ts`.
4. CSS: `src/web/styles/features/<name>.css`, tokens only.
5. Reuse `ui/` for every button, field, table, dialog, tab, empty and loading state. If a piece is missing and a second feature would use it, add it to `ui/` first.

## A table or a column

1. Add `migrations/NNNN_what.sql` with the next free number. Additive only: new tables, new nullable or defaulted columns, new indexes. Never edit a migration that is on `main`. A query that runs on every page view or tool call must not read the whole table: D1 bills each row read and the free plan stops at 5M a day. Give it an index the query matches exactly (same WHERE for a partial index, same expression for an expression index), or cache the result. Each index costs one more row written per insert, so index only hot reads. `npx wrangler d1 insights videos-factory-db --sort-by=reads` lists the costliest queries.
2. Update the row type and the repo.
3. Add the table to `docs/ARCHITECTURE.md`.
4. Remember: the migration runs on the production database the moment the branch merges to `main`.

## A UI component

1. Check `src/web/ui/` and DESIGN.md: it may exist under another name.
2. One file `ui/<Name>.tsx`, one `styles/ui/<Name>.css`, props as an interface, no feature knowledge, keyboard and screen-reader behaviour built in.
3. A test in `ui/<Name>.test.tsx` for what it does (opens, closes, calls back, keyboard).
4. Export it from `ui/index.ts` and add it to the component table in DESIGN.md.
5. Look at it in both themes.

## A setting

- For one person (theme, a column choice): `users` column or `localStorage` through `useLocalState`, shown in Account.
- For one tab only (a filter that should stick until the tab closes, like "Mine only"): `useSessionUrlFlag`, which keeps a URL value in `sessionStorage`.
- For a project: the project's `settings` JSON, normalised in the projects service, shown on the project's Settings tab and stated in the production brief if Claude should follow it.
- For the whole workspace: the `settings` table through the settings service, shown under Settings.

## Before you push

1. Tests for the new behaviour.
2. Docs in the same change.
3. `npm run check` is green.
4. Follow [CLAUDE.md](../../CLAUDE.md): pull and merge `main`, never push to `main` without an explicit OK.
