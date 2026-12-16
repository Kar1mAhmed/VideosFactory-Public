# Code style

Prettier formats and ESLint checks; run `npm run lint:fix` before you commit. This page is what the tools cannot check.

## Naming

| Thing | Style | Example |
|---|---|---|
| Folders, non-component files | kebab-case | `publish-state/`, `sync-stats.ts` |
| Worker feature files | `<feature>.<layer>.ts` | `images.repo.ts`, `images.service.ts` |
| React component files and components | PascalCase, one component per file, same name | `ImageCard.tsx` exports `ImageCard` |
| Hooks | `use` + what it gives | `useAction`, `useUrlState` |
| Functions | verb first | `listImages`, `archiveImage`, `assertCaptions` |
| Repo functions | say the query | `findImageById`, `insertImage`, `listActiveImages` |
| Types and interfaces | PascalCase nouns | `ImageRow` (database), `ImageView` (sent out), `ImageInput` (received) |
| Constants | UPPER_SNAKE for fixed values | `MAX_IMAGE_BYTES` |
| CSS classes | kebab-case, component name first | `.image-card`, `.image-card-meta` |
| Database | snake_case, plural tables | `script_comments.created_at` |
| JSON over the wire | camelCase | `createdAt` |
| MCP tool names and arguments | snake_case | `add_image`, `source_url` |

No abbreviations a new person would have to ask about (`pub`, `cfg`, `mgr`). Short names (`c`, `b`, `r`) only inside a function of a few lines.

## TypeScript

- `strict` is on. No `any`; use `unknown` and narrow. No `as` to silence the compiler; `as` is for the one place a row or JSON enters the system.
- No non-null `!` except on `document.getElementById("root")`.
- Named exports only. No default exports (the Worker entry is the exception).
- `import type` for types.
- Enumerations are `as const` arrays with a derived type, declared once in `shared/contracts`: `export const IMAGE_KINDS = ["photo", "logo", "texture"] as const`.
- A function takes at most three positional arguments; more go in one object.
- A file stays under about 300 lines and a function under about 50. Past that, split by job, not by size.
- Imports at the top of the file, in this order: outside packages, `shared/`, other folders, the same folder.
- Input from outside (a body, a query, MCP args, a JSON column) is read through `platform/validate` and never trusted as typed.

## Comments

Write why, not what. A file opens with two or three lines saying what it is for. A comment explains a decision, a limit from a platform, or a trap. Delete commented-out code. No `TODO` without a name and a date.

## Errors and messages

- Throw `fail(status, message)`. The message is one or two plain sentences for the person or the Claude session reading it: what is wrong and the next step.
- Sentence case, no codes, no blame: "Give the style a name.", not "Invalid input: name".
- Do not swallow errors. A `catch` either handles the case or adds what the caller needs and rethrows.

## Worker

- SQL is a template string in a repo function, with `?` bindings always; never build SQL from input.
- Columns are listed in `INSERT` and `UPDATE`. `SELECT *` is fine for a row type that mirrors the table.
- Several writes that belong together go in one `db.batch`.
- Time is ISO-8601 UTC text from `now()`. Ids come from `newId(prefix)`.
- Every change a person would want to see writes one line to the activity log, from the service.
- Nothing is hard-deleted from the dashboard: set `archived_at`.
- Secrets never go into a response, a log line or an error message.

## React

- Function components and hooks only. Props are a named interface above the component.
- Data loading: `useQuery(IMAGES_KEY, listImages)` inside `QueryState`. Actions with a pending state and a toast: `useAction`. After a change, `setQueryData` or `invalidate`.
- No `useEffect` to derive state from props; compute it, or `useMemo` when it is costly.
- Lists have stable keys (an id, never the index).
- Every interactive element is a real `<button>` or `<a>`, has a visible focus ring and an accessible name. Dialogs and menus come from `ui/`, which handles focus and Escape.
- Text shown to people follows [DESIGN.md](../DESIGN.md) "Wording": plain, short, sentence case.
- No browser `alert` or `confirm`; use `useToast` and `useConfirm`.

## CSS

- Plain CSS with variables. No colour, font size, radius, layer, duration or shadow value outside `styles/tokens.css`, and spacing on the 4 px grid uses `--space-*`. After changing a token run `node scripts/design-tokens.mjs` (the table in DESIGN.md) and the UI tests (`styles/contrast.test.ts` checks the colour pairs).
- One file per `ui/` component and one per feature; class names start with the component's name.
- Layout that depends on available width uses container queries, as DESIGN.md says.
- Motion respects `prefers-reduced-motion`.
- Check every new screen in light and dark before you push.

## Git

- One topic per commit; the subject says what changed for the user of the code, in sentence case.
- Never commit build output, renders, video or audio files, `.dev.vars` or anything with a key in it.
