# Component `findable-rig`: Component findable-rig

character, project Package project, version 1 of 1 (2 files, 428 B), saved <date>: Saved by a test. Id `<cmp-id>`.

A mascot rig with blinking eyes and three poses for intros.

**Use when:** The mascot appears

## Fetch

From the root of the renderer repo:

```bash
node scripts/get-component.mjs "https://videos.test/api/dl/components/<cmp-id>?exp=<exp>&sig=<sig>&version=1"
```

It writes the code to `remotion/src/components/findable-rig/`, fetches any media to `remotion/public/components/findable-rig/`, and leaves a stamp (`.component.json`) that says which version the folder holds. Import from `../components/findable-rig` in the video. The copy is the video's own from then on: a later version of the component does not change a video already made. It will not overwrite a folder that was edited unless you add `--force`. The link works for four hours. To read one file without fetching, use read_component_file.

## Files

- `remotion/src/components/findable-rig/COMPONENT.md` (394 B)
- `remotion/src/components/findable-rig/index.tsx` (34 B)

## Used in

No saved video has used it yet.

## COMPONENT.md

# Component findable-rig

## What it is

A package saved by an integration test. It holds a small scene with a title card and one animated shape. It holds a small scene with a title card and one animated shape. It holds a small scene with a title card and one animated shape. It holds a small scene with a title card and one animated shape. 

## How to render

npx remotion render Main out.mp4


No preview picture was saved for it.