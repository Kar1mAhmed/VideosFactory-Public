# Pieces built before the component library

This is an old list, kept until its pieces are lifted. Reusable code now lives in the **component library** in the dashboard (`search_components`, `get_component`; method in the Components skill), where any session can fetch it. Nothing new is added here.

The pieces below still sit inside the folders of the early videos, with those videos' timings typed in. When one of them is needed for a new video, lift it into a component and remove its row.

All paths are under `remotion/src/`.

## Characters

| Piece | File | What it can do |
|---|---|---|
| Cat (paper cut-out) | `catar/characters/Cat.tsx` | Ears rotate and swivel independently, per-eye blink lids, round→slit pupils with dilation, brows, 8 mouths (incl. yuck, meow, chew, smug), whiskers, 4 two-segment legs, 5-segment tail. Poses: stand, walk, 4-pose scamper, jump, sit with paw swipe, curled sleep (one eye can open). Squash; glowing-eyes layer for night. |
| Family humans (paper) | `catar/characters/Human.tsx` | Mom, Dad, kid, sleeper. Shoulder+elbow arms with hand slots for props, shuffle walk, tiptoe, 9 mouths, brows, blink, look, shake. `handWorld()` places lights above a night grade. Front-facing only (no side walk yet). |
| Humans (flat vector) | `marathon/characters/Human.tsx` | Jointed rig with 15 poses: 8-frame run, jog, crouch, wobble, carried, sleep, yawn, flop, cheer, point, hold; seated mode; seeded blinks; 7 eyes, 10 mouths; sweat; hats/outfits; hand/chest/head item slots; ~12 cast looks plus generated extras. |
| Dog (flat vector) | `marathon/characters/Dog.tsx` | Gallop cycle, bark. |
| Dog (paper cut-out) | `dogar/characters/Dog.tsx` | Built like the paper cat. Floppy ears on pivots (`perkL`/`perkR` 0 hanging → 1 straight up), per-eye blink, pupils with look and dilation, brow spots, sniffing nose (`sniff`), 8 mouths incl. `pant` with a tongue length and `bark`, wagging 5-segment tail. Poses: stand, walk, 4-pose scamper, sit with paws up, curled sleep. `DogHead` alone for close-ups. |
| Fruit bat (paper cut-out) | `batar/characters/Bat.tsx` | Egyptian fruit bat. Kinds `you` (warm brown) and `uncle` (dark brown, cream brows, glasses, moustache, red tarboosh). Wings: shoulder → wrist → three long fingers with a membrane, `spread` 0 folded → 1 open, `flap` angle, `xray` shows the bones; `wrap` cloaks the body for sleeping; talons with `grip`; big ears, 8 mouths incl. `talk`, `click`, `shh`. Hang with `rot={180}` 78 units under the ceiling. |
| 1904 car | `marathon/characters/Car.tsx` | Spoked wheels, bounce, exhaust puffs, breakdown with black smoke and a wheel rolling off. |

## Sets and props

| Piece | File | Notes |
|---|---|---|
| Paper rooms | `catar/sets.tsx` | Bedroom, hallway, kitchen, living room, night grade. |
| Paper props (16) | `catar/props.tsx` | Alarm clock, kunafa tray, chip bag, laptop, laundry basket, phone light, … |
| Paper props and street (dog video) | `dogar/props.tsx` | Falafel, cheese, whistle, wall air conditioner with breeze, football pitch on a screen with a dog-vision colour mode, summer night street (buildings, lamps), sweat drop, wavy smell trail, dotted "silent" sound rings, fact card on a striped sheet, paper tag. |
| Bat video sets | `batar/sets.tsx` | Pharaonic tomb interior with a glyph band and light shaft, desert at sunset or dawn with a tomb mouth and pyramids, the Nile at night (city, felucca, palms), mango orchard with a mud-brick wall and mango trees, papyrus rule sheet with a big numeral, mammal silhouette cards (camel, elephant, mouse, lion, bat). |
| Race props (~30) | `marathon/characters/props.tsx` | Crowd (cheer/boo/watch), thermometer, mile sign, camera, apple tree, dice, stamp, rosette, … |
| Isometric world | `iso30/`, `isoar50/` | Isometric projection, extruded blocks with depth sort, coasts, ocean cutaway, ship, satellite, phone, exploded cable, amplifiers, network. |
| Deep ocean world | `abyss50/` | Parallax dunes, particles, light beams, glowing cable and pulses, depth gauge, cable cutaway, wireframe globe with routes. |

## Camera, transitions, effects

| Piece | File |
|---|---|
| Camera keys (log-space zoom), shake, whip streaks, paper wipe, confetti, sound rings | `catar/stage.tsx` |
| Whip-pans with blur, punch-ins, paper swish, broadcast stage | `marathon/Stage.tsx` |
| Camera with stations between world points | `iso30/`, `isoar50/` |
| Scissor-cut shapes, torn strips, drop shadows, grain, night dim filter | `catar/paper.tsx` |

## Type and graphics

| Piece | File |
|---|---|
| Masked per-word headline reveal (LTR) | `iso30/Type.tsx`, `marathon/Type.tsx` |
| Arabic RTL headline on torn paper, per-word reveal | `catar/Type.tsx` |
| Arabic RTL type (isometric) | `isoar50/` |
| Live TV scorebug with word-timed counter, lower-thirds | `marathon/Type.tsx` |
| Eased counters with fixed-width digits, leader-line labels, `fitText` | `iso30/`, `isoar50/` |

## Audio

| Piece | File |
|---|---|
| Cue-sheet player (`cues.json` → `<Audio>` in `<Sequence>`s, gains, fades) | `catar/Sound.tsx`, `marathon/Sound.tsx`, `isoar50/` |
| Music duck envelope built from word timings (150 ms attack / 400 ms release) | `isoar50/`, `catar/Sound.tsx` |
| Shot table computed from word timings | `catar/base.ts` (`SH`), `marathon/` shot files |

## Sound kits (files)

- Cable/explainer: `projects/01-undersea-cable/sfx/` (whooshes, sonar, shimmer, boom, pops, ticks, ambience beds).
- Cat/home comedy: `projects/02-cat-egyptian/sfx/` (alarm, poof, meow, growl, paws, womp, power cut, bonk, chips, ear swivel, purr, paper swish, clock).
- Dog: `projects/04-dog-egyptian/sfx/` (bark, sniffing, panting; also in the dashboard library as `dog-bark-single-happy-woof`, `dog-sniffing`, `dog-panting-in-the-heat`).
- Sports/1904 comedy: `projects/03-1904-marathon/sfx/` (pistol, old car, flash, crowd, stamp, apple, snore, dog, wobble, fanfare, paper swish, heat wind).

## Real images

- `scripts/prep-image.mjs` — prepares a video's real images from `projects/<nn>-<name>/images/images.json`: crop, colour master, grey master, halftone ink plates (white where ink prints, no colour baked in), and a cut path. Writes to `remotion/public/images/<video>/` and `remotion/src/<video>/images.json`. Needs only ffmpeg.
- `remotion/src/antilia/RealImage.tsx` — `RealImage`: a photograph printed the Riso Scrapbook way (two ink plates out of register on white paper, the sheet's wobble and pink shadow, boil). `mode="print"` is a taped print, `mode="cut"` a scissor cut-out along the manifest's path. `ink` (0 to 1) sets the strength: 1 is plates only, about 0.6 keeps the photograph visible under lighter inks for an opening shot. Draw it inside a `Sheet` with the same `id`. First used in `antilia/shotsReal.tsx` (composition `ANTILIA-REAL`).
