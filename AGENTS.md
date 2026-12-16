# Rules for AI agents

Read [CLAUDE.md](CLAUDE.md) first. It applies to every agent and every person, whatever tool you are.

**The most important rule: pull before you push.** Before every push, run `git fetch --all`, `git pull` and `git merge upstream/main`, then build again. Never force-push to a shared branch and never bypass the pre-push hook with `--no-verify`. Resolve conflicts by keeping the other side's work, and ask when you are unsure.

**Merging into `main` is a production deploy** (automatic, including database migrations). Never push or merge to `main` without the person's explicit OK; open a pull request instead, and make sure `npm run check` passes first.

**Follow the engineering rules.** Before adding or moving code read [docs/engineering/](docs/engineering/README.md): where each kind of code goes, what may import what, the code style, and what to test. `npm run check` must pass before every push.
