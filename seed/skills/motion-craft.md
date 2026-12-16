---
name: Motion craft
description: Read before writing or reviewing any scene. Format, safe areas, easing, pacing, camera, Arabic text and the review checklist; applies wherever the style package is silent.
order: 10
---

The rules every scene follows unless the project's style says otherwise. Background and sources: the research note `docs/research/notes/motion_design_craft.md` in the renderer repo.

Where things are decided (one place each; a project can override any default, see Which source wins in the brief): fonts, palette, drawing, captions and the style's own motion rules come from the project's style; encoding, render flags, deterministic rendering and font loading from **Remotion build rules**; loudness and mix levels from **Sound design**; the video's length from the project's target length setting. This skill does not repeat them.

## Format

- Vertical 1080×1920 at 30 fps. Horizontal 1920×1080 only when asked.

## Safe areas and type

- Text safe box on 1080×1920: **288 px top, 672 px bottom, 120 px each side** (platform UI covers the rest). The world may fill the frame; words that must be read stay inside the box.
- Headlines ≥ 84 px, secondary lines ≥ 46 px, labels ≥ 40 px (34 px labels read too small on a phone).
- One accent-coloured word per headline. Counters use fixed-width digits.
- Text stays on screen for at least 0.3 s per word + 0.5 s.

## Easing and timing

- Arrivals ease out: `cubic-bezier(0.16, 1, 0.3, 1)`.
- Moves between two resting points (camera, layout): `cubic-bezier(0.65, 0, 0.35, 1)`.
- Exits ease in and take about 60% of the entrance time.
- Stagger similar elements by 2–4 frames; batches can accelerate ("dealing cards"), then hold ~0.5 s.
- Constant linear speed only for travelling pulses, drifting backgrounds, and run cycles.
- Explainer looks: no bounce/overshoot. Character/cartoon looks: small squash-and-stretch is fine; keep camera moves clean.

## Pacing (user feedback)

- The first explainers felt slow. Target a visual change at least every 0.7 s, a new shot or camera move every 2–4 s (unless the style sets its own shot length), and a hook in the first 2 s.
- Every beat's main visual event lands within ±3–4 frames of its trigger word (computed from the word timings).
- End with a clean, readable still hold of ~1–1.5 s.

## Camera and transitions

- Prefer one continuous world with a virtual camera for explainers (pans, push-ins, pull-backs); 0.8–1.6 s per move, nothing important in the first 6 frames of a move.
- Cartoons may cut freely: match cuts, whip-pans, paper swishes.
- Depth order must be correct on every frame (sort by depth, don't rely on draw order).

## Arabic (RTL)

- `direction: rtl`, right-aligned in the safe box, reveal per word or line from the right, never per letter.
- Western digits inside an LTR-isolated span (`unicode-bidi: isolate`).
- Line-height ≥ 1.4 and extra mask padding (Arabic ascenders/descenders are taller).
- Use the style's Arabic fonts.

## Review checklist (before you report a render as done)

- Extract ≥ 2 stills per shot plus camera-move midpoints and look at every one.
- Check: text inside the safe box, no overlaps, no clipped Arabic, correct depth order, no empty/dead frames, numbers match the voice.
- Then the technical checks in Remotion build rules (ffprobe) and the loudness check in Sound design.
