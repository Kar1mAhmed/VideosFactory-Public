## The idea

The video looks as if someone cut every shape from coloured craft paper, glued the pieces in layers and shot it frame by frame. It is warm, handmade and funny.

## How a piece is cut

- Never use a perfect `<circle>` or `<rect>` for a visible paper shape. Use the generators in `paper.tsx`: `blob` (ellipse with 3% radius jitter over 22 points), `poly` and `rect` (straight edges subdivided with about 1.6 px sideways jitter), `rrect` (rounded, 1.4 px jitter), `torn` (strip with ragged top and bottom edges).
- Jitter is seeded. Give each shape its own seed so two shapes never share the same wobble, and so the edge does not change from frame to frame.
- Fills are flat. No gradients on paper.
- No outlines around shapes. Ink `#3A2A1E` lines are used only for small drawn details: mouths, whiskers, brows, at 2 to 3.4 px with round caps.

## Shadows

Every piece sits on the piece below it and casts a soft offset shadow down and to the right. Three sizes exist; pick by how far the piece is lifted:

| Filter | Offset (x, y) | Blur | Opacity | Use |
|---|---|---|---|---|
| `shs` (default) | 3, 5 | 2.2 | 20% black | small parts, facial pieces, props |
| `sh` | 6, 10 | 4 | 22% black | bodies, furniture, headline strips |
| `shb` | 10, 16 | 7 | 24% black | large foreground sheets |

Parts that are flat on their parent (stripes, far-side tail segments) get no shadow.

## Layer order in a shot

1. Background sheet (cream by default, or a set colour).
2. Set: walls, window, furniture backs.
3. Characters and props.
4. Set front pieces (bed front, sofa front, basket front) so characters sit inside things.
5. Night grade, if any, then anything that must glow above it (cat eyes, phone beams).
6. Paper grain: one static multiply layer at 11% over the whole frame.
7. Headline strips.
8. Wipe sheets.

## Night

Do not repaint the set. Multiply night navy `#1E2A44` at 90% over the scene, screen `#2B3B5E` at 12%, and add a moonlight shaft in `#F4F1D0` at 16%. Draw glowing eyes and torch beams above the grade.

## Typical shots

Wide room with a slow push-in; character close-up for a reaction; tracking pan along a hallway; fact card on a coloured sheet with one icon; extreme close-up of an eye or ear; four-room dollhouse cutaway of the flat; quick sleep-montage cuts; final family tableau.

## Never

- No pure black, no neon, no glossy highlights.
- No gradients, blur or glow on paper pieces (glow is only for lights and night eyes).
- No vector-perfect edges and no outlines around shapes.
- No text floating directly on the scene: words sit on torn strips or cards.
- No per-letter animation of Arabic.
