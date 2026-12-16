## Mood

Light, tidy and friendly, like a well-made explainer. Small tactile sounds for building, airy sounds for camera moves, one warm chime at the end. The voice is always on top and effects sit well under it.

## Music

- A soft mallet and marimba explainer bed. The Arabic video used "Corporate Marimba Explainer Video" (Pixabay), which the user judged a weak pick that was acceptable for now. For a new video, generate a track of the exact length with ElevenLabs Music in the same mood.
- Level: gain -35 dB on a track measured at -9.6 LUFS, about 23 dB under the voice, ducked a further 8 dB while the voice speaks (150 ms attack, 400 ms release, from the word timings).
- 1 s fade-in, 2 s fade-out.

## Ambience bed

`iso-sea-ambience-bed.mp3` loops for the whole video. The raw file is very quiet (-41 LUFS), so a gain of -7 dB places it about 26 dB under the voice. Fade in over 30 frames, out over 45.

## The kit: `projects/01-undersea-cable/sfx/`

| File | Use | Typical gain |
|---|---|---|
| `iso-block-pop.mp3` | a group of blocks landing, a label or stat appearing | -8 to -14 dB |
| `iso-airy-whoosh.mp3` | every camera move | -10 dB |
| `light-shimmer.mp3` | the cable drawing, pulses starting, routes lighting | -11 to -13 dB |
| `message-send-swoosh.mp3` | the envelope leaving the phone, at the start and the bookend | -6 to -7 dB |
| `counter-ticks.mp3` | under a rolling counter, for exactly the counter's length | -9 dB |
| `iso-marimba-chime.mp3` | the one payoff sound, on the final line | -8 dB |
| `iso-sea-ambience-bed.mp3` | the looping bed | -7 dB |

The `abyss-*` files in the same folder belong to the Abyss style. Do not use them here.

## Rules

- One pop per assembly group, never one per block. Vary the pop's playback rate between about 0.85 and 1.28 and its gain by a few dB so repeats do not sound identical. Do the same for whooshes (0.88 to 1.06).
- One payoff sound per video (the chime). No booms or heavy impacts in this style.
- Accents stay at or under 4 per 10 s. The Arabic video has 23 cues in 55 s.
- Every cue starts on a frame taken from the schedule in `base.ts`, which is computed from the word timings.
- Write `cues.json` in the video folder using `remotion/src/isoar50/cues.json` as the template and play it with `remotion/src/isoar50/Sound.tsx`.
- After the render, measure with `ebur128` and normalise the final file to -14 LUFS, true peak at or below -1.5 dBTP.

## Not verified

The mix was checked by numbers only. Nobody has confirmed by ear that the music is audible at -35 dB or that the chime sits in the same key as the music.
