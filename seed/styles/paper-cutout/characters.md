## Construction

Characters are paper puppets. Each body part is its own cut shape with its own small shadow, and it rotates around a pivot as if pinned with a paper fastener. Parts never bend or morph; a limb bends because it is two straight segments joined at a pivot.

Use the existing rigs first: `characters/Cat.tsx` and `characters/Human.tsx`.

## The cat

- Faces right; mirror with `flip`. Origin is the ground point under the body.
- Head: a wide blob about 164 by 132 units in orange `#E8873A` with jagged cheek fluff, darker `#C9692A` tabby stripes (an M on the forehead, one bar on each cheek), a cream muzzle and a small pink triangle nose.
- Eyes: large ovals 38 by 44 units, set 62 units apart. Each has its own blink lid. Pupils go from round to a vertical slit (`slit`) and can dilate (`dil`). A glow-only layer redraws just the eyes for night scenes.
- Ears: two triangles on pivots at the top of the head. Each has its own rotation and its own swivel; past about 60% swivel the back of the ear shows.
- Mouths: neutral, O, smile, yuck (with tongue), smug, sad, meow, chew. Brows: shock, sad, smug, cross.
- Body: torso, four legs of two segments each, a tail chain of five segments that sways with a phase value.
- Poses: stand, walk (continuous cycle), run (four held poses), jump, sit (front paws can rise, one paw can swipe), sleep (curled, one eye can open).

## The humans

- Front-facing only. They turn by mirroring and "walk" by shuffling; there is no side view.
- Four kinds: Mom (headscarf, teal dress, cream apron), Dad (green shirt, moustache, glasses), kid (blue pyjamas with stars, messy hair), and the sleeper.
- Adults are about 570 units tall with a head radius of 60; the kid is about 400 units with a head radius of 58, so children read as big-headed.
- Arms have a shoulder and an elbow. Hands are slots that stay level, so a tray, phone or chip bag can be placed in them. Use the presets: down, hips, up, shock, front, hold, reach, tiptoe.
- Mouths: neutral, smile, grin, O, flat, talk, worried, teeth, sleep. Brows, blink and look.

## Acting rules

- Small squash and stretch is allowed on landings and impacts. Keep it small: paper does not turn to rubber.
- Hold secondary motion on twos (tail, ringing clock, flapping birds) and add a tiny stepped jitter every 4 frames to trembling parts. Body travel and camera stay smooth.
- One clear reaction per beat: ears shoot up, eyes widen, hands go to hips, head shakes.
- A new character must follow the same build: cut shapes, pivots, swappable mouths, per-part shadows, ink only for thin face lines.
