## Construction

Characters are stacks of overlapping ellipses. Parts overlap generously so the joins disappear and the figure reads as one soft lump. The board cat, sitting and facing the viewer on a 1080 px wide frame:

- **Tail**: one cubic curve, 48 px stroke, round caps, darker body shade. Drawn first, behind everything.
- **Body**: ellipse, rx 220, ry 231, fur gradient.
- **Belly**: ellipse, rx 126, ry 168, white gradient, centred slightly below the body centre.
- **Paws**: two ellipses, rx 65, ry 38, at the base, fur gradient.
- **Ears**: two triangles with fur gradient, each with a smaller coral triangle inside at 80% opacity. Round the tips slightly if they look sharp.
- **Head**: ellipse, rx 215, ry 184, drawn last so it overlaps ears and body.
- **Contact shadow**: ellipse under the paws, rx 273, ry 38, black 12%.

Each part is a separate element with its transform origin at the joint (neck, tail root, ear base).

## Proportions

Two heads tall. The head is almost as wide as the body. Limbs are short and thick; hands and feet are simple ovals. Any new character follows the same recipe: big head, pear-shaped body, tiny limbs, one body colour plus white.

## Face

- Eyes: white ellipses, rx 46, ry 57, set wide apart. Plum pupil of 17 px radius, shifted slightly toward where the character looks, with a 7 px white highlight at its upper right.
- Nose: small coral triangle, point down.
- Mouth: a small plum oval when surprised; a short curve when calm.
- Whiskers: three per side, plum, 4 px, 75% opacity.

## Expressions

- Surprised: eyes taller, pupils small, mouth an open oval, whole body stretched 8% taller.
- Happy: pupils larger, mouth curve, cheeks pushed up (move the eyes up 6 px).
- Sleepy or asleep: each eye is one plum arc, 8 px stroke, curving down. Body flattens to a wide ellipse (rx 300, ry 165) on a mint cushion, tail wrapped in front.
- Alert in the dark: eyes turn pale yellow with a narrow plum slit pupil and the soft glow.

## Consistency

Light always comes from the top left; never flip a part horizontally without also flipping its gradient back. Keep the same three gradient stops for a character through the whole video.
