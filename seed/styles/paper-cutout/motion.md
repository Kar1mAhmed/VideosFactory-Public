## Pace

Fast. The reference video has 23 shots in 48 s, about 2 s each, and no shot is static for more than 0.7 s. Shot boundaries are computed from word timings in a table (`SH` in `base.ts`); never type seconds.

## Cuts and transitions

This style cuts freely. Use, in rough order of frequency:

- **Hard cut or match cut** between related shots (wide to close on the same character).
- **Paper wipe:** a large torn sheet in a palette colour (teal, night blue, gold or red) crosses the frame tilted 6 degrees, fully covering it on the cut frame. 7 frames in with ease-in, 7 frames out with ease-out. Use it to change topic or time; the reference video has four. Pair it with the paper-swish sound.
- **Whip-pan:** the camera snaps sideways with 16 white speed streaks across the frame.
- **Black flash and shake** for a power cut or an impact.

## Camera

- Every shot has a move, usually a slow push-in (for example zoom 0.98 to 1.28) with a small roll of a degree or two, or a pan that follows a running character.
- Camera keys are `[frame, cx, cy, zoom, roll]`, eased in-out between keys with zoom interpolated in log space.

## Stop-motion feel

- `twos(f)`: hold secondary animation for two frames (tail sway, ringing clock, wing flaps, the run cycle).
- `boil(f, seed, amp)`: a small jitter that changes every 4 frames for trembling or nervous parts.
- Pieces arrive like paper placed on a table: slide in a short distance, with a rotation that settles.

## Easing

- Arrivals `cubic-bezier(0.16, 1, 0.3, 1)`, moves between poses `cubic-bezier(0.65, 0, 0.35, 1)`, exits `cubic-bezier(0.7, 0, 0.84, 0)`.
- Small squash and stretch on characters and props (a slapped clock squashes, a landing cat squashes). No elastic overshoot on the camera.

## Headlines

- Each line is a torn strip that lands in 9 frames: it slides in about 70 px, drops 30 px, settles from a 7 degree tilt to a resting tilt of about 1.6 degrees either way, and scales from 1.08 to 1.
- Words then appear right to left, each revealed over 8 frames by a clip opening from its right edge, 4 frames apart.
- Exit: strips slide off sideways in 8 frames, alternate lines in opposite directions.

## Effects

- Poof: white flash circle plus 46 paper confetti rectangles that burst, spin and fall over 40 frames.
- Sound made visible: gold rings 16 px thick that expand from the source, optionally as arcs, travelling across the set to the listener.

## End

Push from wide to the final framing, then a still hold of about 1 s with only tiny ambient motion.
