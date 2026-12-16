# Remotion project

All compositions live here. Remotion **4.0.549** (pinned; keep every `@remotion/*` package on the same version).

```bash
npm install
npm run studio                                   # preview A, B, C and the videos in Root.local.tsx
npm run render -- <ID> ../out/<name>.mp4         # render one composition with the standard flags
```

Render output goes to `../out/` (repo root, not in git).

## Videos are not in git

This folder in git is the renderer setup only: `src/Root.tsx`, `src/lib/`, the fonts, the three tool-test directions (`A`, `B`, `C`) and the agent skills. Every video's folder under `src/`, everything under `public/` and every `*.words.json` stays on the machine that built it; the video is kept in the dashboard as a source package (`node ../scripts/save-source.mjs`, restored with `restore-source.mjs`). The check refuses a push that tracks them: [../docs/engineering/local-files.md](../docs/engineering/local-files.md).

- **A new video** has its own entry file, `src/<video>/index.tsx`, which declares its `<Composition>` and calls `registerRoot`. Render it with `npx remotion render src/<video>/index.tsx <ID> ../out/<video>.mp4` plus the render flags below.
- **To see several videos in one studio**, copy `src/Root.local.tsx.example` to `src/Root.local.tsx` and keep the videos whose folders you have. `Root.tsx` loads that file when it exists. It is not in git.
- **Never add a video to `Root.tsx` or `package.json`.** They are shared; a line that points at a folder only your machine has breaks the build for everyone else.

Each voiced video folder has a `PLAN.md` (shots, trigger words, cues), `cues.json` (sound cue sheet), `music.ts` (music gain/duck), and notes with what was built and known defects.

## Agent skills

`.agents/skills/` contains the 14 official Remotion agent skills (installed with `npx remotion skills add`). Read the relevant rule files before building (animations, timing, sequencing, audio, fonts, measuring text).

## Render flags

Always `--codec=h264 --pixel-format=yuv420p --color-space=bt709` (and `--audio-codec=aac` for voiced videos). Without `--color-space=bt709` the output was `yuvj420p`.
