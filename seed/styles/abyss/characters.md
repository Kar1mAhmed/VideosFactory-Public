## No characters

Abyss has no people, animals or faces. Do not add any. The style reads as a calm technical film, and a face would break it.

## What stands in for a character

**The message orb is the hero.** The viewer follows one amber light from the phone, into the sea, along the cable and back. Treat it like a character with an arc:

- Build: core circle radius 11 in `#FFE3B8`, radial glow radius 70 in amber `#FFB454` (opacity 0.75 at the centre, 0.22 at 45%, 0 at the edge), and a trail drawn from its previous 6 to 7 frame positions, starting 14 px wide and thinning by 1.5 px per step.
- It is born from an action (a tap ring on the send button, then it rises out of the phone) and it changes state when it touches things: a splash ring at the surface, the cable lighting outward from where it lands.
- When there are many messages they become pulses on a line: the same core with a 56 px glow and a fading gradient tail.
- It moves on eased paths, never linearly, except pulses travelling along a cable, which keep constant speed.

**The camera is the second character.** It tilts up to look at the satellite, dives, descends, pushes into the cable and rises again. Its moves carry the feeling that a character's acting would carry in another style. A slow seeded drift of about 5 to 7 px keeps it alive between moves and settles to zero for the final hold.

**Objects are icons, not actors.** Phone, satellite, amplifiers, cable layers and the globe are outlined shapes with dark fills. They react in small ways only:

- The phone's send button flashes amber and emits a ring when tapped; a sent bubble slides in.
- The satellite bobs slightly, is struck through with a white 5 px line when dismissed, dims and drifts away.
- Amplifiers scale in with a 3-frame stagger, then flash and emit a cyan ring each time a pulse passes.
- Cutaway layers slide out one at a time on their spoken names, each with a leader line and label.

## If a brief asks for a person

Show the result of their action instead: a tap ring, a bubble appearing, a light leaving. If a human figure is truly required, this is the wrong style for the video.
