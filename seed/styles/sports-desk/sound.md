## Mood

Live event energy with a comic edge. The voice is a commentator and stays on top. Effects are literal: what you see is what you hear, once.

## Music

- Match the music to the period and place of the story. The reference (1904) uses solo ragtime piano, generated with ElevenLabs Music to the exact length (52 s): `projects/03-1904-marathon/music/music-ragtime.mp3`.
- Level: gain -27 dB, ducked a further 8 dB under the words (150 ms attack, 400 ms release, from the word timings). The target is roughly 20 to 23 dB under the voice; measure the new track's loudness and set the gain to hit that.
- 0.5 s fade-in, 1.5 s fade-out. In the final hold the music and the payoff sound should be audible but low.

## The kit: `projects/03-1904-marathon/sfx/`

| File | Use | Gain used |
|---|---|---|
| `paper-swish.mp3` | whip-pans and swish transitions (not every one) | -8 to -12 dB |
| `starting-pistol.mp3` | race start | -8 dB |
| `old-car-breakdown.mp3` | engine chug under a ride, backfires on the breakdown | -12 dB |
| `camera-flash.mp3` | photo moment | -11 dB |
| `crowd-cheer-to-boo.mp3` | the crowd turning | -12 dB |
| `rubber-stamp.mp3` | a stamp graphic landing | -9 dB |
| `apple-bite-gurgle.mp3` | eating gag | -14 dB |
| `snore.mp3` | nap, and the callback at the end | -12 to -20 dB |
| `dog-chase.mp3` | barking chase | -4 dB |
| `woozy-wobble.mp3` | dizzy character | -18 dB |
| `fanfare-ding.mp3` | medal or final payoff | -12 to -14 dB |
| `heat-wind-cicadas.mp3` | short heat ambience under one shot | -15 dB |

Reusable in any Sports Desk video: paper swish, pistol, crowd, stamp, camera flash, fanfare. The others are story-specific; generate new single-sound effects with ElevenLabs Sound Effects for a new story and add them to that project's `sfx/` folder.

## Rules

- Place each effect so its loudest point lands on the visual event: start frame = event frame minus the file's measured peak offset, plus 1. If that would cover a word, move it into the nearest gap.
- Not every transition gets a swish. The reference has 17 transitions and 5 swish cues. Vary playback rate (1.1 to 1.25) on repeats.
- A long file can serve several beats: the car file starts with its first 165 frames trimmed so the chug sits under the ride and the backfires land on the spoken words.
- Cut an effect short when its tail would cover a quiet line.
- Write `cues.json` in the video folder using `remotion/src/marathon/cues.json` as the template (18 cues in 52 s, a reason for each) and play it with `remotion/src/marathon/Sound.tsx`.
- After the render, measure with `ebur128` and normalise the final file to -14 LUFS, true peak at or below -1.5 dBTP.

## Not verified

The mix was checked by numbers only. Nobody has confirmed by ear that music at -27 dB is audible on a phone or that the backfires and barks sit clearly under the words.
