## Overall

Steady and exact. The global rules apply in full: no bounce, no overshoot, arrivals on `cubic-bezier(0.16, 1, 0.3, 1)`. What is specific here is that the camera never moves and the grid never moves. All motion happens on top of a fixed page.

## Camera

Locked. No pans, no zooms, no parallax. A new section is a hard cut or a morph inside the same page, with the three grid lines continuing through it without a jump.

## Type

- Headlines reveal per line from behind a mask: each line sits in an `overflow: hidden` box and slides up by its own height over 14 to 18 frames. Lines stagger by 3 frames.
- The hero number counts up with fixed-width digits over 0.8 to 1.2 s, ease-out, and lands on its trigger word. The unit appears in blue when the count stops.
- Mono labels fade and shift 12 px along the grid direction over 8 frames.
- Landed text does not move again until it exits.

## Diagrams

- A technical drawing assembles ring by ring, outside in, 6 to 8 frames per ring with a 3 frame stagger. Each ring scales from 0.92 to 1 with opacity; dotted rings draw by animating `stroke-dashoffset`.
- A callout line grows from the part to its label, then the label reveals.
- Lines draw with `cubic-bezier(0.65, 0, 0.35, 1)`. The blue progress line and its dot move together.
- Chart cells fill in reading order, 2 frames apart, accelerating, then hold 0.5 s.

## Named transitions

- **Shape morph**: the outgoing drawing becomes the incoming one, for example a circle flattening into the grid of cells. Interpolate geometry (radius, corner radius, width, height) over 18 to 24 frames. Never cross-fade two different drawings.
- **Mask reveal on the grid**: a paper-coloured panel wipes between two grid lines to swap content in one column.
- **Counter roll**: the section number rolls from `01` to `02` in a vertical mask.
- **Hard cut**: allowed only on a section change, landing on the first word of the new section.

## Pacing

One section every 4 to 8 s. Inside a section something changes at least every 0.7 s: a line, a ring, a label, a digit. End on a still page for 1.2 s.

## Checks

Timing errors of 2 frames are visible in this look. Verify every reveal against the word timings and inspect a still at the midpoint of each morph.
