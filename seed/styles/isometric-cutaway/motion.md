## Camera

One continuous world and one camera transform (translate plus scale) over the whole model. No hard cuts.

- Define named stations as `{z, tx, ty}`: the two videos use hook (zoom 2.4), sky, cut (1), core (17), cross (0.48), net (0.21) and home (1.3).
- Moves between stations take 33 to 48 frames with `cubic-bezier(0.65, 0, 0.35, 1)`. Zoom is mixed in log space about a fixed point, so very large zoom changes (1 to 17) stay smooth.
- Move names: lift, dive, push, pull, wide, home. Each starts a few frames before its trigger word so the new subject is in frame when the word is spoken.
- At a station, add a slow drift toward a second, slightly closer station for long explanations.
- The camera never rotates and the world never turns.

## Assembly

This is the signature motion.

- Pieces drop or rise into place over 20 frames with `cubic-bezier(0.16, 1, 0.3, 1)`, from 70 to 260 px away, staggered 3 to 4 frames apart.
- Opacity reaches 1 within 3 frames so a piece never looks half transparent.
- No overshoot and no settle bounce.
- Order: back cell, right, left, front; lowest level first.
- New ground should start landing as the camera arrives, so the frame is never sparse after a move.
- Widgets that sit on a block (the depth gauge) appear only after that block has landed.

## Easing and pace

- Arrivals ease out strongly; exits use `cubic-bezier(0.7, 0, 0.84, 0)` and are shorter.
- Constant speed only for wave marks, pulses on a cable and network traffic.
- Steady pace: nine beats in 50 to 55 s, with several assembly or draw-on events inside each beat so something changes at least every 0.7 s.
- Every row of the schedule is computed from a word index in the timings file. Nothing is typed in as seconds.

## Draw-ons and reactions

- Cable and network routes draw along their path (26 to 40 frames).
- Cable layers slide out 20 frames each, on the spoken name of the layer. Outer layers dim to about a third when the story focuses on the core.
- Counters ease to their value and land exactly on the spoken number.
- A dismissed object is crossed out in 12 frames, then drops away in 15.

## Type motion

- Latin: words rise into a line mask, 22 frames in, 3-frame stagger, exit 10 frames.
- Arabic: each word is revealed by a clip that opens from its right edge over 18 frames, 4-frame stagger, in reading order, never per letter. Lines exit upward through the mask in 12 frames.
- A headline leaves about 4 frames before the next one starts.

## End

After the voice ends, hold about 1.4 s with framing and text still.
