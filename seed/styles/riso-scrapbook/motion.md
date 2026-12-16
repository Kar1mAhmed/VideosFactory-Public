## Overall

Stop-motion made from printed paper. The picture is never perfectly still because the print re-jitters, but the movement itself is simple: pieces slide, hinge and swap. Text stays crisp and steady the whole time.

## The boil

- Every 3 frames, change the `seed` of the print filter's turbulence, cycling through three or four fixed seeds. Edges and the pink plate shift slightly each step.
- At 30 fps this gives 10 changes a second, the nearest whole-frame match to the 12 fps hand-made feel the board asks for.
- The boil runs on objects and characters only. Headlines and labels are outside the filter.
- Use fixed seeds from a list. No `Math.random()`.

## Animating on threes

Character poses also hold for 3 frames. A run cycle is 6 poses (18 frames). Compute the pose from `Math.floor(frame / 3)` so limbs step instead of gliding. Camera moves and text reveals still run at the full 30 fps.

## Paper entrances

Cut-out pieces **slide in** from the nearest edge over 8 to 10 frames, overshoot their resting place by 12 to 20 px, rotate 3 to 5 degrees past straight, then settle in 4 frames. One overshoot only. Pieces leave faster, in about 6 frames, without overshoot. Stagger pieces by 2 to 3 frames, background first.

## Drift

Between actions, the print keeps living:

- Misregistration offset drifts slowly between (9, 6) and (13, 10) px over about 2 s.
- Grain cycles through its tiles every 3 frames.
- The halftone hill slides 10 px per shot.

## Text

The label line types on per character group or appears whole. Headline words arrive one by one on their spoken word with a 12 px rise over 5 frames and no wobble. The pink word arrives last.

## Camera

Cuts, 2 to 4 s per shot. Inside a shot a short lateral track is fine for a chase or overtake: move the ground and background layers at different speeds, linear while a run cycle plays.

## Named transitions

- **Page flip**: the whole sheet hinges on its left edge and turns in 8 frames, showing cream paper on the back.
- **Plate shift**: the pink plate slides 60 px away from the blue for 3 frames, cut, and snaps back into register in the new shot.
- **Torn strip wipe**: a cream strip with a rough edge crosses the frame in 8 frames.
- **Hard cut on the boil**: cut exactly on a boil step so the change hides in the jitter.

## Checks

Inspect stills on three consecutive boil steps for each shot: text must be identical in all three.
