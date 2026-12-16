## Camera

One continuous world, one virtual camera `{z, tx, ty}`, no hard cuts. The whole video is a single vertical journey: start on the subject above the surface, go down, go in, come back out, and return to the first frame.

- Named moves used so far: tilt, dive, descend, push, pull, globe zoom-out, rise. Each lasts 32 to 48 frames (1.1 to 1.6 s).
- Moves use `cubic-bezier(0.65, 0, 0.35, 1)`. Zoom is interpolated in log space about a fixed point (`mixCam` in `timing.ts`), so a push and a pan read as one move.
- Between moves the camera drifts by seeded noise, about 5 px horizontally and 7 px vertically. The drift and all ambient motion slow to a stop for the final hold.
- Diagrams that are not part of the world (cutaway, fibre, globe) are screen-space layers whose scale follows the camera zoom, and the world cross-dissolves under them. This replaces a cut. Keep the overlap short: the first video has two dissolves where both layers are visible for a few frames.

## Easing

- Arrivals: `cubic-bezier(0.16, 1, 0.3, 1)`.
- Exits: `cubic-bezier(0.7, 0, 0.84, 0)`, about 60% of the entrance time.
- No bounce, overshoot or elastic motion. Squash and stretch is zero.
- Constant speed only for pulses along a cable, drifting particles and the dashed light on the cable.

## Pace

Steady. About nine beats in 50 s, one per spoken line, each with one main event that lands within 4 frames of its trigger word. Between events something always moves: marine snow, light rays, the surface line, the dashes on the cable. Never fully still for more than 1 s until the end.

## Type motion

- Headlines rise word by word inside a line mask: 18 frames per word, 3-frame stagger, from 1.1em below with a 9 px blur that settles to sharp.
- Exit takes 10 frames: the line moves up 1.3em, blurs to 6 px and fades. A headline has fully left before the next one arrives.
- Counters roll with tabular digits and land on their final value on the spoken number. Whole steps only when the unit is small (0 to 30 ms).
- Leader lines draw on in 12 frames, then the label appears; they retract on exit.

## Signature moves

- Tap ring: a 3 px amber ring grows 50 px and fades over 24 frames.
- Splash: two cyan ellipses, 7 frames apart, widening to 260 px.
- Cable lights outward in both directions from the landing point over 40 frames.
- Cutaway layers telescope out one by one.

## End

Voice ends, then a 45-frame still hold on a complete, readable frame that mirrors the opening.
