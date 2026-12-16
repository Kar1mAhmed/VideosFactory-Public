---
name: Generated footage
description: Read before making any video whose pictures are generated (the project's Visuals setting is generated or mixed, or it is "Claude decides" and the style is built on generated footage, such as Dark Dream). How stills and moving clips are made on the team's Modal models (get_modal_credit first, then generate_stills, generate_takes, get_footage), picked, edited and finished in Remotion, and registered. Costs and limits.
order: 38
---

Some videos are drawn in code; others are built from generated pictures. This skill is the method for generated pictures, for any style. The style still decides the look, the shot rules, the shape of a video and the sound; this skill says how the footage is made and put together.

## Code or generated: the project decides

Every project has a **Visuals** setting (project settings in the dashboard; `visuals` in `update_project`), and its brief prints it:

| Visuals | What you do |
|---|---|
| Drawn in code | Build everything in Remotion. Do not use this skill: `generate_stills` and `generate_takes` refuse the project. |
| Generated footage | Every shot is a generated still and clip, by this skill, then edited and finished in Remotion by the style. |
| Code with generated shots | A Remotion video by its style, with a few generated stills or clips where drawing falls short: a real-looking place, a moving scene behind graphics, a texture. Keep the count small. |
| Let Claude decide | Follow the style. A style whose method or components name generated footage (Dark Dream) uses this skill; other styles are drawn in code. When unclear, ask the person before generating anything. |

Change the setting only when a person asks. If a video seems to need generated footage on a project set to code, ask a person to change it.

## Where it runs

The footage is made by the dashboard on the team's Modal accounts (the same pool as the voice jobs), with the MCP tools `get_modal_credit`, `generate_stills`, `generate_takes` and `get_footage`. You need no Modal account of your own and never run Modal yourself. Locally you need `ffmpeg`, `uv` and Node for Remotion (`npm ci` in `remotion/`).

- Stills: FLUX 3 Klein by default (`model: "flux"`), 896x1600 portrait, a few seconds each. It follows counts ("four doors"), 3D and art styles well. `model: "zimage"` (Z-Image Turbo) only keeps the look of a series made on it: Dark Dream always passes it. Named `<shot>-s<seed>.png`.
- Clips, chosen per take with `motion`:
  - `calm` (the default): Wan 2.2 TI2V-5B, 704x1280, 5.04 s at 24 fps, about 1 minute each. The service adds a steady-camera instruction and a negative prompt against camera moves. Good at a still scene with gentle ambient motion (fog, light, water); bad at actions, camera flights, pans and transformations.
  - `action`: Wan 2.2 I2V-A14B (4-step), 720x1280, 5.06 s at 16 fps, about 1 minute each. No steady-camera instruction: it performs real actions (a door swings open, a hand turns a valve, a person walks, food is cut). Use it for any shot where something must happen; a calm take of an action looks like a still.
- Clips are named `<take>-<k>.mp4`. A take with two or three prompts is one continuous shot: each clip starts on the last frame of the one before.
- **Check the credit first.** Before the first `generate_stills` or `generate_takes` of a video, and again before any large batch, call `get_modal_credit`. It reads every Modal account now and lists the credit it has used and left this month, and marks an account that is low, out of credit or whose usage cannot be read (such an account takes no jobs). The team sees the same table on Settings, Configuration. Estimate the batch from the cost table at the end of this skill. If the batch does not fit in what is left, tell the person before you start, with the estimate and the credit left, and make a smaller batch or wait for their answer. Put the credit you saw and the estimate in the plan.
- There is no daily cap. The dashboard only stops sending jobs to a Modal account with less than $1 of its monthly credit left, or one that does not report its credit; when no account qualifies, the job fails with each account's reason. Do not regenerate for small reasons; use `draft: true` only to check motion cheaply.

## What the style gives you

Before the first job, find in the style (the brief prints it):

- **look**: the text added after every still prompt, so all videos of a series match. For Dark Dream it is `look` in `projects/09-dark-dream/plan.json`. A style without one: write one from its palette and art direction, show the person the first stills, and keep it in the project's plan file once approved.
- **motion look**: the text added after every clip prompt (Dark Dream: `motion_look` in the same plan).
- **the shape of a video**: how many places, how long, which shots are continuous takes, and how they join (Dark Dream: the Motion guide, "Shape of a video").
- **picking rules**: what a good still is for this style (Dark Dream: the Art direction guide).
- **the finish layer**: the shared Remotion code that grades and joins the clips (Dark Dream: `remotion/src/darkdream/`), and its example video to copy (Dark Dream: `remotion/src/darkdream-10/`).
- **sound**: music only, a voiceover, or both (Dark Dream: music only, the Sound guide).

## 1. Idea → the script

Write the video as a script for approval, like any other project: a title, then one line per shot saying the place and what moves (and, if the style has a voice, the narration). Follow the style's shape. The script text is what a person approves. Every video has new places.

## 2. Plan → `projects/<nn>-<name>/plan.json`

The record of the video: `look`, `motion_look`, `seed`, `shots` (one still prompt per place) and `takes` (which still each take starts from and its clip prompts). The tools take the same fields. For Dark Dream copy `projects/09-dark-dream/plan.json`.

## 3. Stills, then pick

Call `generate_stills` with the project, `look` and `shots` (4 seeds per shot by default; add `model: "zimage"` only for Dark Dream). Wait with `get_footage` (`wait_seconds: 25`) until ready (1 to 3 minutes; the first job of the day may take longer while a GPU starts), then run its download commands from the project folder: the stills land in `stills/<shot>-s<seed>.png`.

Look at every still and pick one per shot by the style's rules. Always reject: malformed bodies or hands, faces turned to the camera unless the style wants them, text or logos, and anything toy-like when the style is serious. If none passes, change that shot's prompt and call `generate_stills` again for that shot only, with other `seeds`. Write the picks and the stills job id into the plan.

A still can be the shot on its own: for "code with generated shots" a picked still with a slow Remotion move (zoom, drift, parallax) is often enough and costs no clip.

## 4. Motion

Call `generate_takes` with `stills_job`, `motion_look` and `takes`: `{"<take>": {"still": "<shot>-s<seed>.png", "prompts": ["...", "..."], "motion": "calm"}}`. One job can hold all the takes of a video (5 clips take about 8 minutes). Wait with `get_footage`; files that are ready can be downloaded while the rest run. Clips land in `clips/<take>-<k>.mp4`.

For an `action` take, write the action as one plain physical sentence about what is in the still ("the gloved hand pushes the red door and it swings slowly open, warm light floods in, the camera moves forward through the doorway"). Start from a still where the action is about to happen (the door already ajar, the hand on the handle): the model continues what it sees. Never ask a person to appear who is not in the still; it may invent one. One action per clip.

For a `calm` take, write each clip prompt for a steady camera with only a very slight, slow drift: the subject stays nearly still and only small ambient things move, such as mist, smoke, water, flames, wind in leaves or small creatures in the background, chosen to fit the place. At most one slow, small change per clip. Never ask for camera flights, pans, travelling or transformations; prompts that fight the service's steady-camera instruction give messy clips. In a take of two or more clips, each later prompt continues the same scene; it does not move to a new place. Camera movement, where the style wants it, is added in Remotion (a slow zoom and sideways drift per take), never by the model.

Extract a few frames of each clip and check for camera moves, morphing bodies, sudden changes and cuts. Regenerate a bad take alone with a different `seed`.

## 5. Edit → render

Copy the clips to `remotion/public/video/<style>/<nn>-<name>/`. If the style has a finish layer, copy its example entry to `remotion/src/<style>-<nn>/` and replace its shot list; the shared finish layer is not changed for one video. Otherwise build the video in its own composition by the style, with the clips as `OffthreadVideo` layers under the style's graphics. Render from `remotion/` (Dark Dream renders muted, since its music is mixed afterwards):

```
npx remotion render src/darkdream-<nn>/index.tsx DARKDREAM ../projects/<nn>-<name>/out/silent.mp4 --codec=h264 --pixel-format=yuv420p --color-space=bt709 --muted
```

Extract frames at each join and check that takes run on without a jump and that the transitions are the style's.

## 6. Sound

By the style. Music-only styles (Dark Dream): download the approved tracks with `get_sounds` into `projects/<nn>-<name>/music-src/`, then:

```
uv run tools/darkdream/music.py pick --video <silent.mp4> --out projects/<nn>-<name>/music-pick projects/<nn>-<name>/music-src/*.mp3
uv run tools/darkdream/music.py mux --video <silent.mp4> --hits projects/<nn>-<name>/music-pick/hits.json --out projects/<nn>-<name>/out
```

Look at `music-pick/hits.png`: each red line must sit on a visible jump. Give the person one video per track to choose from unless they already chose a track. Styles with a voice: make the voiceover by the brief first and cut the takes to it.

## 7. Register and publish

Write the entry's `SOURCE.md` by the Video source skill (for Dark Dream say which track and start time the music uses: `music.py` mixes it, not Remotion). Save the package with `save_video_source` and `scripts/save-source.mjs remotion/src/<style>-<nn> --project-dir projects/<nn>-<name>`, then `add_video` with the source id, the script id, the sounds used, and in `notes` the stills and takes job ids and the picks. Upload the final MP4 with the commands it gives. A person approves and publishes it in the dashboard, or asks you to schedule it with `schedule_video`.

## Cost and time (measured 2026-12-10, H100, paid from the team's Modal credit)

| Step | Time | Modal credit |
|---|---|---|
| 16 candidate stills (4 places x 4 seeds) | about 2 min with start-up | about $0.24 |
| 5 clips | about 14 min | about $1.00 |

Rendering and sound run locally and cost nothing. A Dark Dream video (4 places, 5 clips) costs about $1.25.
