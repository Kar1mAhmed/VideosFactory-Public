# Rules for anyone working in this repo (AI agents and people)

> **Public copy:** these are the rules the team works under in its private repository (`Kar1mAhmed/reels`, the `upstream` named below). They're kept here unchanged to show how people and AI agents share the codebase.

## RULE 1: pull before you push. No exceptions.

Several people and AI sessions work on this code at the same time. Pushing without first taking the latest work causes conflicts and lost work.

**Before every push, and before you start any new piece of work:**

```bash
git fetch --all
git pull                        # your own branch, from where it is pushed
git merge upstream/main         # the team's latest main (remote "upstream" = Kar1mAhmed/reels)
```

Then run `npm run check` (tracked files, format, lint, typecheck, tests, build), and only then push.

- **Never push without pulling first.** Not "just a small fix", not "nobody else is working on it".
- **Never force-push** (`--force`, `--force-with-lease`) to a shared branch, and never use `--no-verify` to get round the pre-push check. If the push is refused, pull and merge; do not override it.
- **Resolve conflicts by reading both sides.** Keep the other person's work; never resolve a conflict by just taking your side. If you are not sure what a change does, stop and ask the person you work with.
- **Migrations:** after merging, check `migrations/` for a number used twice. If yours collides, renumber yours to the next free number, never theirs.
- **AI agents:** do not commit or push unless the person asked you to. When they do, follow these steps first and tell them what came in from the pull.

## RULE 2: merging into `main` IS a production deploy

Every push or merge to `main` on `Kar1mAhmed/reels` deploys automatically to the live dashboard (Cloudflare Workers Builds), and new files in `migrations/` run on the **production database** at the same time. There is no separate deploy step and no staging in between.

- **Never push or merge to `main` without the person's explicit OK** for that merge. AI agents: open a pull request from your branch; do not merge it yourself.
- **Before a merge to `main`:** follow Rule 1 (pull and merge the latest `main`), then `npm run check` must pass (tracked files, format, lint, typecheck, tests, build).
- **GitHub enforces it.** `main` is a protected branch: nothing reaches it except through a pull request whose `check` job (`.github/workflows/check.yml`, the same `npm run check`) is green. A direct push to `main` is refused for everyone, admins included, and so are force-pushes. Do not switch the protection off to get a change in; fix the check.
- **Migrations are live the moment it merges.** Check the numbering against `main`, and never edit a migration that is already on `main`: add a new one.
- **New secrets first:** if the change needs a new Worker secret (for example `GOOGLE_CLIENT_ID`), it must be set in Cloudflare before the merge, or the feature is broken in production.
- **Do not deploy by hand** (`npm run deploy`, `wrangler deploy`) from a branch: it puts code on production that is not on `main`, and the next merge overwrites it.

The repo has a pre-push hook (`.githooks/pre-push`) that refuses a push when your branch is missing commits from the remote branch or from `upstream/main`, or when `npm run check` fails. It is turned on by `npm install` (the `prepare` script sets `core.hooksPath`). To turn it on by hand: `git config core.hooksPath .githooks`.

## RULE 3: follow the engineering rules when you change code

The dashboard's code has a fixed structure: features as folders, four layers on the Worker (routes and MCP, service, repo, platform), a shared UI kit and design tokens on the web. Read [docs/engineering/](docs/engineering/README.md) before you add or move code.

- **Put code where the architecture says**, not where it is quickest: [code-architecture.md](docs/engineering/code-architecture.md). SQL only in a `.repo.ts`; rules only in a `.service.ts`; no `fetch` in a React component; no colour outside `styles/tokens.css`.
- **Reuse first.** Check `src/worker/platform/`, `src/web/ui/` and `src/web/lib/` before writing a helper or a component.
- **New behaviour comes with a test** ([testing.md](docs/engineering/testing.md)), and **`npm run check` must pass** before every push (tracked files, format, lint, typecheck, tests, build).
- **Never change an MCP tool's name or arguments, an API response or a migration that is on `main`** without the person's OK: running Claude sessions and the live site depend on them.
- **Video work never goes into git.** A video's folder, its audio, images and footage, `projects/<name>/`, renders and `remotion/src/Root.local.tsx` stay on your machine and are kept in the dashboard (source package, libraries, Videos). Never `git add -f` them, never add a video to `remotion/src/Root.tsx` or `remotion/package.json`, and never commit audio, video or a file over 1 MB: `npm run check` refuses it. See [local-files.md](docs/engineering/local-files.md).
- **Docs change in the same commit** as the code.

## Remotes

| Remote | Repo | Use |
|---|---|---|
| `upstream` | Kar1mAhmed/reels | the team's repo: `main` is the latest work |
| `origin` | your fork | push your branch here, open a pull request to `upstream` |

## More

- How the code is organised and written: [docs/engineering/](docs/engineering/README.md)
- How the system works: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/OVERVIEW.md](docs/OVERVIEW.md)
- How Claude sessions connect through MCP: [docs/CLAUDE.md](docs/CLAUDE.md)
- Platform rules for publishing: [docs/platforms/](docs/platforms/README.md)
