# Source `<src-id>`: Readable source

Package project, en, version 1 of 1 (2 files, 419 B), saved <date>: Saved by a test.

A test video

No video is linked to it yet.

## Restore

From the root of the renderer repo:

```bash
node scripts/restore-source.mjs "https://videos.test/api/dl/sources/<src-id>?exp=<exp>&sig=<sig>&version=1"
```

It writes each file back to its path, fetches every sound, image and voice file from its library, lists the media files the package has no pointer for, and prints the lines to put back in `Root.tsx` and `package.json`. It will not overwrite a file that differs unless you add `--force`; `--into <folder>` restores somewhere else. The link works for four hours. To answer a question or copy one piece, `read_source_file` is enough.

## Files

Code and text, stored in the package:

- `remotion/src/test-video/Main.tsx` (32 B)
- `remotion/src/test-video/SOURCE.md` (387 B)

## SOURCE.md

# Readable source

## What it is

A package saved by an integration test. It holds a small scene with a title card and one animated shape. It holds a small scene with a title card and one animated shape. It holds a small scene with a title card and one animated shape. It holds a small scene with a title card and one animated shape. 

## How to render

npx remotion render Main out.mp4
