## Camera and movement (the most important rule)

Every clip looks as if it was filmed on a steady camera on a slow slider: not fully locked, but drifting very slowly and only very slightly (a barely noticeable push in or a tiny sideways float). No pans, tilts, orbits, fast zooms, flying or travelling, no handheld shake.

The main subject barely moves. The life of the shot comes from small, slow, ambient motion around it, for example:
- mist or fog drifting, smoke or glowing vapour curling up, dust or embers floating;
- water rippling, rain falling, a slow drip;
- candles or lamps flickering, a glow slowly breathing;
- grass, leaves, cloth or hair swaying in a light wind;
- small creatures far in the background: moths, butterflies, birds, fish.

These are examples, not a checklist: pick what fits the place, and only one or two per clip. At most one small, slow change of the subject per clip (an eye opens, a head turns a little, a light comes on). No big changes: nothing transforms, appears out of nowhere, or leaves the frame.

The footage service enforces this too: it adds a slow-drift steady-camera sentence to every take prompt and puts camera moves, big motion and transformations in the negative prompt. Write prompts that agree with it; a prompt that asks for a camera flight fights it and gives a messy clip.

Not 100 % still: the Remotion layer adds one very small, slow camera move per take, the same in every video. Over the whole take it zooms from 1.02 to 1.08 and floats sideways by 0.8 % of the width (alternating left and right from take to take). It follows the take's time, so it runs on smoothly across the join of a continuous take. Together with the clip's own slight drift, that is all the camera movement the viewer sees; do not add more.

## Takes and cuts

- **Continuous take:** two clips where the second starts on the last frame of the first (the `takes` entry point does this). Use the first clip from 1.5 s for 3.54 s, then the second clip from its second frame (1/24 s, because its first frame repeats the last frame of clip 1) for 3.5 s, with `fadeIn: 0`. The viewer sees one long, calm shot where the scene slowly develops.
- **Between takes:** a 0.25 s dissolve.
- **Shape of a video (owner, 2026-12-11):** four places in about 17 s. Take A is one continuous take (2 clips, about 7 s). Then shots B, C and D are one clip each (from 0.6 s for 3.6 s), with a 0.25 s dissolve before each. That is 3.54 + 3.5 + 3 x 3.6 - 3 x 0.25 = 17.1 s. Keep the whole video at about 17 s: more places means shorter shots, not a longer video.

  Shot list (the `SHOTS` of `remotion/src/darkdream-<nn>/index.tsx`, with `F = 1 / 24`):

  ```
  {src: '<dir>/a-1.mp4', from: 1.5, len: 3.54},
  {src: '<dir>/a-2.mp4', from: F,   len: 3.5,  fadeIn: 0},
  {src: '<dir>/b-1.mp4', from: 0.6, len: 3.6,  fadeIn: 0.25},
  {src: '<dir>/c-1.mp4', from: 0.6, len: 3.6,  fadeIn: 0.25},
  {src: '<dir>/d-1.mp4', from: 0.6, len: 3.6,  fadeIn: 0.25},
  ```

  This shape comes from the test the owner chose as the best (2026-12-11): a steady chapel take, then the swamp well with rising green smoke, with the slight drift and the track witch.
- **Start and end:** 0.4 s fade from black at the start, 0.8 s fade to black at the end (built in).

## Pace

Calm and quiet. Each clip is 5.04 s at 24 fps; only the steady middle of it is used. Nothing happens fast: glows breathe, fog drifts, water ripples, a head lifts slightly. A take prompt describes the still scene and its ambient motion, plus at most one slow change; never a sequence of events or a journey.

Prompt pattern: `<subject> stays still <where>. <one or two ambient motions>. <optional: one slow, small change>.` Example: "The veiled figure stands perfectly still at the altar. Candles flicker on the black water and mist drifts slowly between the pews."

## Finish (in Remotion, the same for every video)

Saturation 1.38 with contrast 1.1; a blurred bright copy screened on top for bloom (saturation 1.75, opacity 0.47); 46 glowing motes in cold blue, violet, magenta and green drifting upward; a violet soft-light tint; a vignette; fine grain at 0.11; a 2.5 % flicker; the slow zoom and sideways float above. Do not change these numbers unless a person asks for a different look: they are the approved look of 2026-12-10.

## What differs from the global motion rules

There is no voice, so nothing is timed to words. Nothing is drawn or animated by code except the finish layer. Shot changes may land on the music's beats if the music has them, but the default is the fixed timing above.
