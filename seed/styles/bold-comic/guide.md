## The idea

A page from a loud comic magazine, with an Egyptian sense of humour and everyday Egyptian details (kunafa, a crisp bag, a flat with the power out). Thick black ink, flat colour, dots, bubbles. Every shot is one panel.

## Layers, back to front

1. Ground: flat yellow `#FFD23F`, or flat navy `#1D3557` for night panels.
2. Halftone: a dot pattern over the whole ground at 55% opacity. Pattern cell 28 by 28 px, one dot of 5 px radius, in a deeper yellow-orange (`#F4A100`). On navy panels use a lighter navy dot or leave the dots out.
3. Starburst: a white spiky polygon, 8 px black outline, 90% opacity, behind the main character to pull the eye. One per panel at most.
4. Props, then the character.
5. Speech bubble or caption box.
6. Impact words.
7. Panel border: a 16 px black frame inset 20 px from every edge, drawn last so nothing crosses it.

## Ink rules

- Every shape has a 10 px black outline with round joins. Eye outlines and props are 8 px. Fine details (whiskers) are 4 px.
- Fills are flat. No gradients, no soft shadows, no blur. The one exception from the board is glowing eyes in a night panel, a yellow ellipse with a soft blur; you can replace it with flat yellow and short black radiating lines to avoid the filter.
- Thick curved limbs and tails: draw the path twice, first black at 48 px, then the fill colour at 29 px on top. This gives an even outline on a stroke.
- The halftone pattern uses `patternUnits="userSpaceOnUse"` and stays fixed to the frame. Do not scale or rotate it during a shot; dots shimmer when they move slowly.

## Bubbles and boxes

- Speech bubble: white rounded rectangle, 30 px corner radius, 10 px outline, with a triangular tail pointing at the speaker's mouth. Build it as one path so the tail has no inner line.
- Caption box (narration and stats): white rectangle with square corners and an 8 px outline.
- Keep 50 px of padding inside both.

## Colour

Yellow, white and black do most of the work. Red is for one word and small hot details. Navy is for night and for solid props. Tints of navy are allowed for a character in the dark (the board uses `#2A4A75`).

## Never

Thin or grey outlines, gradients, soft drop shadows, pastel colours, text smaller than 90 px placed on the dots without a bubble or box (large hero headlines may sit directly on the ground), more than one bubble speaking at once, anything crossing the panel border.
