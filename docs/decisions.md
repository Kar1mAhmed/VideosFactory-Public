# Decisions log

## Renderer: Remotion

Three tools built the same briefs (three 10 s directions, then one hard 30 s isometric scene with a continuous camera, 12-piece assembly, path drawing, counters, an exploded view, masked type):

| | Remotion 4.0.549 | HyperFrames 0.10.25 | Motion Canvas 3.17.2 |
|---|---|---|---|
| 30 s result | all 8 challenge items met | all met | all met |
| Time to first full render / total | 28 / 33 min | 31 / 35 min | 23 / 39 min |
| Render of 30 s | 29–42 s | 73–76 s | 36–46 s (+6.5 s re-encode) |
| Own code written | ~1,150 lines | ~1,050 lines | ~1,060 lines |
| Ecosystem | 14 official agent skills, first-party packages, Remotion Bits / Remocn | skills + registry + GSAP plugins | none usable; no release since Dec 2024, no headless CLI |
| Pain points | colour-space flag needed | Windows uses the slower screenshot capture; telemetry must be forced off | wrong colour tags, custom render automation, Vite/Rollup pins |

The outputs looked equally good; the user could not pick on looks alone and chose **Remotion** for its ecosystem, speed and maturity. None of the three ships isometric/camera/depth-sort helpers; every builder wrote its own — those are the first candidates for a shared library.

## Voices (ElevenLabs, `eleven_v4`)

History only. The voice of a project is set on its Voice tab in the dashboard; do not take a voice id from here.


- English: `VcxG3gS9LOeusVhjV6fs` (Christian - Warm American Commercial).
- Egyptian Arabic: `OviI1qA8L4yZFsgWYXfC` (Mohsen - Egyptian Arabic Narrator). Write Egyptian dialect for it.
- Picks so far: cable video English take 1 "calm", Arabic take 2 "curious"; the cat and marathon videos use more emotional tagging after feedback.

## Music

- Pixabay picks for the cable videos were judged a "bad music pick, okay for now". Later videos use ElevenLabs Music generated to the exact length and mood (oud/pizzicato for the cat, ragtime piano for 1904).
- Music level: set by the Sound design skill in the dashboard (history: the first videos were judged too loud at −18 dB).

## User feedback on the first finished videos

- "A little slow" → faster pacing rules, now in the Motion craft skill.
- "The VO needs a little more emotion" → stronger audio tags.
- "Make it complicated": character videos with humans, several characters and real situations.

## Art directions chosen

- Undersea cable: English → Abyss, Arabic → Isometric Cutaway.
- Cat (Egyptian): Paper Cutout.
- 1904 marathon (English): Sports Desk (flat-vector premium explainer). Riso Scrapbook was picked first, then switched.

## Measured build cost of the character videos

| Video | Agent tool calls | Agent time | Renders | Est. LLM cost (Opus 5.5 / Sonnet 5.5) | ElevenLabs |
|---|---|---|---|---|---|
| Cat (Egyptian, Paper Cutout) | 74 | ~33 min | 3 × ~3 min | ~$8–11 / ~$4–5.5 | $0.86 |
| 1904 marathon (English, Sports Desk) | 83 | ~28 min | 2 × ~80 s | ~$8–12 / ~$4–6 | ~$0.87 |

LLM cost is estimated from tool calls and final context size (~300K tokens); exact token bills were not available. Both builds wrote every character from scratch; the rigs are now in `docs/component-library.md`, so follow-up videos in the same style should cost a fraction of this.

## Pipeline direction (agreed)

- Daily cron → topic research → script → script review → VO with timestamps → scene plan → SFX cues → scenes → render → human review (human in the loop at first).
- A scene/character library: the agent searches it and reuses a scene if one fits, otherwise builds a new one and adds it to the library. This is the main cost lever (the agent writing scene code is ~85–90% of the cost).
- Production rendering on a Linux server (e.g. AWS EC2).
