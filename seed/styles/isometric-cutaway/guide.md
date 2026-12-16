## The idea

The subject is shown as a physical model on a dark table: a block of land and sea cut open so you can see inside. Pieces fly in and stack, a cable is drawn through the layers, and the camera moves from one part of the model to the next. Warm sand, teal water and coral on navy.

## Projection

One formula for everything: `iso(x, y, z) = [(x - y) * cos(30°), (x + y) / 2 - z]`. World units are SVG units. The base block is 420 by 420 units, split into four 210-unit cells.

## How a block is drawn

- A box is three flat polygons: top face, left face (+y side), right face (+x side).
- Each material has three tones, always in this order: top lightest, left mid, right darkest. Water `#3FB8B5 / #1F7F8E / #17566A`, sand `#F2D3A9 / #D9A877 / #B9875A`, coral `#FF8E80 / #FF6B5A / #D24E3D`, cream `#FFF3DD / #E2D4BA / #C1B49C`, steel `#5F5B9C / #3A366B / #221F45`, glass `#C4F3E3 / #8AE6C8 / #3FB8B5`.
- No outlines. Each polygon gets a 0.6 px stroke in its own fill colour to close seams between neighbours. The one exception is the phone screen face, which has a 2.5 px cream stroke.
- No gradients, no shadows, no glow, no texture.
- Draw in painter order: low to high, back to front (sort by x + y). Depth order must be right on every frame, including while pieces are in flight.
- When all pieces of a level have landed, replace them with one merged block so no seams remain.

## Details on top of blocks

- Water: cream dashes 2.2 px wide, 22 to 38 units long, lying on the top face and drifting along x.
- Cable: a coral line with round joins that draws along its path; its width is held at 11 world units or about 5 px on screen, whichever is larger.
- Pulses: mint dots with a short tail. Amplifiers: cream dots with a navy rim that flash mint with an expanding ring.
- Exploded view: concentric tube layers slide out of the cable one at a time, each with a leader line and label.
- Gauge and leader lines: mint, 3 px, round caps.

## Typical shots

Close on a small coast block with a phone (hook); lift to the sky and back; the full cut block with sea floor, water and surface assembled; extreme push into the cable for the layer view; pull back to two coasts joined by a sea-floor bridge with a counter; very wide network of land blocks; return to the first block.

## Never

- No perspective, no rotation of the world, no second projection angle.
- No outlines around blocks, no drop shadows, no gradients.
- No bounce or overshoot when pieces land.
- No characters.
