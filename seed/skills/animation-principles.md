---
name: Animation principles
description: Read before animating anything that should feel alive, a character above all. The classical principles (anticipation, squash and stretch, overlap, arcs, holds, staging, timing, blinks, walks) as rules with frame counts at 30 fps. Motion craft gives the curves and pacing; this says how a move is performed.
order: 12
---

How a move is performed so it looks made by an animator. It is built from the twelve Disney principles (Thomas and Johnston), Richard Williams' *The Animator's Survival Kit*, John Lasseter's 1987 SIGGRAPH paper, Ollie Johnston's notes and current motion-design practice.

**Where this sits.** The project's instructions, then the style contract, win over everything here. Motion craft owns the easing curves, exit length, stagger, camera, pacing, safe areas and reading time: use its numbers, this skill does not replace them. The official Remotion skills own how a move is coded. A value called a *starting value* below is common practice, not a law: tune it by eye.

**Frame counts are lengths, not positions.** Every count here is a duration at 30 fps. Anchor it to a frame computed from the word timings, as Remotion build rules requires; never to an absolute frame number.

**Two kinds of look.** Motion craft allows no bounce or overshoot in explainer looks. So squash, overshoot and settle below apply to character and cartoon looks only. Everything else here applies to both.

## Plan poses, then motion

- Decide the key poses of a shot and how long each is held before writing any interpolation. Write them in `PLAN.md`.
- A pose must read as a silhouette: keep hands and props beside the body, not in front of it.
- No twins. The two arms, the two legs and the two halves of a face never hold the same pose or move on the same frames, except a blink, which closes both eyes together. Offset mirrored limbs by 2–4 frames (starting value).
- Push a pose further than feels comfortable, then pull back a little. Exaggerate the idea, and keep something in the frame calm so the exaggeration has a reference.

## One idea at a time

- One thing carries each beat. Everything else moves less or holds.
- In a still frame the eye goes to what moves; in a busy frame, to what is still. Use that to point.
- Nothing essential in the first 8 frames after a cut: viewers do not read them. (Motion craft sets 6 frames for the start of a camera move; after a cut, use 8.) So a cut that serves a trigger word comes at least 8 frames before it.
- A secondary action supports the main one. If it is more interesting than the main action, cut it.
- Change a facial expression before or after a big move, never during it.
- Do not move anything without a reason. Keeping the pace and a slow background drift are reasons; decoration is not.

## Timing and spacing

Timing is how many frames a move takes. Spacing is where the thing is on each of them. Weight comes from spacing.

- Heavy things start, stop and turn slowly. Light things are quick. Big characters move slower than small ones.
- Even spacing is the commonest fault: it looks floaty.
- A character or prop inside the story that falls or is hit does not slow down before contact. A graphic element arriving on screen (a title, a panel, an icon) is different: it uses Motion craft's arrival curve.
- The length of a move between two poses says what it means (30 fps):

| Frames | Reads as |
| --- | --- |
| 1–3 | hit by a force, a snap |
| 4–5 | a dodge, a flinch |
| 6–8 | crisp and decided |
| 9–11 | relaxed, friendly, looking for something |
| 12 and more | slow, thoughtful, heavy |

- Vary lengths between different actions in a shot: the same duration on every move reads as machine-made. A staggered set of similar elements keeps one duration, as Motion craft says.

## Anticipation

- Anticipation is for characters. A character that acts by its own will prepares first by moving the other way. An object moved by an outside force does not anticipate, and type, panels, logos and data never counter-move.
- The anticipation is slower than the action. The longer it is held, the faster the action may be.
- Starting values: a small move takes a 3–6 frame counter-move of 5–10% of its travel. A big or comic action takes 6–10 frames of anticipation and then an action of only 1–5 frames.
- A surprise take, about 20 frames: down 6, up 4, the extreme pose for 2–3 (felt, not read), then settle over 10 into the pose that is read.
- Motion craft ties a beat's main event to its trigger word. For an anticipated action that event is the arrival, not the start: the anticipation begins earlier.

## Overlap and follow-through

- Parts never start or stop on the same frame. The root leads: hips, then chest, shoulder, arm, hand. Each link follows 2–4 frames after the one before.
- Thought leads action: the eyes move first, the head a few frames later, then the body. When an outside force moves the character, the body goes first and the head drags.
- Loose parts (hair, ears, tail, cloth, held props) drag behind and arrive late. Heavier parts drag further and settle slower.
- Inside one chain of actions, do not bring an action to a full stop before the next begins. A planned hold is a different thing (see Holds).
- Character and cartoon looks: after the stop, loose parts pass the pose and settle in one or two shrinking swings. Use overshoot for swings and springs, a rebound for impacts. Never let opacity or colour overshoot.

## Squash and stretch

Character and cartoon looks only. Never on type, logos, diagrams or data.

- Keep the area constant: if one axis scales by `s`, the other scales by `1 / s`.
- Stretch along the direction of travel, most at the fastest frame. Squash on contact, from the contact point, for 1–3 frames. Back to 100% at the top of an arc and at rest.
- Motion craft asks for small squash and stretch. Starting values: 1.05–1.15. The ceiling is 1.25, for something soft at its fastest frame.
- Rigid things do not deform. A jointed rig squashes by folding (a crouch) and stretches by extending fully.
- If a moving object's positions on two neighbouring frames do not overlap, it strobes. Stretch it along the motion, or replace the in-between with one smear frame (two at most). In an explainer look, give the move more frames instead, or use motion blur the way the Remotion skills describe it.

## Arcs

- Living things move on arcs. Rotate limbs about their joints; never slide a hand or a head in a straight line.
- Thrown, jumping and falling things follow a curve. Keep the path apart from the timing: drive x and y separately or move along a path.
- Fast moves have flatter arcs. Panels, charts, type and machines may move straight.

## Holds

- A pose needs about 8–12 frames to be read. Under 3 frames it is only felt.
- Fast action broken up by clear holds reads better than constant motion. Make holds different lengths.
- Anything irregular (hold lengths, blinks, idle motion, offsets) comes from a seeded random helper, never `Math.random()`.
- A held character stays alive with small things: a blink, an eye dart, a breath, a drift that finishes the last move. Never drift towards the next move early.
- Text that has landed does not move or scale. A highlight drawn on it is fine. Idle motion belongs to characters and must not compete with what is being read.
- The final hold of the video is still, as Motion craft says.
- Motion craft asks for a change on screen every 0.7 s. A hold satisfies it when something else in the frame changes.

## Eyes and blinks

- A blink is about 8 frames: 3 to close, 1 closed, 4 to open. A fast one is 6, a slow thoughtful one 11.
- Blink for a reason: during a fast head turn, on a change of thought, after a long stare. Not on a metronome.
- An eye dart takes 2–3 frames, most of the travel in the first.

## Walks and runs

Frames per step at 30 fps:

| Frames per step | Reads as |
| --- | --- |
| 5 | very fast run |
| 7–8 | run |
| 10 | slow run, cartoon walk |
| 15 | natural, brisk walk |
| 20 | stroll |
| 25 | tired, elderly |

- Each step passes through contact, down, passing and up. The body sinks after contact and rises around the passing pose. A faster walk bobs less.
- The planted foot does not slide: it travels the same distance every frame.
- Arms swing opposite the legs and drag a few frames. Hips and shoulders counter-rotate. Knees and elbows stay slightly bent.
- Two characters in one shot never share a step length.
- A loop does not repeat its first frame at the end.

## Comedy

- A slow or held anticipation, an action of 1–5 frames, then a held reaction. The hold is where the laugh is.
- One frame more or less changes a gag. Adjust comic timing a frame at a time.

## Stepped animation

Only when the style asks for a hand-made look.

- Hold character poses for 2 or 3 frames. Type, graphics and camera moves always stay smooth.
- Step a character only while the camera is still and the character is not travelling across the frame. A stepped pose on a smooth move jitters, so during a camera move or a walk across the frame the character is smooth too.
- A stepped pose appears up to 2 frames late. Tie the trigger word and any sound to the first frame the pose is actually shown.

## Before you call a shot done

- Does each beat have one clear idea, and does its pose read as a silhouette?
- Do the moves in the shot have different lengths, and are there holds?
- Does anything start or stop on the same frame as everything else?
- Do characters anticipate, and do their loose parts arrive late?
- Any twins, sliding feet, or limbs moving in straight lines?
- Does any text move or scale while it is being read?
