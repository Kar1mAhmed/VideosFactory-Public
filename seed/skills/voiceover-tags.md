---
name: Voiceover tags
description: Read when turning a finished script into the text sent to ElevenLabs. Audio tags, punctuation, emphasis and how to get a good take.
order: 20
---

Rules for writing voiceover scripts that ElevenLabs will speak. Use this when turning a finished script into the text sent to the text-to-speech API.

Source: ElevenLabs' own prompting guide for the `eleven_v4` model family, read through the ElevenLabs connector on 2026-12-09, plus the text-to-speech skill in the ElevenLabs plugin (v0.5.0). Re-check the guide when the model changes.

The voice, model and settings always come from the project's Voice tab (shown in the production brief). This skill names no voice.

## Which models understand tags

| Model | Tags | Notes |
|---|---|---|
| `eleven_v4` | Yes | Current default. Only `stability` and `similarity_boost` settings. No `speed`, no `style`, no SSML. |
| `eleven_v3` | Yes | Previous expressive model. |
| `eleven_multilingual_v2`, `eleven_flash_v2_5`, `eleven_turbo_v2_5` | No | They read bracket text aloud as words. Use punctuation, and `<break time="1.0s" />` for a precise pause (up to 3 s, a few per script). |

The guide says `eleven_v4` costs twice as much per character as Flash or Turbo.

## How tags work

1. A tag is plain words in square brackets, placed right before the words it colours.
2. A tag holds until the next tag. Change tags where the delivery changes, not on every sentence.
3. Tags are free-form. Short descriptive phrases work: `[laughs softly]`, `[frustrated sigh]`.
4. Describe how the line is spoken, not what the speaker does. Stage directions such as `[grinning]`, `[pacing]`, `[standing]` or `[music]` are not performed.
5. Plain words, no hyphens: `[high voice]`, not `[high-pitched]`; `[singing]`, not `[sing-song]`.
6. Tags can be stacked for layered delivery: `[sad] [whispers] I kept the porch light on every night.`

## Tag families

| Family | Tags |
|---|---|
| Emotion | `[excited]` `[happy]` `[sad]` `[angry]` `[nervous]` `[curious]` `[sarcastic]` `[surprised]` `[tired]` `[warmly]` |
| Delivery | `[whispers]` `[shouting]` `[softly]` `[dramatically]` `[mischievously]` `[cautiously]` `[slowly]` |
| Voice quality | `[deep voice]` `[high voice]` `[raspy]` `[breathless]` `[trembling voice]` `[childlike voice]` `[elderly voice]` |
| Non-verbal | `[laughs]` `[laughs harder]` `[chuckles]` `[giggles]` `[sighs]` `[exhales]` `[gasps]` `[clears throat]` `[crying]` `[snorts]` |
| Pauses | `[short pause]` `[pause]` `[long pause]` |
| Dialogue timing | `[interrupting]` `[jumping in]` `[overlapping]` |

Use only when the script calls for it:

- Sound effects: `[applause]` `[clapping]` `[gunshot]` `[explosion]` `[swallows]` `[gulps]`
- Accents: `[strong Scottish accent]` (pattern: `[strong X accent]`)
- Singing: `[singing]`

## Punctuation, emphasis, numbers

- Commas and periods give natural pauses. An ellipsis (…) gives a longer, thoughtful pause. An em-dash (—) gives a short beat.
- For emphasis, capitalise a key word, sparingly: "in thirty MILLISECONDS". Do not describe the emphasis in words.
- On `eleven_v4` and `eleven_v3`, write numbers, prices and URLs in their normal written form (digits), not spelled out.
- **Exception: Egyptian Arabic.** The engine reads digits in Arabic text as Modern Standard Arabic ("32" becomes "اثنان وثلاثون"), and `language_code` has no Egyptian variant. Write every number in the voice text as Egyptian words with the converter: `cd tools && uv run egy-num --file script.txt` (homos-v1 / sound-library branch, `tools/egy_num/`). Send the converted text with `apply_text_normalization: "off"`. Captions keep the digits: `restore_digits()` maps the spoken words back to the original number.
- **Arabic words that can be read two ways (tashkeel).** Arabic is written without short vowels, so the engine sometimes picks the wrong word: بيتهم read as "their house" (بَيْتْهُم) when the sentence means "accuses" (بِيِتِّهِم), الحب read as "love" (الحُبّ) instead of "grains" (الحَبّ), بيعد read as "promises" instead of "counts" (بيعِدّ). Put the shadda and the vowel that decides the meaning on that word only, in the voice text: `بيتّهم`, `الحَبّ`, `بيعِدّ`. Do not add tashkeel to every word: a test on 2026-12-12 (Fathy Hammad and Mohsen, `eleven_v4`) found the word-only version right every time, and the fully vowelled sentence was no better and sometimes went back to the wrong reading. Captions use the plain spelling. Before sending an Arabic script, read it once for such words, especially verbs with a doubled letter (يتّهم، يعِدّ، يحِسّ) and short nouns (حَب/حُب، عَلَم/عِلْم).
- Pronunciation fixes on `eleven_v4` and `eleven_v3`: replace the word with its IPA between slashes ("Meet /ʃɪˈvɔːn/"). Only when a word will very likely be misread.
- Pace on `eleven_v4` comes from `[slowly]`, `[pause]` and punctuation; there is no speed setting.
- Tags, punctuation and capitals work together: `[tired] Twelve hours on the road... [sighs] and they gave our room AWAY.`

## Getting a good take

- To change tone, keep the words and change the tags. To make a read calmer, use `[softly]`, not `[slowly]` (which changes pace, not mood).
- Steadier delivery: raise `stability`. Closer to the original voice: raise `similarity_boost`. Settings are changed on the project's Voice tab, not per take.
- Choosing between takes: Production workflow, step 3.

## Examples from the guide

- Narration: `The house had been empty for years. [nervous] And yet, that night, someone had left the porch light on.`
- Ad or promo: `[excited] Big news! Every Tuesday, it's two pizzas for the price of one. [warmly] Bring a friend.`
- Calm read: `[softly] [slowly] Breathe in… and let it go. [long pause] Notice how your shoulders feel.`
- Mixed: `We did it. [gasps] We actually did it! [laughs] [whispers] Okay, nobody tell the boss yet.`

## Rules for our pipeline

- Write the script first, get it approved, then add tags as a separate pass. Tags are delivery, not content; the approved words stay word for word.
- For explainer narration, keep tags light: one tag at the hook, one where the tone turns, one at the payoff. Most sentences need only punctuation.
- Keep the tagged text and the clean text side by side. On-screen captions and scene descriptions use the clean text.

## Settled in the first voiceovers (Dec 2026)

- Bracket tags come back in the with-timestamps alignment as near-zero-length "words": strip them before mapping word timings to scenes.
- Pause tags and ellipses add real time; plan beats from the returned timings, never from the text.
