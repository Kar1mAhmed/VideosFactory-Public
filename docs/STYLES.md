# Styles

A style is the single source of truth for how a video looks, moves and sounds. It is built so that two videos made weeks apart, by different sessions, come out as one series.

## What a style is made of

A style is a **package** with four parts. The shape is defined in one file, [shared/domain/style.ts](../shared/domain/style.ts), used by the Worker, the editor and the MCP tools.

| Part | Holds | Stored in |
|---|---|---|
| `tokens` | Structured settings: identity, palette, typography, drawing method, captions, motion, characters, sound, photographs, AI label, format | D1, JSON |
| `docs` | Written guides in markdown. Four core ones (style guide, characters, motion, sound) plus any extra | D1, JSON |
| `assets` | Example frames and reference images, each with a caption that says which rule it shows | File in R2, metadata in D1 |
| `components` | Older notes that point at code paths in the renderer repo. Reusable code is now kept in the component library, outside the style (see [ARCHITECTURE.md](ARCHITECTURE.md), Components) | D1, JSON |

Tokens are for anything a program can enforce or preview. Guides are for judgement a number cannot hold: how a character's face is drawn, what never to do. Examples show it done right.

### Tokens

| Group | Fields |
|---|---|
| Identity | tagline, best for, avoid for, keywords |
| Palette | 2 to 12 colours, each with a role (ground, surface, ink, accent, second accent, support, highlight), a name, a hex value and a usage note |
| Typography | display and body font for Latin and for Arabic, each with weight and case; notes |
| Drawing method | technique (one of `TECHNIQUES` in `shared/domain/style.ts`; a value not in that list is kept as it is and shown in the editor), a written method, depth, fill, corners, outline (mode, width, colour), shadow (mode, strength, offset), texture (mode, amount), glow |
| Captions | position, case, reveal, highlight, background |
| Motion | pace, camera, easing, squash and stretch, shot length, transitions |
| Characters | whether the style uses them, build, proportions, face |
| Sound | music mood, instruments, effects kit, and optionally its own music level under the voice (empty means the Sound design skill's default; a value overrides it) |
| Photographs | whether real images are welcome, the full treatment, the light treatment, how an image sits in the scene, how logos are shown, library textures, where the credit goes |
| AI label | `disclosure.realistic`: on when the style uses real photos or video, AI-generated footage or people, or a realistic or cloned voice. Every video in the style is then posted with the platforms' AI label on, and the video gate warns until it is (docs/platforms/FRAMEWORK.md). Off for drawn or animated motion graphics |
| Format | aspect ratio, frame rate |

### Real images in a style

Real photographs and logos come from the image library as untouched originals (the library keeps each one's link and search terms, not the file). The **Photographs** group is what makes one belong in this look: the full treatment (for Riso Scrapbook, two halftone ink plates out of register on white paper), a lighter one that keeps the photograph visible for the moments the viewer must see the real thing, and how it is framed. The contract carries these as a binding line. A style with the group empty tells Claude to propose a treatment from the style's own palette and texture rules, show a still, and save what a person approves. Add one example frame that shows a treated photograph, so the next video has something to match.

## Library styles and project styles

- A **library style** is what projects choose from.
- Creating a project **copies** the chosen library style into a **project style** that belongs to that project alone. The copy remembers which library style and version it came from.
- Editing a project style changes only that project. Editing a library style changes only projects created afterwards.
- "Save to library" on a project copies its style back into the library under a new name.
- "Switch style" gives the project a fresh copy of another library style. The old copy is archived, not deleted.

Copies cost almost nothing: image files are stored once, named by their content hash (`assets/<sha256>.<ext>`), and every style that uses an image points at the same file.

## Versions

Every save writes a new, immutable row in `style_versions`. Nothing is edited in place.

- The style row holds `current_version`.
- A save sends the version it started from. If someone else saved in between, the save is refused with a clear message instead of overwriting their work. The database enforces this with a unique key on (style, version).
- Restoring version N saves a copy of N as the newest version, so history only grows.
- Each version records who made it: a person, a Claude session (by token name) or the starter library.

## How a style reaches a video

`buildStyleContract(tokens)` turns the tokens into numbered, binding rules in plain language ("Use only these colours", "Every shape has a 10 px outline in Ink Black"). `buildThemeModule(name, tokens)` produces a `theme.ts` file with the same values as code constants for the renderer. Both go into the production brief with the guides and the example list. Claude is told the contract wins over its own taste.

Because the brief is built from the current version each time it is asked for, an edit in the dashboard reaches the next video with no other step.

## The editor

The forms are generated from `STYLE_GROUPS` in `shared/domain/style.ts`. Beside them are the style's saved example frames, one at a time, with the Save box. There is no drawn sketch any more (removed 13 December 2026): it was mistaken for the real look, and styles were left without frames because the sketch filled the gap. Frames do not change as settings are edited; upload new ones in **Examples** when the look changes.

## Adding a field

1. Add it to the `StyleTokens` type and to `defaultTokens()`.
2. Add a line for it in `normalizeTokens()` so stored styles without it get the default.
3. Add an entry in `STYLE_GROUPS` (label, help text, input type). The editor shows it with no further change.
4. If Claude must obey it, add a sentence to `buildStyleContract()`.

Existing styles need no migration: they are normalised when read.

## Adding a style

A new style is designed in a chat with Claude, not typed into a form. **Styles, New style** asks for a short description and gives a prompt to paste into a connected Claude session. Claude proposes the look, renders three sample frames in Remotion, and after approval saves the style with `create_style` and uploads the frames with the curl command its reply gives (`get_style_upload_link` gives a fresh one). The style then appears in the library and is fine-tuned in the editor.

A project's edited style can also be copied into the library with **Save to library**. For the starter library, a style is a folder under `seed/styles/`, described in [seed/README.md](../seed/README.md).

## How a style is pictured

Cards show the style's first example frame, a real image, because settings alone cannot show a drawing method. A style with no frames shows an empty 9:16 box that says "No frames yet", never a drawn stand-in.

## Example frames are required

A library style needs at least `MIN_EXAMPLE_FRAMES` (3, in `shared/domain/style.ts`) example frames before it can be used. Until then:

- no project can pick it: creating a project on it or moving a project onto it is refused with 409, and `StylePicker` does not offer it (it says how many styles are waiting);
- it cannot be copied into the library with **Save to library** or `publish_style`;
- its card says how many frames it still needs, and so does the editor's side panel, with a button to **Examples**;
- `list_styles` gives it `ready: false` and its `frames` count.

A style may still be created without frames (the frames are rendered after the style exists), but `create_style` answers with the upload command and tells the session to upload the frames in the same piece of work. Pictures are uploaded with curl through a signed link (`POST /api/dl/style-assets/:id`, multipart fields `file`, `kind`, `caption`; up to 8 MB, two hours, any number of files), so they never pass through the session's context. `add_style_asset` (inline base64, up to 1.5 MB) stays for one small picture. Every upload answers with `frames` and `frames_missing`.

Projects already on a style keep working: the rule is checked only when a library style is picked or published.

## The starter library

Ten styles ship in `seed/`. Four come from finished videos and carry real frames: Abyss, Isometric Cutaway, Paper Cutout, Sports Desk. Six come from design boards and carry board sketches, not renders: Swiss Signal, Neon Night, Soft Clay, Bold Comic, Riso Scrapbook, Blueprint Line. Their typography notes say which font pairs were tested and which were only chosen.

Eight more were designed with Claude on 9 December 2026 and saved through MCP, so they live in the database and not in `seed/`: Shadow Theatre, Tomb Wall, Khayamiya, Chalkboard, Atlas, Sticker Pop, Ink Wash and Afiche. Each carries three design boards (made as static HTML, not renders), and each Motion and Sound guide says it has not been tested in a video yet. Their techniques were added to `TECHNIQUES`.

When a new style needs a technique the list does not have, Claude sets the new value anyway; add it to `TECHNIQUES` so it gets a proper label.
