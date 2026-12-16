---
name: Video source
description: Read after the final render of every video, and before changing, translating or reusing an existing one. What a source package holds, how to write SOURCE.md, how to save a package, find one and restore it.
order: 45
---

A video's MP4 is large and is removed from storage once it is published: by a person (Delete the MP4 only), or by itself once the video is posted on every platform of its project and a wait is over (the storage cleanup). What is kept for good is its **source package**: the code and documents the video was built from. An edit, a version in another language and a new video on the same code all start from the package, so it must be complete and its `SOURCE.md` must let a session that has never seen the video work on it.

## What a package holds

The save script collects it; you do not list files by hand.

- Every file in the video's folder (`remotion/src/<video>/`): scenes, timing, `PLAN.md`, the cue sheet, `SOURCE.md`.
- Every file the video imports from elsewhere in `remotion/src/`, followed through: a character rig or theme borrowed from another video is copied in, so the package still builds after that other video changes.
- The components the video imports (`remotion/src/components/<slug>/`), as the copies it was built with, each with its stamp. The dashboard reads the stamps and records which version of which component the video used (Components skill).
- Pointers to the audio and images the code plays from `remotion/public/`, and to the original pictures in the project folder. See Media below.
- The text files of the project folder (`projects/<nn>-<name>/`): script, facts table, word timings.
- Build facts read from the repo: composition id, frame size and rate, the Remotion version, the lines that register the video in `Root.tsx`, its render script.

Not in a package: renders, stills, raw voice takes, `node_modules`, and the bytes of any media file.

## Media is a pointer, never a copy

A package stores code and text only. The save script never uploads a sound, an image, a voice file, a video or a font. It records each one as a pointer:

- a sound effect or music track → the sound library (`sound:<slug>`), matched by the file's content
- a photo, logo or texture → the image library (`image:<slug>`), matched by the `slug` on its entry in the `images.json` beside it (the image library keeps links, not files, so there is no content to match)
- the voice → the registered voiceover (`voiceover:<id>`), matched by the file's content

A restore fetches each file from where its pointer leads. So that every pointer leads somewhere:

- Use library files unchanged. A sound you trimmed, boosted or re-encoded no longer matches its library entry; set gain and timing in the cue sheet instead, or add the changed file as its own sound.
- Add anything new to its library before saving: `add_sound` for a sound you made or sourced; for a picture, logo or texture, record it with `add_image` (its link and search terms) and write the slug on its entry in `images.json`. Register the voice with `add_voiceover` and pass its id to `save_video_source`.
- A file that a script in the package rebuilds from library files (a prepared photo plate, a tinted copy) needs no pointer. Write the command that rebuilds it under Render in `SOURCE.md`.

A media file that matches nothing is still listed in the package, by name and hash only. The save script prints these. Each one must be either added to its library unchanged, or covered by a rebuild command in `SOURCE.md`; otherwise the package cannot be restored in full. For a sound the hash is the pointer: once the file is in its library, the package points at it without a new save. A picture needs its slug in `images.json` and a new save.

### Getting media back

- The restore command fetches every sound and voice pointer to the path it had. Pictures keep a link, not a file: the command lists them with their slugs; get each with `get_images` and save it to its path. If a link has died, a similar picture found with the image's search terms is fine (the Real images skill says how); check its crop in `images.json` still fits. Web video clips are the same: `projects/<nn>-<name>/clips/clips.json` holds each one's link, search terms and the times used, and the Render section of `SOURCE.md` has the command that fetches and trims them again (the Real images and clips skill). Then the package is ready to render apart from the files `SOURCE.md` says to rebuild.
- `get_video_source` has a Media table: each file's path, its pointer and size, then the slugs grouped by tool. To fetch without a restore, pass those slugs to `get_sounds` or `get_images`, or the id to `get_voiceover`, and save each file to the path in the table.
- `read_source_file` on a media path answers with that file's pointer.
- To swap one sound or picture in an edit, change the file at that path and its cue or import; the next save records the new pointer.

Each package has an id (`src_…`) and numbered versions. A video row points at the version it was rendered from. People quote the id to you; a video id (`vid_…`) works wherever a source id does.

## SOURCE.md

One file in the video's folder, about one screen, with exactly these sections. It replaces a separate notes file: build notes and known defects go here.

```markdown
# <video title> — source

## What it is
Two or three lines: the idea, the format, the look. Then the ids (video, voiceover, project),
the frame size, rate, frame count and the composition id.

## Render
The exact commands, from which folder, including any generator to run first.
What must be registered in Root.tsx or package.json.

## Files
A table, one row per file or group: what is in it and when to open it.
Name the file to start reading from. Mark generated files and what generates them.

## Words and language
Where every spoken and on-screen word lives, and the steps to make another language:
which timing file, which indices, which text, which fonts, what to re-run.

## Reusable pieces
Each piece worth taking for another video: its file, its name, what it can do.
Then the components this video used (slug and version), and any change made to a copy that was not saved back.

## Known defects
What is wrong or unchecked, stated plainly. "Nobody has listened to the mix" belongs here.
```

Rules for writing it:

- Write for a session with no memory of this build. Give names it can search for: file, export, constant.
- State facts, not history. "Cue timing follows word indices in `make-cues.mjs`", not "I first tried frame numbers".
- "Words and language" is the section a translation depends on. Walk the code and list every place text is typed, including labels inside scenes.
- "Reusable pieces" is how `list_video_sources` finds this package later, since its search reads `SOURCE.md`. Use the plain words someone would search: "bat rig", "counter", "papyrus rule sheet". A piece listed here is not a component yet; the Components skill says when it becomes one.
- Do not copy rules from skills, the style or the project into it.

## Saving

After the final render, before `add_video`:

1. Write or update `SOURCE.md`.
2. Call `save_video_source` with the project, the video's title, a two-line summary and the voiceover id. It returns a source id and a command.
3. Run the command from the root of the renderer repo. The package is the only copy of the video's code outside your machine: video folders are not in git (Remotion build rules). Run it with `--dry-run` first and read the list: every file the video needs must be there. A line starting with `!` is a warning to act on.
4. Read what the save prints: `pointer:` lines are media it linked; any file listed as being in no library is handled as Media says, then the command is run again.
5. Pass the source id as `source` to `add_video`.

Saving again with nothing changed makes no new version. A video cannot be registered for review without a source.

## Working from a package

Start with `get_video_source` (source id or video id). It returns `SOURCE.md`, the build facts, the file list, the versions, what the package was made from and what was made from it, and a restore command. `read_source_file` reads one file without restoring, which is enough to answer a question or copy one component. `list_video_sources` with `query` finds packages by what they contain.

To work on the code, run the restore command. It will not overwrite a file that differs from the package unless told to; `--into <folder>` restores to another place.

| The request | What to do | How to save |
|---|---|---|
| Change this video | Restore, change, render, check as usual | `save_video_source` with `source` set to the same id: a new version. Then `replace_video_file` on the same video id with that `source` and a `reason` (the old MP4 is deleted). Only when the video is already posted on a platform, which `replace_video_file` refuses: `add_video` with that source |
| The same video in another language | Restore, copy the folder to a new name, follow "Words and language". New script (through script review), new voiceover | A new package with `made_from` set to the original and `relation` `translation` |
| A new video that reuses this one's code | Restore, copy the folder to a new name, keep what is reused, rebuild the rest | A new package with `made_from` and `relation` `remix` |
| A changed copy kept apart from the original | As for a change, in a copied folder | A new package with `made_from` and `relation` `edit` |

Whenever the change is to a copy, update the copy's `SOURCE.md` so it describes the copy.

## When the MP4 was removed

`get_video` and `list_videos` say so. If the file is needed again (a re-upload, a platform that lost it), restore the version the video points at, render, run the finish step, and upload with `get_video_upload_links`. Fix nothing on the way: the point is the same video. If the pinned Remotion version or a font has changed since the save, say so in your report, because the picture may differ slightly.
