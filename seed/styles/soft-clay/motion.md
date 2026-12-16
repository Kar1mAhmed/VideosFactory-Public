## Overall

Soft and elastic. This is a character look, so the global "no bounce" rule is relaxed for characters and props. The camera and the text stay clean.

## Squash and stretch

- Amount: up to 15% on big actions (a jump, a landing, a surprise), 4 to 6% on small ones. Keep volume: when height scales by 0.85, width scales by about 1.15.
- Scale from the base of the object (transform origin at the feet), never from the centre.
- A landing is: squash for 3 frames, stretch past rest by half as much for 4 frames, settle over 6 frames. One overshoot only. More than one reads as jelly.
- The contact shadow widens on squash and narrows on stretch. During a jump it shrinks to 60% and fades to 6% opacity, staying on the floor.

## Entrances

Characters and props **bounce in**: drop or rise 120 px with a stretch, land with a squash, settle. About 14 frames. Stagger several props by 3 frames.

## Idle

A soft toy still breathes. Body scale-y cycles between 1 and 1.02 on a 2.5 s sine. Add a blink every 2 to 3 s (eyes scale-y to 0.1 for 3 frames) and a slow tail sway of 5 degrees.

## Text

Headlines **pop** per line: scale from 0.7 to 1.06 to 1 over 10 frames with a slight stretch, so the letters look inflated. The coral word pops 3 frames after the rest. After landing, text holds still. Arabic lines pop whole, never per letter.

## Camera

Cuts between shots, 3 to 4 s each. Inside a shot the signature move is a **slow push-in on the face**: scale 1 to 1.12 over the whole shot, ease-in-out, centred on the eyes. Use it on the two or three most expressive moments. No whip-pans; they fight the softness.

## Named transitions

- **Squash cut**: the character squashes flat over 4 frames, cut, and the new scene's character stretches up from flat.
- **Round wipe**: a coral or mint circle grows from a point to cover the frame in 10 frames, then shrinks away over the next scene.
- **Hop over**: the character hops out of frame on one side and lands in the next scene from the same side.

## Pacing

Something should change every 0.7 s, but small changes count here: a blink, an ear twitch, a pupil shift. Hold the final pose for 1.2 s with breathing only.
