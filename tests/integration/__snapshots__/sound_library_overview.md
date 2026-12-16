# Sound library overview

Sound effects and music come from the VideosFactory sound library first. The library holds over ten thousand sounds and every look at it costs database reads, so search it the cheap way: read `sound_library_overview` at most once per session (the brief already lists the categories), then find every cue of the video with ONE `search_sounds` call that passes them all in `searches`, each with 2 to 5 concrete words (what it sounds like, e.g. "paper whoosh" or "low cinematic boom") plus `kind` and, when it matters, `max_seconds` or `loop`. Download the picks with `get_sounds`. If a cue finds nothing good, retry only that cue with different words or a `category`; never repeat a search you already ran, and never page through `list_sounds` to look over the whole library. Fix a sound with `update_sound` only when its description or tags are clearly wrong, not to polish it. Go outside the library (generate with ElevenLabs, or another source the Sound design skill allows) only when nothing in it fits the moment, and then add the new file to the library with `add_sound` so the next video can reuse it. Never use a sound from an external source without recording its source and licence in the library.

## Sound effects: 1

- Categories: transitions (1)
- Made to loop: 0
- Tags: paper (1), whoosh (1)

## Music: 1

- Moods: beds (1)
- Made to loop: 1
- Tags: calm (1), piano (1)

## Sources

ElevenLabs (1), Freesound (1)

Find every cue in one `search_sounds` call with `searches`, download with `get_sounds`. No need to read this overview again in this session.