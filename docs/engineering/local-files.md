# Files that stay on your machine

Git holds the dashboard and the renderer setup. Video work stays on the machine that made it and is kept in the dashboard, not in git. `npm run check` fails when this is broken, so it cannot be pushed or merged.

## What is never in git

| Kind | Where it lives locally | What keeps it |
|---|---|---|
| A video's code | `remotion/src/<video>/` | Its source package (`scripts/save-source.mjs`) |
| A video's audio, images and footage | `remotion/public/` | The sound, image and voiceover libraries; the source package |
| A project's working files (briefs, takes, voiceover scripts) | `projects/<nn>-<name>/` | The project in the dashboard: scripts, instructions, voiceovers |
| Rendered videos and posters | `renders/`, `out/` | The MP4 under Videos |
| Word-timing files | `remotion/src/*.words.json` | The voiceover in the dashboard |
| The list of your videos for the studio | `remotion/src/Root.local.tsx` | Nothing: it is a local convenience |

`.gitignore` covers all of these. Do not weaken it, and do not use `git add -f` to get round it.

## What the check enforces

`npm run check:tracked` (`scripts/check-tracked-files.mjs`, the first step of `npm run check`) fails when:

1. a file that `.gitignore` covers is tracked;
2. an audio or video file is tracked outside `services/tts/voices/` (the voice reference clips the speech service needs);
3. any tracked file is over 1 MB.

The pre-push hook and the `check` job on GitHub both run it, and `main` accepts nothing without a green `check`.

To stop tracking a file without deleting it from your disk:

```bash
git rm --cached <file>
```

## Shared renderer files

`remotion/src/Root.tsx` and `remotion/package.json` are in git and shared. Never add a video to them.

- **A new video** has its own entry file, `remotion/src/<video>/index.tsx`, and is rendered with `npx remotion render src/<video>/index.tsx <ID> ../out/<video>.mp4` (see the Remotion build rules skill).
- **Videos you want in the studio together** go in `remotion/src/Root.local.tsx`. Copy `Root.local.tsx.example`, keep the videos whose folders you have, and `Root.tsx` picks the file up by itself. It is not in git.
- **Rendering by ID** needs no script per video: `npm run render -- <ID> ../out/<name>.mp4`.

## Moving a video to another machine

Save it as a source package and restore it there:

```bash
node scripts/save-source.mjs      # on the machine that has the video
node scripts/restore-source.mjs   # on the other machine
```

## If a real file must be in git

Small files the dashboard or the renderer needs to run (a seed thumbnail, a test fixture, a font) are fine under 1 MB. For anything larger, or any audio or video, ask the repository owner first; the allowed folders are listed in `scripts/check-tracked-files.mjs`.

## The history still holds the old files

Files committed before this rule were removed from the current tree, not from history, so a fresh clone still downloads them once. Rewriting history would need a force-push to `main` and a new clone for everyone, so it has not been done.
