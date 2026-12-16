---
name: Components
description: Read before building any character, set, prop, effect, type treatment or helper, and again after a render when a piece of the video may be worth keeping. What a component is, when to use one and when not, what is worth saving, how to build, save, fetch, update and retire one.
order: 17
---

A **component** is a piece of video code that is worth having again: a character rig, a set, a stamp, a counter, a lip-sync engine. It is saved in the dashboard as a versioned package, so a session on any machine can fetch it. Nothing reusable is kept only in a video's folder or only in git.

Building scene code is most of what a video costs. A piece fetched in a minute instead of rebuilt in an hour is the main saving, and a mascot that is the same code in every video is what keeps a channel looking like one channel.

## Two shelves

| | Source package | Component |
|---|---|---|
| Holds | everything one video was built from | one piece, made to be used again |
| Written for | editing or translating that video | a video that does not exist yet |
| Timing, words, colours | the video's own, typed in | passed in as props |
| Found with | `list_video_sources`, `read_source_file` | the brief's catalogue, `search_components`, `get_component` |

Every video's code is already kept in its source package (Video source skill). A component is the smaller, curated shelf. A piece moves from the first shelf to the second only when it passes the test below.

## A component belongs to one project

Every component belongs to exactly one project: the channel's mascot, its narrator, its stamp, its chat screen, its counter. Every project has its own style, characters and look, so nothing is shared or copied between projects.

- A video uses only its own project's components.
- Never fetch, copy or imitate a piece of another project, even a helper with no look of its own. If this project needs something like it, build this project's own.

## Using components

### Look first

Before planning the build:

1. Read the **Components** catalogue in the production brief. It lists this project's components.
2. For anything you are about to build that is not there, call `search_components` with the project and two or three different words ("stamp", "seal", "badge").
3. Open each candidate with `get_component`: read its `COMPONENT.md` and look at its preview picture.
4. If the library has nothing, search the source packages (`list_video_sources` with `query`). A piece found there is a candidate for lifting (see What is worth saving).

### Always use, and everything else

- A component marked **Always use** is binding. A person decided the channel shows that piece the same way every time. Use the component; do not redraw it, restyle it or replace it with something similar. If the script needs something it cannot do, extend the component (a new pose, a new prop) and save a new version.
- Every other component is an **offer**. Use it when it fits the shot as it is, or through its props. Extend it when it nearly fits. Build new when it does not fit. Not using a component is a normal, correct outcome.

### Do not let the library write the video

- Decide the shot from the script first. Then ask whether a component serves it. Never the other way round.
- Reuse **building blocks, not shots**. The same rig is fine; the same rig in the same place doing the same thing as the last video is a repeat. Change the staging, the pose, the framing, what happens to it.
- Do not add a piece to a video because it exists.
- Where the project's instructions say what must be new in each video (a new narrator, new places, a new way of showing the fact), they win over any component, including an Always use one that a person has not exempted. Ask if the two collide.
- A component that needs more bending than rebuilding is the wrong component. Build new, and say why in the plan.

### Write the decision down

`PLAN.md` has a short **Components** section, so the person reviewing and the next session can see what was decided:

```markdown
## Components
- Used: manqool-mascot v3 (shots 1, 4, 9), chat-column v2 (shots 1 to 3)
- Extended: rumour-stamp v2 → added a green "true" variant (saved as v3)
- New, saved: guinness-counter-card (second video that needed a record card)
- New, kept in the video: the superhero (one-off subject)
- Passed over: paper-cat-rig (this video's cat is seen from above; the rig is side view only)
```

### Fetch

`get_component` returns a command. Run it from the root of the renderer repo:

```bash
node scripts/get-component.mjs "<link>"
```

- Code goes to `remotion/src/components/<slug>/`, media to `remotion/public/components/<slug>/`.
- The folder gets a stamp, `.component.json`, with the component's id and version. Do not edit or delete it.
- Import it in the video with `from '../components/<slug>'`.
- The copy belongs to the video from then on. Saving the video's source packages the copy, so the video renders the same later even after the component has moved on to new versions.
- Fetch a component it lists under "Needs these components" too.
- Running the command again later updates an unchanged folder to the newer version. It refuses to overwrite files you edited.

## What is worth saving

Save a piece as a component when one of these is true:

1. **Identity.** The channel must show it the same way in every video: the mascot, the narrator, the stamp, the recurring screen, the opening or closing sting. Save it with the first video.
2. **Second use.** You are about to rebuild it, or copy it out of another video's source package, for the second time. Lift it now. The first use is not enough evidence; the second is.
3. **Costly and general.** A rig or engine that took real work and is not tied to one script: a jointed human, lip sync from letter timings, a duck envelope, a camera with stations.

Leave it in the video's source package when:

- it is the **subject of one video** (the one car, the one watch, the one building);
- it is a **whole scene** or a layout of several pieces;
- it only works with **this script's timing or words**;
- it is **quicker to rewrite than to learn** (a rectangle with a label);
- you are **guessing** that someone may want it one day. List it under Reusable pieces in `SOURCE.md` instead; that is the search index for the first shelf.

After the final render, walk the video's pieces once with this test. Most videos add zero or one component.

## How a component is built

A component must work on a machine that has only the renderer repo and the component library, in a video that does not exist yet. `save-component.mjs` checks the rules marked (checked) and refuses the save when one is broken.

- **One folder, one entry.** `remotion/src/components/<slug>/index.tsx` exports everything a video imports. Other files in the folder are internal. (checked)
- **Driven by props.** What changes between uses is a prop with a default: pose, expression, colours, size, text, progress.
- **No timing of its own.** No word timings, no frame numbers of a particular video, no script text. A component takes `frame`, a 0 to 1 `progress`, or start frames as props. The video computes those from its voiceover. (word-timing imports are checked)
- **Colours and fonts come in.** Take colours as props, with the project's palette as the defaults.
- **Deterministic.** No `Math.random()`, no clock. Random variation takes a `seed` prop. (checked)
- **Self-contained.** Imports only packages, its own folder, other saved components, and files that are tracked in the renderer repo (`remotion/src/lib/`, `fonts.tsx`). Never a file of a video. (checked)
- **Known size and anchor.** State the drawing units and where the origin is (feet on the ground line, centre of the stamp), so it can be placed without trial renders.
- **Media by pointer.** A sound or picture it plays sits in `remotion/public/components/<slug>/` and must be in its library before the save: a sound unchanged in the sound library; a picture recorded with `add_image` and its slug written in an `images.json` in that folder (`{ "images": [{ "file": "logo.png", "slug": "acme-logo" }] }`). `get-component.mjs` lists the pictures to fetch with `get_images`; a similar picture is fine if a link has died. (checked)
- **A demo.** `demo.tsx` exports a small composition that shows every pose and variant on the style's ground, a few seconds long. It is how the preview picture is made and how the next session sees what the piece can do.

Lifting a piece out of a video means rewriting it to this contract: pull the timings and words out into props, cut the imports to the video's files, add the demo. Budget for that; it is the price of the next ten uses.

### COMPONENT.md

One file in the component's folder, under one screen, with exactly these sections:

```markdown
# <name>

## What it is
Two or three lines: what it draws or does, in which look, for which project or style.

## Use
The import line and a minimal example that renders.

## Props
A table: name, type, default, what it changes. Poses, expressions and variants listed by name.

## Size and anchor
Drawing units, where the origin is, the bounding box of each pose that differs.

## Limits
What it cannot do, stated plainly: "side view only", "no walk cycle", "Arabic text only".

## Changes
One line per version: what changed and whether a video on the older version must do anything.
```

Write it for a session that has never seen the piece. Use the plain words someone would search for; `search_components` reads this file.

## Saving

1. Put the code in `remotion/src/components/<slug>/` with `index.tsx`, `demo.tsx` and `COMPONENT.md`.
2. Render one still of the demo for the preview: `npx remotion still src/components/<slug>/demo.tsx <id> <file>.png` from `remotion/`, with the demo file registering its own root. Look at it.
3. Call `save_component` with the project, the name, kind, a summary, `use_when` and `avoid_when`. The summary and the two notes are what the catalogue shows, so the next session decides from them: say what the piece can do, not how it was made.
4. Run the command it returns, first with `--dry-run`, then for real with `--preview <file>.png`.
5. Import the component from its folder in the video you are building, and name it in `PLAN.md`.

When the video's source is saved, `save-source.mjs` reads the stamps and the dashboard records which components the video used. That count is in the catalogue. A line starting with `!` about a component is a warning to act on.

## Changing a component

| The change | What to do |
|---|---|
| A new pose, variant or prop, old calls still work | New version: `save_component` with `component`, then the command with a `--note` |
| A fix that makes it draw correctly | New version; say in the note what looked wrong |
| A different look that must live beside the old one | A new component of the same project with `fork_of`, its own slug |
| A change only this video needs | Keep it in the video; do not save it. Say so under Reusable pieces in `SOURCE.md` |
| How an **Always use** piece looks | Ask the person first. It is the channel's face |
| It should not go into new videos | `update_component` with status `retired`. Old videos keep their copies |

Rules for a new version:

- New props get defaults, so a video written for the old version still renders after an update.
- Edit the component in its own folder, not through a video's needs alone: run the demo, check every variant still draws.
- Add a line to Changes in `COMPONENT.md`.
- Videos already made are not touched. Each keeps the copy it was built with.
- `restore_component` brings back an older version when a person asks to undo a change.

A session cannot delete a component.

## Keep the catalogue honest

The catalogue is only useful while every line in it is true.

- A summary that oversells costs the next session an hour. When a component turned out not to do what its line says, fix the line with `update_component`, or fix the component.
- When you pass over a component for a reason the next session will hit too, add it to `avoid_when`.
- A component nobody has used after several videos that could have used it is a candidate to retire. Say so in your report; a person decides.

## Checklist

Before the build:

- [ ] Catalogue read, `search_components` tried with more than one word
- [ ] Every Always use component is in the plan
- [ ] `PLAN.md` has its Components section, including what was passed over and why

After the render:

- [ ] Each new piece put through the three-part test; most stay in the video
- [ ] A saved component has `index.tsx`, `demo.tsx`, `COMPONENT.md`, a preview, an honest summary
- [ ] A changed copy of a component is either saved as a new version or named as video-only in `SOURCE.md`
