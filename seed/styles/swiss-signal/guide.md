## The idea

A printed annual report that moves. Off-white paper, black type set very large and very tight, one electric blue, and a thin grid that everything snaps to. The look is calm and exact, so any misalignment or late beat is visible at once. Build slowly and check every still.

## Layers, back to front

1. Paper `#F1F0EA`, full frame.
2. Grid: three vertical hairlines, 2 px, `#D9D8D0`, at x=120, 540 and 960, running the full height. They stay on screen for the whole video.
3. Diagram layer: the one drawing or chart of the shot.
4. Type: section marker, headline, hero number, labels.

## How things are drawn

- Only circles, rectangles and straight lines. No freehand curves, no icons with personality.
- Fills are flat. No gradients, shadows, blur, glow or grain.
- Corners are square. Line ends are butt, except dotted rings (see below).
- Structural rules are 3 px ink. Emphasis lines are 10 px blue with a 20 px radius blue dot at the head. End ticks on a dimension line are 3 px wide and 44 px tall.
- A cross-section is concentric circles: a solid ink ring, a paper gap, then inner rings. A ring of wires is one circle stroked 42 px with `stroke-dasharray="0 71"` and round caps, which gives evenly spaced dots.
- A share chart is a 5 by 4 grid of 150 by 100 px cells with 22 px gaps: filled cells in blue, the remainder in hairline grey.
- Every drawing carries a measured dimension line or a numbered legend in mono.

## Layout of a shot

- Section marker at y=330: a two-digit number at x=136 and a two-word title at x=556, both mono uppercase.
- Headline directly under it, left edge on x=120.
- Hero number or diagram in the middle band.
- Legend or axis labels at the bottom of the safe box.

## Colour rules

Blue appears once per shot: one word, one number or one part. Steel grey is for materials inside drawings only. Text is ink or blue, never grey.

## Never

Centred headlines, rounded cards, drop shadows, emoji, photos, characters, more than one accent, tilted elements, decorative shapes that carry no data.
