## Construction

A character is a small set of separate tubes, each its own SVG element so it can move alone. The cat from the board, sitting, facing the viewer, on a 1080 px wide frame:

- **Head**: ellipse, rx 215, ry 184. Cyan.
- **Ears**: two triangles, each with a base on the head's upper curve and a tip about 190 px above it, leaning outward. Cyan.
- **Body**: ellipse, rx 220, ry 231, centred about 285 px below the head centre so the two overlap. Cyan.
- **Belly**: ellipse, rx 126, ry 168, inside the body. Pink.
- **Paws**: two flat ellipses, rx 65, ry 38, at the bottom edge of the body. Cyan.
- **Tail**: one cubic curve leaving the lower right of the body and curling up. Cyan.

All of these are 9 px strokes inside one glow group. Draw order inside the group: tail, body, belly, paws, ears, head.

## Face

Drawn above the glow group, without glow, so it stays crisp:

- Eyes: yellow ring, rx 46, ry 57, 8 px stroke, with a solid yellow pupil dot of 12 px radius.
- Nose: small solid pink triangle, point down.
- Mouth: a pink ring (surprised) or a pink "w" curve (content), 7 px.
- Whiskers: three per side, cyan, 4 px, 75% opacity, fanning out about 170 px.

## Expressions

With lines only, expression comes from three things: eye shape, ear angle and mouth.

- Surprised: tall eye rings, round open mouth, ears straight up.
- Alert at night: eyes become solid yellow ellipses with the glow filter and a narrow dark vertical slit pupil (9 px wide).
- Asleep: each eye is one downward arc in yellow, 8 px; body becomes a wide flat ellipse (rx 300, ry 165) with the head resting at one end and the tail wrapped in front.
- Curious: one ear rotated up to 40 degrees, head tilted 6 degrees.

## Colour rule for any new character

One outline colour (cyan), one inner colour (pink), yellow only for eyes. A second character swaps the roles: pink outline, cyan inner. Never add a fourth tube colour.

## Poses and limits

Keep characters frontal or in clean profile. Three-quarter views and crossed limbs turn into tangled lines. If a pose needs more than about 14 strokes, simplify it.
