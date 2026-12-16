---
name: Remotion build rules
description: Read before writing or rendering any Remotion code. Where the official Remotion skills are, the pinned version, how a video's folder is laid out, timing from word timings, deterministic renders, render flags, and how agents share the renderer repo.
order: 15
---

The technical rules for building a video in the renderer repo (`remotion/`). Motion craft says how a scene should move; this says how the code is built and rendered.

## Read the official Remotion skills first

The renderer repo carries the official Remotion agent skills in `remotion/.agents/skills/`, at the same version as the installed Remotion. They are not in this dashboard, because they are large and are updated from their own source.

- Start at `remotion/.agents/skills/remotion-best-practices/SKILL.md`. It is an index: load the references it points to for what you are about to do (markup, captions, rendering, and so on).
- Do not write Remotion code from memory. The API changes between versions, and the skills match the pinned one.
- If the folder is missing, install it with `npx remotion skills add` from inside `remotion/`, and say so in your report.

## Version and dependencies

- Remotion is pinned to **4.0.549**. Every `@remotion/*` package stays on exactly that version.
- Do not upgrade Remotion or add a package as part of making a video. If a video needs one, stop and ask.
- Fonts come from local `@fontsource/*` packages. Nothing is fetched from the network at render time.

## One folder per video

- Scene code lives in `remotion/src/<video>/`. Edit only your own video's folder.
- The video has its own entry file, `remotion/src/<video>/index.tsx`, which declares its `<Composition>` and calls `registerRoot`. Render it from `remotion/` with `npx remotion render src/<video>/index.tsx <ID> ../out/<video>.mp4` and the flags under Rendering. Write that exact command under Render in `SOURCE.md`.
- Do not add a new video to `Root.tsx` or to `package.json`. Those two files are shared and in git; a line in them that points at a folder only your machine has breaks the build for everyone else.
- Audio goes in `remotion/public/audio/<video>/`. The word-timing file goes in `remotion/src/`.
- A fetched component lives in `remotion/src/components/<slug>/` and is imported from there (Components skill).
- The folder holds `PLAN.md` (shots with frame ranges, trigger words, cues), `cues.json` (the sound cue sheet), `music.ts` (music gain and ducking) and `SOURCE.md` (what the video is, how it is rendered, its file map, where its words live, its reusable pieces and its known defects; layout in the Video source skill).
- Save the theme module from the production brief as the video's `theme.ts` and import colours and fonts from it.

## Timing

- Every visual beat is computed from the voiceover's word timings. Never hard-code seconds or frame numbers for something that follows the voice.
- The composition lasts as long as the voiceover plus about 1.5 seconds.

## Deterministic renders

- The same frame must always render the same picture. Use seeded noise and seeded random helpers.
- Never use `Math.random()`, the current date or the wall clock in scene code.

## A video build stays on your machine

Git holds the renderer itself: the Remotion setup, `remotion/src/lib/`, the fonts, the scripts. It does not hold videos.

- Your video's folder, its audio and images under `remotion/public/`, its project folder (`projects/<nn>-<name>/`), fetched components and renders are ignored by git. Do not force-add them.
- What keeps a video is the dashboard: its code in the source package (Video source skill), its reusable pieces in the component library (Components skill), its sounds and images in their libraries, the MP4 under Videos.
- So a video that is not saved as a source exists on one machine only. Save the source before you call the work done.
- Some older video folders were committed before this rule and are still in git. Leave them as they are; do not add to them.

## Reuse before writing

The component library is where reusable code is found and kept. Read the Components skill before building a character, set, prop, effect, type treatment or helper.

## Rendering

- Always render with `--codec=h264 --pixel-format=yuv420p --color-space=bt709`. Without the colour-space flag the output comes out as `yuvj420p`.
- A video with audio also takes `--audio-codec=aac --audio-bitrate=192k`.
- Render scripts write to `out/` at the repo root. The finished, loudness-normalised file goes to `renders/<video>-final.mp4` (Production workflow, step 7).
- Check the result with `ffprobe`: resolution, frame rate, exact frame count, `h264`, `yuv420p`, `bt709`, AAC audio.

## Sharing the repo with other agents

Several agents may work in `remotion/` at the same time.

- Touch only your own `src/<video>/` folder and your own audio folder.
- Leave `Root.tsx` and `package.json` alone: a video has its own entry file.
- Change a component in `src/components/` only to save a new version of it (Components skill), never as a side effect of one video.
- Never run `npm install` while another agent is rendering.

## Git: pull before you push (very important)

Other people and sessions push to the same repos. Pushing without the latest work causes conflicts and lost work.

- Before you start, and again before every push: `git fetch --all`, `git pull`, then merge the team's latest `main`. Build again after merging, then push.
- Never force-push and never skip hooks (`--no-verify`). If a push is refused, pull and merge; do not override it.
- Resolve a conflict by reading both sides and keeping the other person's work. If you are unsure, stop and ask.
- Merging into `main` deploys to production automatically. Never push or merge to `main` unless a person told you to; open a pull request instead.
