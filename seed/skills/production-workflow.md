---
name: Production workflow
description: Read first on every video. The steps from idea to final MP4, where the style package comes from, and what each step must output.
order: 40
---

How a video goes from idea to MP4. Each step names its output. This skill gives the order of the work; the numbers and rules each step uses live in one place each, named below, and are not repeated here.

Where things are decided (these are the defaults; a project can override any of them, see Which source wins at the top of the brief):
- Length, voice, voice settings, voice direction, tone, audience: the project's settings (shown in the brief).
- Format, hook, closing, wording, facts and script-writing rules: the project's instructions.
- Look, fonts, colours, captions, the style's motion and sound mood, and any level the style sets for itself: the project's style.
- When a shot shows a real photograph, logo or video clip from the internet (image or clip, licences, clip length and audio), and how it is found, checked and recorded: Real images and clips. How it is blended: the style's Photographs settings.
- Mix levels and loudness: Sound design. Audio tags: Voiceover tags. Scene rules: Motion craft and Animation principles. Code, folders and rendering: Remotion build rules. Keeping the code after the render: Video source.
- Registering scripts, voiceovers and videos: the working instructions (`get_started`).

## 1. Script

- Start with `get_script_work` for the project. Only an approved script becomes a video.
- Write to the project's target length. Measured speech rate with the voices used so far: about 2.3 Egyptian Arabic words a second (114 words → 49.5 s, 123 words → 52.3 s), so words ≈ target seconds × 2.3. Re-measure when the voice changes.
- Verify every fact (primary sources preferred) and keep a facts table with URLs in `projects/<nn>-<name>/script.md`. Say "not stated" rather than inventing a number. Reddit is not usable as a source here.
- Keep the clean text (captions, scene plan) and the tagged text (voice) side by side.
- List in the script's notes the real images, logos and clips it calls for (subject, line, why), by the Real images and clips skill.

## 2. Look

- The look is the project's style; there is no per-video choice of direction. A new art direction is made only when a person asks for a new style (see "Designing a new style" in the working instructions).
- Look at the style's example frames before designing shots.

## 3. Voiceover → `projects/<nn>-<name>/vo/`

- Use the voice, model and settings from the brief and follow its voice direction; tags by the Voiceover tags skill.
- Generate 2–3 takes and choose one yourself by checks: no long gaps, no stretched words, length close to the target, the pause before the joke where the direction asks for it. Write which take and why in the voiceover's notes; a person can still ask for another in review.
- Save `<take>.mp3` and `<take>.words.json`: `{"words": [[text, start, end], ...], "events": [[laughs|gasps|sighs, start, end], ...]}`. Audio tags come back as near-zero-length "words": strip them; non-verbal tags (laughs, sighs) take real time and go in `events`.

## 4. Sound and music → `projects/<nn>-<name>/sfx/`, `music/`

- Library first, by the Sound design skill (search, pick, download; make or source only what is missing, then add it back).
- Measure the voice and music loudness and set the levels by Sound design. Write the cue sheet it describes.

## 5. Images and clips → `projects/<nn>-<name>/images/`, `clips/`

- For each real image the script calls for: library first (`search_images`, then `get_images` for its link), then outside by the Real images skill; verify it and record it with `add_image` (file link, source page, search terms). Nothing is uploaded. If a library link has died, find the same picture or a similar one with its search terms and save the new link with `update_image`.
- Write `images.json` (each entry with its library `slug`) and run `scripts/prep-image.mjs` to crop, cut and make the style's plates.
- For each real clip the script calls for: sources, length, original audio and recording by the Real images and clips skill. Download only at production time into `remotion/public/clips/<video>/`, trimmed and silent; record each in `projects/<nn>-<name>/clips/clips.json`, the video's notes and `SOURCE.md` (no clip tool yet). Never store the file anywhere else.
- A video with no real images or clips skips this step.

## 6. Build → `remotion/src/<video>/`

- Follow Remotion build rules (official Remotion skills first, pinned version, folder layout, word-timed beats, deterministic render).
- Write `PLAN.md` first: shots with frame ranges, trigger words, characters, camera, cues, and for each shot whether it is real, drawn or both. For character shots also list the key poses and how long each is held (Animation principles).
- Before building a piece, look in the component library, and after the render decide what is worth saving there: Components skill. `PLAN.md` names the components used, extended, added and passed over.

## 7. Review

- Render, extract stills, look, fix; up to two repair passes. Checklist in Motion craft.

## 8. Finish → `renders/<video>-final.mp4`

- Normalise the audio to the master targets in Sound design with a two-pass `loudnorm`, copying the video stream untouched. That file is the master.
- If an upload copy is needed, re-encode from the master with x264 `-preset veryslow -tune grain -crf 19` and check SSIM ≥ 0.98 against it.
- Do step 9 first, then register and upload as the working instructions say.

## 9. Keep the source → a source package in the dashboard

- Write `SOURCE.md` and save the package by the Video source skill. `add_video` takes the source id.

## 10. Words for each platform → `captions` on `add_video`

- Write the title, caption and hashtags for every platform the brief names, by the Titles and captions skill. A video does not go to review without them.
- A change to an existing video, a version in another language or a video built on an earlier one starts from that video's package, by the same skill.

## Cost reference (per 30–60 s video, measured/estimated)

| Item | Cost |
|---|---|
| Voiceover, one take (eleven_v4) | ~$0.06–0.09 |
| Music, 50 s (ElevenLabs Music) | ~$0.09 |
| Sound effects | ~$0.005 each |
| Rendering | ~$0.01–0.05 on own server |
| LLM, agent writes all scene code (current approach) | ~$7–14 Opus 5.5 / ~$3.5–7 Sonnet 5.5 (estimate) |
| LLM with a reusable scene/character library | ~$1–4 (estimate) |
| LLM, fully templated (JSON plan only) | ~$0.30–0.90 (estimate) |
