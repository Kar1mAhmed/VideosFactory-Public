## Mood

Deep, quiet and spacious. The voice is always clearly on top. Effects are felt, not noticed. Nothing is funny or percussive.

## Music

- A slow dark ambient bed. The first video used "Deep Sea Exploration" (Pixabay), which the user judged a weak pick that was acceptable for now. For a new video, generate a track to the exact length with ElevenLabs Music in the same mood.
- Level: gain -35 dB on a track measured at -10.4 LUFS, which puts it about 23 dB under the voice, then ducked a further 8 dB while the voice speaks (150 ms attack with look-ahead, 400 ms release, built from the word timings).
- 1 s fade-in, 2 s fade-out.

## Ambience bed

`abyss-ambience-bed.mp3` loops for the whole video at -16 dB (about 26 dB under the voice), 1 s fade-in, 2 s fade-out.

## The kit: `projects/01-undersea-cable/sfx/`

| File | Use | Typical gain |
|---|---|---|
| `message-send-swoosh.mp3` | the orb leaving the phone, at the start and at the bookend | -6 to -8 dB |
| `abyss-dive-whoosh.mp3` | the camera crossing the surface; slowed to 0.8 to 0.85 speed for the push-in and the rise | -18 to -24 dB |
| `abyss-sonar-ping.mp3` | arrival on the sea floor; first amplifier pass | -18 to -20 dB |
| `light-shimmer.mp3` | the cable lighting up, pulses starting, a counter landing | -10 to -13 dB |
| `counter-ticks.mp3` | under a rolling counter, cut to the counter's length | -6 dB |
| `abyss-low-boom.mp3` | the one big impact of the video, on the largest number | -14 dB |
| `abyss-ambience-bed.mp3` | the looping bed | -16 dB |

The `iso-*` files in the same folder belong to the Isometric Cutaway style. Do not use them here.

## Rules

- Every cue is tied to a named visual event that is computed from the word timings, never to a typed-in second. Whooshes are aligned by their loudest frame to the fastest frame of the move.
- Density: at most 4 accents per 10 s, one big impact per video, no effect under every word. The first video has 13 cues in 49.5 s and dropped one for density.
- Write `cues.json` in the video folder using `remotion/src/abyss50/cues.json` as the template: id, event reference, asset, peak offset, gain, fade-out and a reason for each cue.
- `Sound.tsx` in the same folder plays the sheet. Reuse it.
- After the render, measure with `ebur128` and normalise the final file to -14 LUFS, true peak at or below -1.5 dBTP.

## Not verified

The mix was checked by numbers only. Nobody has confirmed by ear that the music is audible at this level or that the boom does not mask the spoken number.
