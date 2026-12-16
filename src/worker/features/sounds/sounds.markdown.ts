// What Claude is told about the sound library, in get_started, every brief and the sound tools.
// Written by code so it reaches a session even when the editable instructions change.
import type { Env } from "../../platform/env";
import { soundVocabulary } from "./sounds.service";

export const SOUND_RULE =
  'Sound effects and music come from the VideosFactory sound library first. The library holds over ten thousand sounds and every look at it costs database reads, so search it the cheap way: read `sound_library_overview` at most once per session (the brief already lists the categories), then find every cue of the video with ONE `search_sounds` call that passes them all in `searches`, each with 2 to 5 concrete words (what it sounds like, e.g. "paper whoosh" or "low cinematic boom") plus `kind` and, when it matters, `max_seconds` or `loop`. Download the picks with `get_sounds`. If a cue finds nothing good, retry only that cue with different words or a `category`; never repeat a search you already ran, and never page through `list_sounds` to look over the whole library. Fix a sound with `update_sound` only when its description or tags are clearly wrong, not to polish it. Go outside the library (generate with ElevenLabs, or another source the Sound design skill allows) only when nothing in it fits the moment, and then add the new file to the library with `add_sound` so the next video can reuse it. Never use a sound from an external source without recording its source and licence in the library.';

export async function soundLibrarySection(env: Env): Promise<string> {
  const v = await soundVocabulary(env);
  const cats = (items: [string, number][]) => items.map(([c, n]) => `${c} (${n})`).join(", ");
  return [
    "## Sound library",
    SOUND_RULE,
    `- Sound effects: ${v.sfx.count}${v.sfx.count ? `. Categories: ${cats(v.sfx.categories)}` : ""}
- Music tracks: ${v.music.count}${v.music.count ? `. Moods: ${cats(v.music.categories)}` : ""}`,
  ].join("\n\n");
}
