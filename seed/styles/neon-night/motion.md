## Overall

Fast, with cuts. Global easing rules apply. The style adds one signature behaviour: a sign is drawn first and switched on second.

## Draw on, then light up

Every new character or prop enters in two steps:

1. **Draw**: each tube draws along its path with `stroke-dashoffset` over 8 to 12 frames, tubes staggered by 2 frames, at 45% opacity and without the glow filter.
2. **Light up**: on the trigger word, opacity jumps to 100% and the glow turns on with a starter flicker: on 2 frames, off 1, on 1, off 1, then on. Total 6 frames.

Do this in full for the main character once per video. Later entries can shorten the draw to 6 frames.

## Flicker for emphasis

On an important word, the accent word in the headline and the related tube dip to 60% opacity for 1 frame, twice, 3 frames apart. Use it at most once per shot. Do not flicker continuously; it reads as a rendering fault.

## Idle life

A lit sign should never be fully frozen. Pick one per shot: glow opacity breathing between 90% and 100% on a 2 s sine, the tail curve swaying 4 degrees, an ear twitch every 2 s, or a blink (eye rings squash to a line for 3 frames).

## Character motion

Move whole tubes, do not redraw them. Head and ears rotate about the neck point, the tail rotates at its root, paws slide. Squash and stretch is small: 5 to 8% on a jump or a surprise. Night-scene eyes scale up from 0.6 to 1 in 5 frames when they start to glow.

## Camera

Cuts between shots, 2 to 4 s each. Inside a shot the camera may push in slowly (scale 1 to 1.06 over the shot). No parallax.

## Named transitions

- **Power-cut**: all tubes switch off within 2 frames, 3 frames of plain navy, then the next scene draws on.
- **Flicker cut**: the outgoing scene flickers twice and the cut lands on the second dark frame.
- **Sign swap**: one tube stays lit across the cut and becomes part of the next drawing (a moon ring becomes a clock ring).

## Text

Headlines reveal per word with a 10 px rise over 6 frames. The accent word lights up 2 frames after it lands. Arabic reveals from the right.

## Render caution

Never animate blur radius. Animate opacity and transform of an already filtered group. Check render time per frame after adding any third glow group.
