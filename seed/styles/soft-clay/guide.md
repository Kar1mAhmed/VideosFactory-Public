## The idea

A set of soft toys photographed on a pastel table. Shapes are round and inflated, light comes from the top left, and everything looks like it would squash if you pressed it. The volume is faked in SVG with gradients; there is no 3D.

## Layers, back to front

1. Background: vertical gradient from peach `#FFD9C9` at the top to a pinker tone (`#FFC1D6`) at the bottom.
2. Floor: one wide ellipse (rx 700, ry 260) in a darker pink (`#F7A9C4`) at 60% opacity, centred low in the frame. It suggests a round table.
3. Bokeh: two or three white circles, 40 to 70 px radius, 45 to 50% opacity, in empty corners.
4. Props (mint).
5. Contact shadow, then the character.
6. Face details.
7. Text.

## How volume is made

- No outlines anywhere.
- Each body part is filled with a radial gradient centred at 35% across and 30% down, radius 75%: a light tint at 0, the base colour at 55%, a darker shade at 100%. For periwinkle the board uses `#C9D0FF`, `#9AA7FF`, `#7381E6`.
- White parts (belly) go from white to a faint tint of the body colour (`#E4E8FF`).
- Thick strokes such as a tail use the darker shade as a flat colour, 48 px wide with round caps.
- Under each object sits a flat ellipse, black at 12% opacity, as wide as the object and about 38 px tall. It does not blur and does not move up when the object jumps; it shrinks instead.
- Tints and shades of a palette hue are allowed for shading only. Do not introduce new hues.

## Night scenes

Swap the background to flat plum `#3A2E6B`, tint the character toward the background (the board uses `#4E3F8A`) and switch text to white. Eyes that glow are the one place a blur filter is allowed: a pale yellow ellipse with a Gaussian blur of 10 merged under a sharp copy. Keep it to the two eyes; blur is costly to render.

## Info boxes

White rounded rectangle, corner radius 40 px or more, no border, plum text.

## Never

Black outlines, hard-edged shadows, sharp corners, textures, pure black or saturated primary colours, more than one mint prop per shot, drop shadows on text, thin spindly limbs.
