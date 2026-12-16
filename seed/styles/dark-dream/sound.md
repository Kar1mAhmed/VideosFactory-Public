## Mood

Music only. No voice, no sound effects. Nostalgic, melancholic and slightly eerie: the feeling of an old game's sad menu theme, or a ghost story's quiet intro. Not action, not jump-scare horror, not trap or hype.

## Approved tracks

The owner listened to 20 options on 2026-12-11 and kept these four. They are in the sound library (Pixabay licence: commercial use, no credit). Start a new video with one of them, and try a different one per video before looking for new tracks.

| Library slug | Track | Starts at | Feel |
|---|---|---|---|
| `sad-cinematic-music-ghost-b2055c` | Sad Cinematic Music - Ghost | 18.0 s | creepy and sad strings and pads |
| `witch-2aec86` | witch | 6.0 s | organ and retro synth, like an old game |
| `piano-melancolico-02-recuerdos-6e4cec` | Piano melancolico 02 - Recuerdos | 27.3 s | slow melancholic piano |
| `3-the-familiar-stranger-f68945` | The Familiar Stranger | 19.0 s | soft, uneasy, nostalgic |

The start times are for a 17.2 s video. For a different length, run the hit finder again: it may choose another point.

The owner is collecting more tracks to use instead of these (2026-12-11). When new tracks are in the sound library with a note in this guide, use them first; until then use the four above.

## Never start a long track at 0

Most tracks open with a quiet fade-in. The music must start just before the moment the track "hits": where new sound arrives (drums, bass, strings, a swell). `tools/darkdream/music.py pick` finds it from the spectrum (8 frequency bands, the rise in level between the 2 s before and after each point), keeps the whole video clear of the track's outro, and starts 1 s before the hit. Check `hits.png`: the red line should sit at a visible jump in the curve.

## Level and fades

`music.py mux`: 0.15 s fade in, 1.5 s fade out at the end, loudness -14 LUFS integrated, true peak -2 dB, AAC 192 kbps at 48 kHz. The video stream is copied untouched.

## Finding more tracks

When a person wants new options, search the library for music like the approved four (`search_sounds` with words such as "sad cinematic", "eerie piano", "dark nostalgic", "melancholic strings", kind music), prefer tracks of 60 s or more without credit required, and give the person 5 to 10 videos to choose from, one per track, made with `music.py`. Record the chosen ones in this guide.
