## Mood

A cartoon. Sound effects are part of the jokes and can be much more present than in the explainer styles: in gaps between words an accent may sit close to the voice level. They must never cover a word.

## Music

- Playful oud with pizzicato strings, light and slightly mischievous. The reference track was generated with ElevenLabs Music to the exact length (50 s) and is at `projects/02-cat-egyptian/music/music-cat-oud.mp3`. Generate a new track per video in the same mood; match the instruments to the setting of the story.
- The user wants music low but present. Level: gain -25 dB on a track measured at -17.4 LUFS against a voice at -21.8 LUFS, about 21 dB under the voice, then ducked a further 8 dB while the voice speaks (150 ms attack, 400 ms release, from the word timings).
- 0.5 s fade-in, 1.5 s fade-out.

## The kit: `projects/02-cat-egyptian/sfx/`

| File | Use | Gain used |
|---|---|---|
| `alarm-clock.mp3` | opening ring | -1 dB |
| `poof-transform.mp3` | transformation with confetti | -14 dB |
| `meow.mp3` | reaction in a gap or a laugh | -1 to -5 dB |
| `stomach-growl.mp3` | hunger gag | -9 dB |
| `paws-scamper.mp3` | running | -6 dB |
| `womp-slide-whistle.mp3` | disappointment | -7 dB |
| `power-cut.mp3` | lights going out | -1 dB |
| `bonk.mp3` | collisions | -4 to -9 dB |
| `chips-bag.mp3` | crinkle that travels across the flat | -5 dB |
| `ear-swivel.mp3` | ears turning | -6 to -10 dB |
| `clock-time-passing.mp3` | time-lapse and spinning clocks | -6 to -9 dB |
| `paper-swish.mp3` | every paper wipe | 0 dB |
| `purr-loop.mp3` | looping bed under sleep scenes and the ending | 0 dB (file is very quiet) |

The paper swish is the signature transition sound of the style and can be reused in any Paper Cutout video. The rest are story-specific: reuse what fits and generate new single-sound effects with ElevenLabs Sound Effects for a new story, then add them to the project's `sfx/` folder.

## Rules

- Place the loudest point of an effect on its visual event, or move it into the nearest gap between words. Non-verbal moments in the voice (a laugh, a gasp, a sigh) are good places for a character sound.
- Vary playback rate (about 0.9 to 1.25) and gain when an effect repeats.
- One sound per visible action. Do not stack two effects on the same frame.
- A bed is for a state (purring, sleeping), fades in over about 15 frames and out over 30.
- Write `cues.json` in the video folder using `remotion/src/catar/cues.json` as the template (20 cues plus one bed in 48 s) and play it with `remotion/src/catar/Sound.tsx`.
- After the render, measure with `ebur128` and normalise the final file to -14 LUFS, true peak at or below -1.5 dBTP.

## Not verified

The balance was checked by numbers only. Nobody has confirmed by ear whether music at -25 dB is audible or whether every effect lands as intended.
