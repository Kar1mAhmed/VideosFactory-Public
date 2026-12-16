## One rig, many looks

Every person is the same jointed rig in `characters/Human.tsx` with a different `Look`. Do not draw a new figure; define a new look.

## Construction

- Side view, facing right; mirror with `flip`. Feet at y 0, about 620 units tall at scale 1.
- Legs: thigh 120 and shin 128 units, drawn as one round-capped stroke 46 wide bent at the knee, ending in a rounded shoe (navy by default).
- Arms: upper arm 86 and forearm 80 units, stroke 32 wide, ending in a hand circle of radius 18. The hand can hold an item.
- The far-side arm and leg are drawn first in the same colour darkened to 86%.
- Torso: a rounded block about 190 units high that leans around the hip and can squash and stretch.
- Head: round, with tilt. Features sit toward the facing side.
- A flat navy ellipse at 12% opacity under the feet, except when lying or seated.

## Face

- Eyes: open, closed, wide, smug, angry, sad, spiral (for dizzy or poisoned). White eyeball with a navy pupil of radius 6 to 7.
- Mouths: smile, grin, open, o, flat, frown, tongue, yell, wavy, yawn. Drawn as navy strokes 6 to 7 px wide or small navy shapes.
- Blinks are automatic: closed for 3 frames every 70 to 110 frames, seeded per character so a crowd never blinks together.
- Extras: moustache, driving goggles, blue sweat drops.

## Look

A look sets skin (four tones `#F2C9A5`, `#C98B5E`, `#EDB48C`, `#8A5A3B`), hair or hat (curly, sparse, cap, bowler, flower hat, boater, driver cap, bun, flat, top hat), top (jersey with bib number, shirt with suspenders, suit, dress, vest), bottoms (shorts, cut-off, trousers, skirt), shoe and one accent colour. Give each main character one strong identifying colour and keep it for the whole video: in the reference, blue jersey 31, red jersey 20, white shirt with brown suspenders, green jersey.

## Poses

run (8-frame cycle), jog, stand, crouch, wave, cheer, point, hold, shrug, flop, sit, wobble (rubbery legs), carried, lie, yawn. A `seated` mode hides the legs for car passengers. Pass a continuous clock `t` so cycles never jump.

## Acting rules

- Squash and stretch is welcome on runs, flops, landings and pops.
- One emotion per shot per character, shown with eyes plus mouth plus pose together.
- Check that a raised arm does not cover the face; use point or a single raised arm instead.
- Introduce each named character once with a lower-third.

## Animals and vehicles

- Dog: about 300 units long, 8-frame gallop, sit and bark.
- Car: spoked wheels that turn with distance, bouncing body, exhaust puffs, and a breakdown state with black smoke and a wheel rolling off.
