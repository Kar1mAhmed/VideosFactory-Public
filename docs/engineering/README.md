# Engineering rules

How the dashboard's code is organised and written. These rules bind everyone who changes it, people and AI agents alike. A change that breaks one is not merged.

| Read | When |
|---|---|
| [code-architecture.md](code-architecture.md) | Before you add or move a file: the folders, the layers, what may import what |
| [code-style.md](code-style.md) | Before you write code: naming, TypeScript, React, CSS, errors |
| [adding-a-feature.md](adding-a-feature.md) | Step by step: a new endpoint, MCP tool, page, table or setting |
| [testing.md](testing.md) | What to test, where the test goes, what must pass before a push |
| [local-files.md](local-files.md) | Before you `git add` anything from a video: what stays on your machine and how the check enforces it |

What the system does (tables, storage, sign-in, the MCP tools) is in [../ARCHITECTURE.md](../ARCHITECTURE.md). How the dashboard looks is in [../DESIGN.md](../DESIGN.md). Git and deploy rules are in [../../CLAUDE.md](../../CLAUDE.md).

## The ten rules

1. **Every file has one job.** SQL in a `.repo.ts`, rules in a `.service.ts`, HTTP in a `.routes.ts`, MCP in a `.mcp.ts`. Nothing else touches the database.
2. **A feature is a folder.** Everything about sounds is in `features/sounds/` on the Worker and `features/sounds/` on the web. Do not add to a shared file what belongs to one feature.
3. **Imports go one way.** `routes`/`mcp` → `service` → `repo` → `platform`. ESLint enforces it.
4. **Types that cross the wire live once**, in `shared/contracts`. The web never re-declares a response shape.
5. **Reuse before you write.** Look in `platform/` (Worker), `ui/` and `lib/` (web) first. If you need something twice, put it there; do not copy it.
6. **The web talks to the server only through a feature's `api.ts`.** No `fetch` and no URL strings in components.
7. **No colour, font or radius outside `styles/tokens.css`.** Every screen must work in light and dark.
8. **People and Claude share the rules.** A rule lives in the service, so the API and the MCP tool both enforce it.
9. **New behaviour comes with a test**, and `npm run check` passes before every push.
10. **Docs change in the same commit**: `ARCHITECTURE.md` for tables, endpoints and tools; `DESIGN.md` for UI patterns; `docs/CLAUDE.md` and `seed/claude-instructions.md` for what a session can do.
