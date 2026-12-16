## Pace

Fast. The reference video has 28 shots in 52 s, about 2 s each. Each shot's start frame is the frame of a spoken word (looked up with `wf('word')`), and nothing is static for more than 0.7 s.

## Transitions

Each shot has an enter type in the shot table in `Marathon.tsx`. The reference uses 10 whip-pans, 4 swishes and 3 punch-ins; the rest are cuts.

| Name | What happens | Use for |
|---|---|---|
| `whipL` / `whipR` | both shots slide 1150 px over 10 frames with `cubic-bezier(0.7, 0, 0.3, 1)`; blur peaks at 18 px on the midpoint | moving along the race to the next situation |
| `swish` | the new shot slides up from below as a sheet over 10 frames, settling from a -9 degree tilt, with a soft shadow on its top edge | a new character or chapter ("Meanwhile...") |
| `punch` | hard cut, then zoom settles from 1.18 to 1 in 7 frames | a sudden fact or a win |
| `cut` | hard or match cut | continuing the same situation, or returning to an earlier shot |

The transition midpoint sits on the trigger word.

## Camera inside a shot

- Each shot is an SVG world behind a camera with position, zoom and roll. Typical moves: slow push (1 to 1.06), pan with a moving group, tracking shot where the scenery scrolls and the character stays in frame, a short shake on a bang.
- Tracking shots scroll three scenery depths at 0.3, 1 and 1.25 times the scroll.

## Character motion

- Runs are an 8-frame cycle with squash and stretch; the dog gallop is also 8 frames. Cycles run at constant speed.
- Things pop in with a small overshoot (`cubic-bezier(0.34, 1.56, 0.64, 1)` over 8 to 9 frames): chips, labels, bubbles, props.
- Other arrivals use `cubic-bezier(0.16, 1, 0.3, 1)`.

## Type motion

- Headline words slam in one at a time, each on the frame its word is spoken: 7 frames, starting 1.9 times size and 24 px high, dipping to 0.94 and settling at 1. The headline builds with the voice and is complete when the sentence ends.
- Lower-thirds wipe in from the left in 9 frames.
- Stamps drop from 2.6 times size in 5 frames. Pair with the stamp sound.
- Counters in chips and the scorebug step through whole numbers and land on the spoken number.

## Gag effects

Confetti on a win, dust clouds behind runners and cars, speed lines, a white camera flash, dizzy stars and spiral eyes, Zzz for sleep.

## End

Match cut back to an earlier shot for the twist, land the last prop on the final word, then hold a clean readable frame for about 1 s with confetti settling.
