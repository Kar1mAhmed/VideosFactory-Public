## Overall

One continuous world and one virtual camera. There are no cuts. The global rules apply; the points below are specific to this look.

## Camera

- Implement the camera as a translate on the world group: `translate(540 - camX, 960 - camY)`. No scale changes and no rotation.
- Move along one axis at a time, following the route: down, across, up. Each move takes 1.3 to 3.1 s depending on distance, with `cubic-bezier(0.65, 0, 0.35, 1)`.
- Hold 0.3 s between moves and about 2 s at the start. End with a hold of at least 0.4 s; 1.2 s is better for a full video.
- Keep the route under the frame centre so the cable stays in the same screen position while the world slides past.
- Top speed should stay under about 1500 px per second, or the grid starts to strobe at 30 fps.

## Stroke draw-on

Line art is not all visible from the start. Each object draws on with `stroke-dashoffset` shortly before the camera reaches it:

- Trigger each object's draw 10 to 15 frames before it enters the frame, 12 to 18 frames long, ease-out.
- The route itself draws continuously, staying 200 to 300 px ahead of the frame edge.
- The first object, the ground line under it and the grid are already drawn on frame 0.
- Labels fade in over 6 frames once their tick has drawn.

## Signal

- Dashes travel along the route at constant linear speed along the path while the camera eases, positioned a little ahead of the camera centre (about 150 to 250 px along the route). Animate `stroke-dashoffset` on a yellow copy of the route, masked to the lit section.
- The icon follows the route with the same lead and turns corners without rotating.
- **Arrival flash**: the destination outline switches to yellow for 8 frames and returns to white over 10.

## Captions

Fixed to the frame in the lower-middle of the safe box. One caption at a time. On its cue the new line replaces the old one: old line out in 4 frames (opacity and 10 px down), new line in over 8 frames from behind a mask. Time caption changes to the start of camera moves or just after, not to their midpoints.

## Set dressing motion

Fish drift at 20 to 40 px per second, linear. The ship bobs 6 px on a 2 s sine.

## Checks

Take stills at the midpoint of every camera move: the route must be in frame, no object half-drawn in the centre, no label under the caption plate.
