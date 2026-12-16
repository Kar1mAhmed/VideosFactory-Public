## The idea

A street at night where every object is a neon sign. Nothing is filled in. Characters, props and frames are bent glass tubes that glow against deep navy. The appeal is contrast: very dark ground, a few very bright lines.

## Layers, back to front

1. Ground `#0B0E2A`. For a darker room use a deeper navy step (the board uses `#06081A`); for walls and window panes a lighter one (`#0E1238`).
2. Set lines: horizontal floor lines every 60 px below the floor edge, 3 px, navy `#1F2660` at 35% opacity. No glow.
3. Floor edge: one pink strip 900 px wide and 8 px tall with glow, where the wall meets the floor.
4. Characters and props: glowing tubes.
5. Face details and whiskers: thin tubes without glow, drawn above the glowing group so they stay sharp.
6. Text.

## How a shape is built

- Stroke only: `fill="none"`, `stroke-width="9"`, `stroke-linecap="round"`, `stroke-linejoin="round"`.
- Use ellipses, triangles and single cubic curves. A prop is 2 to 5 strokes: a clock is a yellow ring 8 px with two 7 px hands.
- Thin details (whiskers) are 4 px at 75% opacity. Eye rings and frames are 8 px, info box borders 6 px with a 20 px corner radius.
- Tubes may overlap and show through each other. Do not mask them.

## How the glow is made

One SVG filter on the group, never per tube:

```
<filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
  <feGaussianBlur stdDeviation="10" result="b"/>
  <feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
</filter>
```

Blur is the expensive part of a render. Keep at most three filtered groups on screen, keep each group's bounding box small, and do not animate `stdDeviation` every frame. For flicker, animate the group's opacity instead. A cheaper stand-in is a duplicate stroke at 22 px width and 25% opacity under the sharp one.

## Light sources

Only things that really emit light are yellow: eyes, moon, lamp. A light cone is a polygon in pale yellow at 5% opacity.

## Never

Filled character bodies, gradients, drop shadows, black outlines, more than three tube colours in one object, glow on small text, a bright or mid-tone background, textures or grain.
