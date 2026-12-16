## The idea

The whole video is one engineering drawing, larger than the screen, and the camera follows something as it travels across it. Thin white lines on blueprint blue, a grid behind, one yellow signal moving along the route. Nothing is filled, nothing glows.

## The world

Build a single SVG world several times the frame size. The source brief used 3000 by 3400 px for a 10 s piece with one down, one across and one up move. Lay out the route first (a polyline with right-angle turns reads best), then place objects at its ends and along the way. Keep world coordinates in constants; the camera and the signal both use them.

## Layers, back to front

1. Ground `#12355B`, covering the whole world.
2. Grid: lines every 60 px in both directions, 2 px, `#1E4A78`. The grid belongs to the world and moves with it.
3. Scenery lines: land line, sea surface, sea floor, ridges, small details.
4. Route line (the cable, road or pipe), 6 px, so it reads as the main line.
5. Signal: yellow dashes on the route and the yellow icon.
6. World labels with their tick lines.
7. Captions, fixed to the frame.

## Line rules

- One colour, `#EAF2F8`. Standard stroke 4 px; the route 6 px; nothing thinner than 3 px.
- `fill="none"` on every shape. Round caps and joins.
- Objects are schematics with as few lines as possible: a phone is a rounded rectangle, a screen rectangle and a short home bar. A ship is a hull trapezoid, a cabin and a mast. A fish is one closed curve, a triangle tail and a dot.
- Solid ground is shown by a line with short diagonal hatch marks beneath it. Water is a wavy line built from repeated quadratic curves, 60 px per wave.
- Depth or distance is marked with short ticks and Space Mono labels beside the route.

## Signal

Yellow dashes on the route: 10 px stroke, round caps, dash 28 and gap 60. A small yellow outline icon (an envelope here) rides with them. On arrival the destination object's outline turns yellow once.

## Captions

Captions sit on a rectangle in the ground colour with no border and no grid, with 24 px of padding, so world lines stop cleanly behind the words. This plate is my addition to the brief; it prevents the route line from running through the text.

## Never

Fills, gradients, shadows, glow, blur, a second accent colour, yellow on anything that does not move, perspective or 3D, text in grid blue, empty stretches of grid with no detail during a move.
