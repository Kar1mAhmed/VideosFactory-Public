# Production brief: Brief project

- Project id: `<prj-id>` (slug `brief-project`)
- Status: draft
- Language: en
- Target length: 50 seconds
- Videos per day: 1
- Visuals: **Claude decides from the style** (Base style). If the style is built on generated footage (its method or components name generate_stills / generate_takes or services/footage), follow the Generated footage skill; otherwise draw in code. When unsure, ask the person which they want before generating anything.
- Voice: English F: warm, lively narrator (local voice model `en-f`). Make voiceovers with `generate_voiceover`, then fetch the MP3 and its word timings with `get_voiceover`. Do not use ElevenLabs for this project's voiceovers.
- Voice style: a steady narrator throughout; at most one or two lines with a stronger emotion.
- ElevenLabs key: none added. Ask a person to add one under Settings, Configuration.

## Which source wins

Global skills and the server's rules are the defaults for every project. A project can override any of them for itself: when they disagree, the project wins, in this order: the project's settings (length, voice, voice direction, tone, audience), then the project's instructions, then the project's style, then the global skills, then your own judgement. If the project's instructions contradict its own style, ask. Overrides listed under Project overrides are confirmed by a person: follow them without asking. Any other conflict you notice between the project and a global rule is not confirmed yet: before relying on it, ask the person whether the project's version is intended. If they say yes, add it as one line to the project instructions' `## Overrides` section with `edit_project_instructions`, naming the skill and the rule (for example `- Sound design: effects 6–9 dB under the voice`), so the next session finds it confirmed; if they say no, fix the project's text. When nobody can answer (a request of kind full), follow the project and name the unconfirmed conflict in the video's notes and in `log_activity`. Write only differences into a project; never copy a global value into it just to restate it.

### Project overrides (confirmed)

None yet. Every global rule applies as written.

A project for the brief test.

## Project instructions

## Script writing

Short lines.

## Style: Base style (version 1)

Style id: `<sty-id>` · scope: project · copied from library style `<sty-id>` v2

A style made by a test

### Style contract (binding on every video)

- Colours: use only the palette (Ground #F4F1EA, Surface #DDD8CC, Ink #16161A, Accent #E8453C, Support #2F5BEA). No other colours, tints included, unless the art direction guide says so.
- Fonts: Latin headline Bricolage Grotesque 800, Latin body DM Sans 500; Arabic headline Lemonada 700, Arabic body IBM Plex Sans Arabic 500. No other families.
- Drawing: flat-vector, depth layered, fill flat, corners soft, outline none, shadow none, texture none, glow never.
- Captions: lower position, sentence case, reveal per word, highlight accent-word, background none.
- Motion: fast pace, camera cuts, easing ease-out-strong, about 3s per shot.
- Characters: occasional.
- Real images (photographs and logos): welcome where the script calls for the real thing. Never place one untreated. This style has no photograph settings yet: propose a treatment that uses only its palette, texture and edge rules, show a still to a person, and save what is approved with update_style.
- Format: 9:16 at 30 fps.

### Tokens

```json
{
  "schema": 1,
  "identity": {
    "tagline": "",
    "bestFor": [],
    "avoidFor": [],
    "keywords": []
  },
  "palette": [
    {
      "id": "ground",
      "role": "ground",
      "name": "Ground",
      "hex": "#F4F1EA",
      "usage": "Background"
    },
    {
      "id": "surface",
      "role": "surface",
      "name": "Surface",
      "hex": "#DDD8CC",
      "usage": "Large shapes"
    },
    {
      "id": "ink",
      "role": "ink",
      "name": "Ink",
      "hex": "#16161A",
      "usage": "Text and outlines"
    },
    {
      "id": "accent",
      "role": "accent",
      "name": "Accent",
      "hex": "#E8453C",
      "usage": "Emphasis"
    },
    {
      "id": "support",
      "role": "support",
      "name": "Support",
      "hex": "#2F5BEA",
      "usage": "Scene colour"
    }
  ],
  "typography": {
    "latin": {
      "display": {
        "family": "Bricolage Grotesque",
        "weight": 800,
        "transform": "none"
      },
      "body": {
        "family": "DM Sans",
        "weight": 500,
        "transform": "none"
      }
    },
    "arabic": {
      "display": {
        "family": "Lemonada",
        "weight": 700,
        "transform": "none"
      },
      "body": {
        "family": "IBM Plex Sans Arabic",
        "weight": 500,
        "transform": "none"
      }
    },
    "notes": ""
  },
  "rendering": {
    "technique": "flat-vector",
    "method": "",
    "depth": "layered",
    "fill": "flat",
    "corners": "soft",
    "outline": {
      "mode": "none",
      "width": 0,
      "color": "ink"
    },
    "shadow": {
      "mode": "none",
      "opacity": 0.25,
      "offset": 12
    },
    "texture": {
      "mode": "none",
      "amount": 0.2
    },
    "glow": false
  },
  "captions": {
    "position": "lower",
    "case": "sentence",
    "reveal": "word",
    "highlight": "accent-word",
    "background": "none"
  },
  "motion": {
    "pace": "fast",
    "camera": "cuts",
    "easing": "ease-out-strong",
    "squashStretch": 0,
    "shotLengthSec": 3,
    "transitions": []
  },
  "characters": {
    "use": "occasional",
    "build": "",
    "proportions": "",
    "face": ""
  },
  "sound": {
    "musicMood": "",
    "instruments": [],
    "sfxKit": "",
    "musicUnderVoiceDb": null
  },
  "photo": {
    "use": "welcome",
    "treatment": "",
    "light": "",
    "frame": "",
    "logos": "",
    "textures": [],
    "credit": ""
  },
  "format": {
    "aspect": "9:16",
    "fps": 30
  },
  "disclosure": {
    "realistic": false
  }
}
```

### Theme module

Save this as the video's `theme.ts` and import colours and values from it. Never retype a hex value or a font name in scene code.

```ts
// Generated from the "Base style" style. Do not edit by hand: change the style in the dashboard.

export const colors = {
  "ground": "#F4F1EA", // ground: Background
  "surface": "#DDD8CC", // surface: Large shapes
  "ink": "#16161A", // ink: Text and outlines
  "accent": "#E8453C", // accent: Emphasis
  "support": "#2F5BEA", // support: Scene colour
} as const;

export const style = {
  "schema": 1,
  "identity": {
    "tagline": "",
    "bestFor": [],
    "avoidFor": [],
    "keywords": []
  },
  "typography": {
    "latin": {
      "display": {
        "family": "Bricolage Grotesque",
        "weight": 800,
        "transform": "none"
      },
      "body": {
        "family": "DM Sans",
        "weight": 500,
        "transform": "none"
      }
    },
    "arabic": {
      "display": {
        "family": "Lemonada",
        "weight": 700,
        "transform": "none"
      },
      "body": {
        "family": "IBM Plex Sans Arabic",
        "weight": 500,
        "transform": "none"
      }
    },
    "notes": ""
  },
  "rendering": {
    "technique": "flat-vector",
    "method": "",
    "depth": "layered",
    "fill": "flat",
    "corners": "soft",
    "outline": {
      "mode": "none",
      "width": 0,
      "color": "ink"
    },
    "shadow": {
      "mode": "none",
      "opacity": 0.25,
      "offset": 12
    },
    "texture": {
      "mode": "none",
      "amount": 0.2
    },
    "glow": false
  },
  "captions": {
    "position": "lower",
    "case": "sentence",
    "reveal": "word",
    "highlight": "accent-word",
    "background": "none"
  },
  "motion": {
    "pace": "fast",
    "camera": "cuts",
    "easing": "ease-out-strong",
    "squashStretch": 0,
    "shotLengthSec": 3,
    "transitions": []
  },
  "characters": {
    "use": "occasional",
    "build": "",
    "proportions": "",
    "face": ""
  },
  "sound": {
    "musicMood": "",
    "instruments": [],
    "sfxKit": "",
    "musicUnderVoiceDb": null
  },
  "photo": {
    "use": "welcome",
    "treatment": "",
    "light": "",
    "frame": "",
    "logos": "",
    "textures": [],
    "credit": ""
  },
  "format": {
    "aspect": "9:16",
    "fps": 30
  },
  "disclosure": {
    "realistic": false
  }
} as const;

```

### Example frames and references

Look at these before designing a shot: call `get_style_asset` with style `<sty-id>` and the asset id.

- `example-test-1` (example, image/png): Test frame 1
- `example-test-2` (example, image/png): Test frame 2
- `example-test-3` (example, image/png): Test frame 3

## Captions for each platform

This project has no platform account yet: write captions for all four (YouTube, TikTok, Instagram, Facebook).

Write captions for every platform the project posts to, in the project's language, with `captions` on add_video or update_video: `{ youtube: {title, text, hashtags}, tiktok: {text, hashtags}, instagram: {text, hashtags}, facebook: {title, text, hashtags} }` (hashtags without #). A video cannot go to review without a caption for each platform the project has an account on (all four while it has none yet). Each platform gets its own text, written for how people find and watch there; never paste the script, and never the same text on every platform. YouTube: a searchable title of at most 100 characters that names the subject (the hook, not clickbait), a first description line that repeats the search words in other wording, 1-3 sentences, then 3 hashtags including Shorts; the description is counted in UTF-8 bytes, 5,000 at most, so Arabic text fits about half as many letters; no < or >. TikTok: one or two short lines with the words people would search, that make them watch to the end, 3-4 hashtags (2,200 characters). Instagram: a first line that works alone (the rest is folded after about 125 characters) with the search words in it, then 1-2 lines, 3 hashtags (5 at most since December 2025). Facebook: a short title and 1-2 sentences, up to 3 hashtags. Use the channel name from Channel identity, never the project name. Mix broad and specific hashtags, and vary them between videos: identical captions read as spam. How to write each one well is in the skill `platform-captions` (Titles and captions). A person reviews and may edit them before posting.

## How published videos performed

No posted video has statistics yet. When there are some, this section lists the strongest and weakest.

## Components

Reusable code lives in the component library, stored with the dashboard so every session on every machine has it. It is not kept in a video's folder and not in git. A component belongs to one project. Every project has its own style, characters and look, so a video uses only its own project's components: never fetch, copy or imitate a piece of another project. Before you build a character, a set, a prop, an effect, a type treatment or a helper, read the catalogue below and look further with `search_components` for the project; open a candidate with `get_component` (its COMPONENT.md and its preview picture) and fetch it with the command it returns. A component marked **Always use** is binding: the channel shows that piece the same way in every video, so use it and do not redraw it. Every other component is an offer, never a duty: use it when it fits the shot as it is or through its props, extend it when it nearly fits, and build new when it does not. Never bend a scene to fit a component, and reuse building blocks, not shots: a video made of the same pieces staged the same way as the last one is a repeat. Where the project's instructions say what must change from video to video, they win. Save a piece with `save_component` in three cases only: it is part of the channel's identity (save it with the first video), you are about to build or copy it for the second time, or it is a costly rig or engine that is not tied to one script. A one-off subject, a whole scene and anything bound to one script's timing stay in the video's source package. The Components skill (`get_skill` with `components`) has the tests, the build contract and the steps.

### Catalogue

Nothing is saved for this project yet. Earlier videos' pieces are in their source packages: `list_video_sources` with `query` finds them, and the first one you take for a second video is the one to save as a component.

## Sound library

Sound effects and music come from the VideosFactory sound library first. The library holds over ten thousand sounds and every look at it costs database reads, so search it the cheap way: read `sound_library_overview` at most once per session (the brief already lists the categories), then find every cue of the video with ONE `search_sounds` call that passes them all in `searches`, each with 2 to 5 concrete words (what it sounds like, e.g. "paper whoosh" or "low cinematic boom") plus `kind` and, when it matters, `max_seconds` or `loop`. Download the picks with `get_sounds`. If a cue finds nothing good, retry only that cue with different words or a `category`; never repeat a search you already ran, and never page through `list_sounds` to look over the whole library. Fix a sound with `update_sound` only when its description or tags are clearly wrong, not to polish it. Go outside the library (generate with ElevenLabs, or another source the Sound design skill allows) only when nothing in it fits the moment, and then add the new file to the library with `add_sound` so the next video can reuse it. Never use a sound from an external source without recording its source and licence in the library.

- Sound effects: 0
- Music tracks: 0

## Image library

Some moments need the real thing, not a drawing: when a video is about one specific, named thing (this building, this yacht, this watch), the viewer wants to see it. Whether a shot uses a real image, a drawn version, or both is a judgement made from the script, the style and the project's instructions, by the Real images and clips skill; there is no fixed count. The same goes for a company or brand the script names: its real logo says more than a made-up sign. Look in the VideosFactory image library first with `search_images`, and get the ones you pick with `get_images`. The library stores no files: each image is a record of its file link, the page that states its licence, and the search terms that find it. `get_images` gives the link to download; when a link has died, find the same picture or a similar one with its search terms and carry on, an exact match is not needed. Search outside (free-licensed sources first, as the skill lists them) when the library has nothing that fits, and record what you use with `add_image`: the direct file link, the source page, the words you searched with, author, licence, credit line and how sure the rights are, so the next video can find it again. Never upload the picture anywhere. Never use an image without recording where it came from, never pass off a render or a generated picture as a photograph of the real thing, and never redraw or alter a logo. Blend every image the way the project's style says under Photographs. Short video clips from the internet follow the same skill (its Video clips section: licensed sources only, 2 to 8 s, original audio muted by default, link and search terms recorded in the video, never the file); the library has no clip records yet, so `add_image` is for pictures only. Pass the slugs of the images a video used to `add_video`.

- Photographs: 0
- Logos: 0
- Textures: 0

## Scripts come first

Write scripts with `add_scripts`. By default a script arrives approved, ready for its voiceover and video; a person can still read it on the project's Scripts tab, comment or reject it. A project whose setting `requireScriptApproval` is on (Settings tab, "Wait for approval before videos") waits instead: its scripts arrive in review and only a person approves them. `get_script_work` says which way the project works. Start every scripting or production job with `get_script_work`: it lists what a person asked for, the comments waiting for you and the approved scripts waiting for a voice and a video. Fix a script with `revise_script` and answer each comment with `resolve_comments`. A comment that is about the channel's writing in general (or that you judge applies to every script) goes into the project instructions' `## Script writing` section with `edit_project_instructions` before you resolve it, so the next script already follows it. If a comment is unclear, answer it with a question instead of guessing. Make voiceovers and videos only from approved scripts: use the approved text word for word (add only audio tags) and pass the script id as `script_id` to `add_voiceover` and `add_video`. A request of kind "full" means the person approved in advance, whatever the setting; close it with `close_script_request` when the videos are registered. You never approve, reject, delete or change the status of a script on your own: a person does, or the project's setting does. Only when a person asks you to, in chat or in a request: `set_script_status` (review, changes, approved, rejected), `edit_script` (any script not yet produced; its status stays), `delete_script` (recoverable with `restore_script`), each with the person's request in their words as `reason`, which the script's history keeps. Before proposing topics, read `list_scripts` (and `list_videos`) so a channel does not repeat itself.

## Recording the work

Register what you make. After the final voiceover take for a video, call `add_voiceover` with the exact script that was sent (tags included), the voice and settings, the id of the approved script it was made from, and upload the audio (a voiceover made with `generate_voiceover` is registered already: pass its id and the script id there, and skip `add_voiceover`). After the final render, call `add_video` with the title, the clean script, the script id, the voiceover id, the source id, the slugs of the library sounds and library images used, and `captions`: the title, caption and hashtags for each platform the project posts to, written by the Titles and captions skill (a video does not go to review without them), and upload the MP4, a poster frame and the small preview copy. Register only the take and the render that go into the video, not every attempt. A video starts in review; a person approves it in the dashboard; use `update_video` to fix its details or move it between draft and review. A video fixed after review keeps its id: call `replace_video_file` with the video id and a one-line `reason` (plus what changed: `duration_ms`, `source` after saving the new version, `voiceover`, `script`, `notes`, `captions`) and run the commands it returns. The old MP4, poster and preview are deleted, not kept, so never register a fixed render as a new video and never set the old one to draft. Only a video already posted on a platform is refused; its fix is a new video. Schedule or post an approved video only when a person asks you to, with `schedule_video` (the same posts the Publishing page makes); approve it there (`approved_by_person`) only when the person asked in this chat to approve it, with their words. `list_publications` shows what is scheduled, `reschedule_publication` and `cancel_publication` change a queued post. Before a video is published or scheduled (and before you plan a batch of videos for a project), call `get_channel_health` for the project: a RED channel gets nothing new until a person fixes the reason (`schedule_video` refuses it unless the person, told why, asks in chat to override); say what is AMBER and adjust the video for it (a different hook and structure when scripts overlap, a later slot when the pace is over the limit).

## Global skills

The defaults for every project. Where the project (settings, instructions, style) disagrees with a skill, the project wins: see Which source wins and Project overrides at the top of this brief.