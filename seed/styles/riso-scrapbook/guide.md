## The idea

A zine printed on a risograph and then animated one sheet at a time. Two fluorescent inks, pink and blue, on cream paper. The print is imperfect on purpose: edges wobble, the pink plate is out of register, and grain covers the page.

## Layers, back to front

1. Paper `#F3ECDD`.
2. Far ground: a hill or sky shape filled with a blue halftone pattern (26 px cell, 6 px radius dots, rotated 20 degrees) at 35% opacity.
3. Near ground: a flat light-pink plane (a tint of the pink ink, `#FFB7D9`) at 85% opacity, with a slightly wavy top edge.
4. Scene objects and characters, grouped, each group inside the print filter.
5. Text: label line and headline. Outside the print filter.
6. Grain: one full-frame rectangle at 55% opacity, on top.

## The print filter

Apply one filter to a group, not to single shapes:

```
<filter id="print" x="-10%" y="-10%" width="125%" height="125%">
  <feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="4" result="t"/>
  <feDisplacementMap in="SourceGraphic" in2="t" scale="9" result="d"/>
  <feFlood flood-color="#FF48B0" flood-opacity=".7"/>
  <feComposite in2="SourceAlpha" operator="in"/>
  <feOffset dx="11" dy="8" result="m"/>
  <feMerge><feMergeNode in="m"/><feMergeNode in="d"/></feMerge>
</filter>
```

This gives wobbly edges and the pink shadow plate. The pink plate is always down and to the right.

## Grain

`feTurbulence` with `baseFrequency=".85"`, two octaves, `stitchTiles="stitch"`, then an `feColorMatrix` that turns the noise into navy speckles with a hard alpha threshold.

## Render cost

Turbulence and displacement at 1080 by 1920 are slow in Remotion. Keep at most three filtered groups per shot with tight bounds. Do not compute new noise every frame: prepare three or four seeds and step between them. For grain, render three or four tiles to PNG once and cycle those images. Measure seconds per frame early.

## Shapes and colour

- Shapes are flat with no outline. Signs and small props get an 8 px navy outline.
- Skin is a peach tint that would come from light pink ink (the board uses `#FFC7A8`, `#FFB59A`, `#E89A7A`). White is allowed for eyes, bibs and signs. Small spot colours such as a green apple are allowed once.
- Yellow is one object per video.

## Never

Gradients, soft blurred shadows, black, crisp vector-perfect edges on objects, wobble on text, more than two dominant inks in a shot, a pink plate offset in any other direction.
