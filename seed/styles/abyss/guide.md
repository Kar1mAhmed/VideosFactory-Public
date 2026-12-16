## The idea

The deep ocean is a stage. The frame is almost black, lit from above, and one small warm light (the message) travels through a world drawn in thin glowing cyan lines. It should feel like a premium technology film: quiet, deep, precise.

## Layer order (back to front)

1. Composition background `#01080B`.
2. Backdrop: vertical gradient `#07303A` to `#041B22` (55%) to `#01080B`, two soft radial teal blooms, three faint light-ray polygons (opacity 0.02 to 0.04) that sway slowly. A black overlay darkens all of this as the camera goes deeper.
3. The world column, moved by the camera: sky with stars, surface line, shallow-water gradient, four sea-floor dune layers with parallax factors 0.88, 1, 1.18 and 1.36, the cable on the second dune, then satellite, phone and the message orb.
4. Screen-space diagrams tied to the camera zoom: globe, cable cutaway, single fibre.
5. Marine snow: 90 seeded dots in three depths, in front of the world.
6. Gauge, labels, stats, then headlines on top.

## How things are drawn

- Objects are dark fills (`#031318`, `#08303A`) with a cyan stroke of 2 to 3 px. Corners are rounded (phone radius 46).
- Every glowing line is two paths: a wide copy (12 to 18 px, opacity 0.3 to 0.4, Gaussian blur 8) under a crisp core of 2.5 to 4 px. Never glow without the crisp core.
- The message is an amber orb: core radius 11 in `#FFE3B8`, a 70 px radial amber glow, and a trail of the last 6 to 7 positions that thins and fades.
- Light pulses on the cable are the same orb with a 280 px gradient tail. They fade between amplifiers and flash back to full as they pass one.
- Lines appear by drawing along their path, lit outward from the point where the orb touches.
- Leader lines are 2 px cyan with a 6 px dot and a 14 px ring at the object.
- Amber is reserved for the message and what it lights. Everything else stays teal, cyan or white.

## Typical shots

Phone above the surface with the hook headline; dive through the surface line; sea floor with cable and depth gauge; push into a labelled cutaway; a single fibre with racing pulses and a speed stat; wireframe globe with routes and a large number; return to the opening frame for the final hold.

## Never

- No hard cuts, no bounce, no overshoot.
- No flat bright backgrounds, no solid colour panels behind text.
- No drop shadows and no paper or grain texture.
- No characters or faces.
- No second warm colour, and no amber on anything that is not the message.
- No numbers on screen that the voice does not say.
