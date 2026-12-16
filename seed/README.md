# Starter library (seed)

Everything in this folder is installed into the dashboard the first time it is set up, and again (for anything new) when an admin presses "Install starter library". Items are matched by slug, so re-running never overwrites a style or skill somebody edited.

`npm run seed:build` validates this folder and compiles it into `src/worker/seed/bundle.json`.

## A style folder

```
seed/styles/<slug>/
  style.json        name, summary, tokens, components
  guide.md          art direction: the idea, how things are drawn, what is never allowed
  characters.md     construction, proportions, expressions, poses
  motion.md         camera, transitions, pacing, what differs from the global motion rules
  sound.md          music mood, instruments, the sound-effect kit
  examples/
    examples.json   [{ "file": "01-hook.svg", "kind": "example", "caption": "..." }]
    01-hook.svg     SVG, PNG, JPG or WebP; keep each file under 200 KB
```

`<slug>` is lowercase letters, digits and hyphens.

### style.json

```json
{
  "name": "Paper Cutout",
  "summary": "One or two sentences a person reads on the style card.",
  "tokens": { },
  "components": [
    { "kind": "character", "name": "Cat", "path": "remotion/src/catar/characters/Cat.tsx", "notes": "What it can do." }
  ]
}
```

`tokens` must match `StyleTokens` in [`shared/domain/style.ts`](../shared/domain/style.ts) exactly: every key present, enum values taken from that file. `defaultTokens()` there shows the full shape. Leave `components` empty in a new style: reusable code is saved in the component library with `save_component`, not listed in the style. (The older seed styles still carry pointer notes there; `kind` is one of `character`, `set`, `prop`, `camera`, `type`, `effect`, `audio`.)

Palette entries need a unique `id` (used as the constant name in generated code), a `role`, a human `name`, a 6-digit `hex` and a `usage` sentence. Fonts must be Google Fonts family names.

### The four guides

Write them for an agent that has never seen the style and must produce a video that looks like the last one. Be concrete: sizes, counts, angles, what goes on which layer, what is forbidden. Each guide is 150 to 450 words of markdown, starting at `##` headings (the dashboard adds the title).

## A skill file

```
seed/skills/<slug>.md
```

with front matter:

```markdown
---
name: Motion craft
description: One line on when to read it.
order: 10
---

body in markdown
```
