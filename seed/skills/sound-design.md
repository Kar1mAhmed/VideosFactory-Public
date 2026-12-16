---
name: Sound design
description: Read before choosing sound effects or music and before writing a cue sheet. Sources, licences, levels, the cue-sheet schema and density rules.
order: 30
---

Researched 2026-12-09. **[U]** marks unverified claims (secondary source only, or not checked against the primary). Labels marked "anecdotal" are one practitioner's rule, not a standard.

## The sound library comes first

Most sounds in our videos come from our own library, not from an outside source. The library is in the dashboard under Sounds, and a session reads it over MCP.

1. Read `sound_library_overview` once before planning the audio (the brief already lists the categories), then find every cue of the video with ONE `search_sounds` call that passes them all in `searches`, each with 2 to 5 concrete words plus `kind` and, when it matters, `max_seconds` or `loop`. It ranks sounds by fit. Retry only the cues that found nothing, with other words or a `category`. Never repeat a search, and never page through `list_sounds` to look over the library: it holds over ten thousand sounds and every read is billed.
2. Build the cue sheet from what is there. Download the picks with `get_sounds`.
3. Go outside the library only when nothing in it fits the moment. Generate the missing sound (ElevenLabs) or take it from a source this skill allows.
4. Add every new file to the library with `add_sound`, with a clear description, its source and its licence, so the next video reuses it instead of making it again.

The sources and services below are for step 3 and for growing the library. They are not where a normal video starts.

## Recommended setup for us

- **SFX: a curated local library plus ElevenLabs generation for gaps.**
  - Build a library of about 40–80 CC0 files: whoosh ×3 variants, pop, tick, click, impact, riser, shimmer, glitch, data-tick, and a low drone/room-tone loop for each art direction. Get them from Freesound (API, `license:"Creative Commons 0"`) and Kenney.
  - Store each file with a manifest giving `duration`, `peak_offset_ms` and `licence`. Remotion renders only local files.
  - Use the ElevenLabs SFX API (`eleven_text_to_sound_v3`, `loop:true` for beds) to fill gaps and make art-direction-specific beds. Commit the generated files to the library and never regenerate at render time.
  - Skip Remotion's `@remotion/sfx` meme sounds (see §1).
- **Music:** Pixabay Music, downloaded by hand once per art direction. Pick only tracks **without** the "Content ID Registered" label and keep the licence page URL. ElevenLabs Music (paid plan) is the scriptable fallback, because it can be made to the exact length.
- **Strategy rules:**
  - Few, exact effects, each with a visible cause. Accents land about 1 frame after the visual event. Whooshes peak at the fastest part of the motion. At most one riser→impact per video.
  - The music bed sits 20–23 dB under the voice and ducks a further 8 dB while the voice speaks. SFX sit above the bed.
  - Master to −14 LUFS integrated, true peak never above −1 dBTP (the limit in EBU R 128, AES TD1008 and Spotify's guidance). We normalise to −1.5 dBTP, because the platforms re-encode at low bitrates and that raises peaks.
  - The LLM writes a cue sheet (schema in §3.6) and a deterministic validator enforces density and level rules.

---

## 1. SFX sources

| Source | API / automation | Licence for monetised YouTube/TikTok | Attribution | Cost | Size / quality |
|---|---|---|---|---|---|
| **ElevenLabs SFX** (text→SFX) | Yes. `text_to_sound_effects.convert(text, model_id, duration_seconds 0.5–30, prompt_influence 0–1 default 0.3, loop)` (local plugin skill `skills/general/sound-effects/SKILL.md`). Use `eleven_text_to_sound_v3`; v2 is deprecated and will be removed 2027-03-01 ([docs](https://elevenlabs.io/docs/overview/capabilities/sound-effects)). Output is MP3, or 48 kHz WAV for non-looping effects. | "Royalty-free" on the API pricing page ([pricing](https://elevenlabs.io/pricing/api)). The free plan has no commercial licence ([help](https://elevenlabs.io/docs/help-center/legal/can-i-publish-the-content-i-generate-on-the-platform)). | Free plan only. | $0.12 per minute of audio on API pricing ([pricing](https://elevenlabs.io/pricing/api)). The docs give 40 credits/s when duration is set ([docs](https://elevenlabs.io/docs/overview/capabilities/sound-effects)); a third party reports 100 credits per auto-duration generation ([search summary of help page](https://elevenlabs.io/docs/help-center/product/content-production/sound-effects/how-much-does-it-cost-to-generate-sound-effects)) **[U]**. | Unlimited. Quality varies, so audition before committing. |
| **Freesound** | Yes. `GET /apiv2/search/?query=…&filter=license:"Creative Commons 0" duration:[0 TO 3]&fields=id,name,license,duration,previews` ([API](https://freesound.org/docs/api/resources_apiv2.html)). Previews (`preview-hq-mp3`) need only a token; originals need OAuth2. Limits are 60 req/min and 2,000/day, and 30/min and 500/day for original downloads ([overview](https://freesound.org/docs/api/overview.html)). | Per sound: CC0, CC-BY or CC-BY-NC. Filter out NC. | CC-BY needs a credit in the description. | Free | Over 670K sounds at the end of 2024 ([blog](https://blog.freesound.org/?p=2141)). Quality is very mixed. |
| **Pixabay SFX** | No audio API. The public API covers images and video only and forbids mass automated downloads ([API docs](https://pixabay.com/api/docs/)). | Pixabay Content License allows use without attribution; no standalone redistribution ([summary](https://pixabay.com/service/license-summary/)). | No | Free | Large. Curated-ish. |
| **Zapsplat** | No public API **[U]** | Standard licence allows commercial use ([licence](https://www.zapsplat.com/license-agreement)). | Required on the free tier; not on Premium ([FAQ](https://www.zapsplat.com/faq-category/license-and-usage/)). | Free / Premium | Large, professional. |
| **Mixkit SFX** | No API **[U]** | Free licence for commercial use without credit, per secondary sources ([Uppbeat roundup](https://uppbeat.io/blog/sound-effects/free-sound-effects-websites)) **[U]**. Check the per-item licence ([licence index](https://mixkit.co/license/)). | No **[U]** | Free | Small, good quality. |
| **Sonniss GDC bundles** | Manual ZIP download, about 7.5 GB in 2026 ([rekkerd](https://rekkerd.org/sonniss-releases-gdc-2026-game-audio-bundle/)) | Royalty-free, commercial use, no attribution; no resale; the 2024+ bundles ban AI training ([BPB 2024](https://bedroomproducersblog.com/2024/06/27/sonniss-gdc-2024/), [licenseorg](https://licenseorg.com/guide/music-audio/sonniss)) **[U]**. | No | Free | AAA quality, tens of GB across years. Ideal to seed the local library. |
| **Epidemic Sound** | Yes. Partner API with an SFX search endpoint and signed 1-hour MP3 previews ([dev docs](https://developers.epidemicsound.com/docs/sound-effects/)); also an MCP server ([MCP](https://www.epidemicsound.com/tools/mcp/)). | Under a subscription only. | No | Paid; the full catalogue needs a partner agreement | About 250K SFX ([dev](https://www.epidemicsound.com/business/developers/)) **[U]** |
| **Artlist** | MCP connector (`https://mcp.artlist.io/mcp`) for SFX and music search; downloads go through your own plan ([help](https://help.artlist.io/hc/en-us/articles/38948588333469-Artlist-MCP-Connect-Claude-ChatGPT-and-VS-Code-to-Artlist)). No public REST API found. | Under a subscription only. | No | Paid | Large, pro quality. |
| **BBC Sound Effects** | No API | RemArc licence covers personal, educational and research use only. Monetised use needs a licence through Pro Sound Effects ([Freesound forum quoting BBC](https://freesound.org/forum/legal-help-and-attribution-questions/45079), [DIYP](https://www.diyphotography.net/the-bbc-sound-effects-archive-is-now-free-to-download-with-over-33000-files/)). | Yes | Free (non-commercial) | About 33K. **Not usable for us.** |
| **Remotion `@remotion/sfx`** | npm package, or CDN at `https://remotion.media/<name>.wav` ([docs](https://www.remotion.dev/docs/sfx/), [skill](https://github.com/remotion-dev/remotion/blob/main/packages/skills/skills/remotion-markup/sfx.md)) | Docs say all files can be used without attribution. The contributing rules require CC0 WAV at −3 dB peak ([contrib](https://www.remotion.dev/docs/contributing/sfx)). | No | Free | 32 sounds. Only `whoosh` (0.15 s, CC0 by 1bob), `whip`, `pageTurn`, `uiSwitch`, `mouseClick`, `ding` and the shutters suit explainers. **Avoid** meme sounds such as `spongebobFail`, `vineBoom` and `wilhelmScream`: they derive from third-party media, so their provenance is dubious **[U]** and they don't fit the tone. |
| **Kenney** | Manual ZIP | CC0 ([cited by Remotion](https://www.remotion.dev/docs/audio/sfx)) | No | Free | UI/game packs. Clean clicks and pops. |
| **soundcn** | `npx shadcn add @soundcn/<name>`; files are base64 TS modules ([repo](https://github.com/kapishdima/soundcn)) | Mostly CC0 (Kenney), **except 110 World of Warcraft sounds, which are Blizzard property** ([README](https://github.com/kapishdima/soundcn)) | No | Free | 700+ UI sounds. Exclude the WoW set. |
| **Openverse audio API** | Yes. Search with `license=cc0,by`; mostly returns Freesound content. HyperFrames uses it with a 20/min, 200/day anonymous limit ([hyperframes sfx.md](https://github.com/heygen-com/hyperframes/blob/main/skills/media-use/audio/references/sfx.md)). | CC0 / CC-BY | CC-BY needs credit | Free | Same pool as Freesound |

Remotion's own SFX guide also lists soundza.com, a non-AI library searchable over MCP, and dailysounds.org (whooshes, impacts, clicks, free commercial use) ([Remotion](https://www.remotion.dev/docs/audio/sfx)). Neither was checked **[U]**.

### Agent skills and repos that already do SFX placement

- **HyperFrames `skills/hyperframes/references/sound.md`** ([file](https://github.com/heygen-com/hyperframes/blob/main/skills/hyperframes/references/sound.md)). This is the best compact rulebook found:
  - An effect table: click only on an on-screen click; whoosh only on a cut or a large fast card; soft key tick on text arriving; pop on a badge, chip or number landing; riser→impact once per film.
  - The peak lands one frame after the picture.
  - Hits sit 3–6 dB over the bed.
  - Rotate 2–3 takes of a repeated sound.
  - Music under the voice at about 0.14 linear gain. True peak ≤ −1 dBTP. Mix at −16 to −14 LUFS.
- **HyperFrames `media-use` SFX/BGM/mixing refs.**
  - Cue JSON has `offset_s`, `duration_s`, `volume ≈ 0.35`, `license` and `credit` ([sfx.md](https://github.com/heygen-com/hyperframes/blob/main/skills/media-use/audio/references/sfx.md)).
  - A 19–21-file Pixabay-licensed fallback library whose manifest includes placement hints, for example "riser 10.03 s, trigger at climax − 10.03 s" ([manifest](https://github.com/heygen-com/hyperframes/blob/main/skills/media-use/audio/assets/sfx/manifest.json)).
  - Ducking to 0.3–0.4 while anyone speaks ([mixing.md](https://github.com/heygen-com/hyperframes/blob/main/skills/media-use/references/mixing.md)). The BGM bed is 0.12 (≈ −18 dB) under narration ([bgm.md](https://github.com/heygen-com/hyperframes/blob/main/skills/media-use/audio/references/bgm.md)).
- **video-shotcraft (Remotion)** `references/sound-design.md` and `sfx-sourcing.md` ([repo](https://github.com/Vincentwei1021/video-shotcraft)), in Chinese:
  - A central SFX registry `{from, src, volume}` where `from` is relative to the shot start (`SHOTS.x.from + offset`).
  - Freesound CC0 by default. Each sound gets a manifest with SHA-256 and measured peak.
  - **Hard rule:** `Sequence.from = targetPeakFrame − sourcePeakLag − outputTrackOffset`. They measured about 1.28 frames of AAC encoder priming at 30 fps in Remotion renders (see [remotion#7099](https://github.com/remotion-dev/remotion/issues/7099)) and source-peak lags of 2–24 frames.
  - Anti-machine-gun rule for repeated hits: alternate two samples, step the volume down (0.40→0.25), and once hits are too dense to tell apart, merge them into one swoosh.
  - The riser→impact→sparkle "closing sentence".
  - Ship with-BGM and no-BGM renders.
- **vibe-motion/sound**: a Claude Code skill that searches Freesound and downloads previews with license filtering ([repo](https://github.com/vibe-motion/sound)). It describes itself as searching Pixabay, Freesound, Mixkit and Kenney ranked by human feedback (repo description).
- **Remocn** ships no SFX. Its guide recommends Pixabay, Uppbeat or the YouTube Audio Library for a music bed, an instrumental with steady energy, and fading out over the outro ([guide](https://github.com/Remocn/remocn/blob/main/content/docs/guides/music-and-sound.mdx)).

## 2. Background music

| Source | Scriptable? | Licence / attribution | Content ID risk |
|---|---|---|---|
| **Pixabay Music** | No API. The page is fetchable, so pick tracks by hand and store them locally. | Pixabay Content License, no attribution ([summary](https://pixabay.com/service/license-summary/)) | **Medium.** Some tracks are labelled "Content ID Registered" on their page (verified on the tracks below). Pixabay says such claims "can usually be resolved" with the licence ([Pixabay blog](https://pixabay.com/ko/blog/posts/intellectual-property-explained-441/)). **Pick only unlabelled tracks.** |
| **YouTube Audio Library** | No. Available only inside YouTube Studio ([Google](https://support.google.com/youtube/answer/3376882?hl=en)). | Some tracks need CC-BY credit. Use outside YouTube is not addressed. | **Lowest on YouTube:** "copyright-safe", not claimed ([Google](https://support.google.com/youtube/answer/3376882?hl=en)). The TikTok position is unclear **[U]**. |
| **Free Music Archive** | A legacy API existed; current status unknown **[U]** ([Wikipedia](https://en.wikipedia.org/wiki/Free_Music_Archive)) | Mixed CC licences per track. Use only CC-BY/CC0 tracks; no NC. | Unknown; depends on the artist **[U]** |
| **Incompetech (Kevin MacLeod)** | Manual | CC BY 4.0, credit required ([FAQ](https://incompetech.com/music/royalty-free/faq.html)) | **Medium.** MacLeod pre-registers his music in Content ID, and claims usually mean missing credit; dispute with the description credit ([Content ID page](https://incompetech.com/music/royalty-free/youtube-contentid.html)). |
| **Uppbeat** | No public API **[U]** | The free plan starts with 3 downloads and adds 1 per month; each download comes with a credit code to paste in the description. Paid plans add channel safelisting ([terms](https://uppbeat.io/user-agreement), [Thematic comparison](https://help.hellothematic.com/en/compare-platforms/free-alternatives-to-uppbeat)) **[U]**. | Low if the credit is pasted. Not workable at volume on the free tier. |
| **Mixkit Music** | Direct MP3 URLs such as `assets.mixkit.co/music/<id>/<id>.mp3` (as used by [video-shotcraft](https://github.com/Vincentwei1021/video-shotcraft/blob/main/assets/audio/ATTRIBUTION.md)) | Mixkit Stock Music Free License, no credit **[U]** | Unknown **[U]**. Small catalogue (Technology tag: 159 tracks, [Mixkit](https://mixkit.co/free-stock-music/tag/technology/)). |
| **ElevenLabs Music API** | Yes. `music.compose(prompt, music_length_ms, model_id="music_v2_5")`, plus composition plans with up to 30 chunks of 3–120 s each (local plugin skill `skills/general/music/SKILL.md`). | Commercial on Starter and above ([pricing](https://elevenlabs.io/pricing/api)). Some tiers may restrict ads and client work ([music terms](https://elevenlabs.io/eleven-music-model-specific-terms)) **[U]**. | Low (novel audio), but don't register it in Content ID yourself. Costs $0.15 per minute ([pricing](https://elevenlabs.io/pricing/api)). |

### Concrete picks (all pages fetched 2026-12-09, Pixabay Content License)

**Abyss** (dark cinematic deep ocean, premium tech):
1. "Dark ambient sci-fi documentary" by mariokhol, 3:12, pulsating drones and eerie synths, **no Content ID label**. https://pixabay.com/music/upbeat-dark-ambient-sci-fi-documentary-268026/
2. "Deep Sea Exploration" by BlenderTimer, 1:28, orchestral mystery and suspense, **no Content ID label**. https://pixabay.com/music/mystery-deep-sea-exploration-7399/
3. "The Mysterious Deep" by matthewmikemusic, 2:17, dark ambient drone. It fits best but is **Content ID Registered**, so expect a claim to dispute. https://pixabay.com/music/ambient-the-mysterious-deep-147677/
- Search queries: `dark ambient documentary`, `deep sea drone`, `cinematic pulse minimal`. ElevenLabs prompt: "slow dark ambient underscore, sub-bass drone, glassy synth pulses, sparse, 70 bpm, no drums until final 10 s".

**Isometric Cutaway** (warm, clean, explanatory):
1. "Corporate Marimba Explainer Video" by alex-morgan, 1:18, **no Content ID label**. https://pixabay.com/music/corporate-corporate-marimba-explainer-video-563574/
2. "Curious Minds" by Turning_Pages, 2:53, **no Content ID label**. The page marks it AI-generated. https://pixabay.com/music/beats-curious-minds-601594/
3. "Curiosity in Motion – Marimba and Kalimba" by Sonican, 2:05. Good fit but **Content ID Registered**. https://pixabay.com/music/folk-curiosity-in-motion-marimba-and-kalimba-379949/
- Search queries: `marimba explainer`, `curious pizzicato`, `warm minimal corporate`. ElevenLabs prompt: "light curious underscore, marimba, pizzicato strings, soft felt piano, 100 bpm, steady, no build-ups".

## 3. Sound-design strategy

### 3.1 When an effect is warranted
- Every effect needs a visible cause on screen. Too many effects read as a template ([HyperFrames sound.md](https://github.com/heygen-com/hyperframes/blob/main/skills/hyperframes/references/sound.md)).
- Test each cue against silence. If the motion already reads clearly, cut the cue ([Sonilo whoosh guide](https://sonilo.com/ai-music/whoosh-sound-effect-guide)).
- Sound design is mostly subtraction: clean voice, then music ducked under speech, with effects "last and doing the least" ([Descript](https://www.descript.com/blog/article/how-to-sound-design-a-youtube-video)).
- Too many simultaneous effects make viewers lose track. Reuse 1–2 signature sounds ([Packt via search summary](https://subscription.packtpub.com/book/web_development/9781849697286/2/ch02lvl1sec18/adding-sound-effects)) **[U]**.
- Strong drum beats already carry the rhythm, so don't double each one with an impact ([video-shotcraft](https://github.com/Vincentwei1021/video-shotcraft)).

### 3.2 Categories → visual triggers
| Cue type | Trigger | Typical length |
|---|---|---|
| `whoosh` / `swish` | Scene cut, camera push/pan, a large element flying across | 0.3–1.2 s; the 1.15 s example peaks at 54 % ([Sonilo](https://sonilo.com/ai-music/whoosh-sound-effect-guide)) |
| `pop` / `click` (UI) | Chip, badge, icon or number landing; a real cursor click | 0.1–0.4 s |
| `tick` / `key` | Text typing on; list items stepping in | 0.05–0.4 s each, or one burst |
| `counter` | A number counting up; a short tick loop for the count's duration, ending on a `pop` | Matches the tween |
| `data` / `glitch` | Data stream, HUD flicker, line drawing in Abyss | 0.2–2.6 s |
| `impact` / `hit` | Hero or logo landing, key reveal; at most 1–2 per video | 1–2.5 s with the tail allowed to spill ([HyperFrames manifest](https://github.com/heygen-com/hyperframes/blob/main/skills/media-use/audio/assets/sfx/manifest.json)) |
| `riser` / `swell` | Build into the payoff reveal | 1–2 s for social, 4–8 s for a trailer ([Morphic](https://morphic.com/ai-glossary/riser)) |
| `shimmer` / `sparkle` | Glow highlight, the after-ring of an impact | 1–2 s |
| `ambience` / `room tone` | Continuous bed for each art direction (Abyss: deep drone and water; Isometric: soft room tone) | The whole scene, looped |

### 3.3 Sync (frame offsets)
- **Hits:** put the sound's peak on, or 1 frame after, the arrival frame. "A sound early feels wrong sooner than one late" ([HyperFrames](https://github.com/heygen-com/hyperframes/blob/main/skills/hyperframes/references/sound.md)). This matches ITU-R BT.1359: audio leading by more than about 45 ms is detectable, while lagging only becomes detectable past about 125 ms ([ITU](https://www.itu.int/dms_pubrec/itu-r/rec/bt/R-REC-BT.1359-1-199811-I!!PDF-E.pdf)). At 30 fps one frame is 33 ms, so allow 0–2 frames late and never early.
- **Align the peak, not the file start:** `start = eventFrame − peakOffsetFrames (+1)`. Source peak lags of 2–24 frames were measured. Also measure your render's AAC priming offset, about 1.3 frames at 48 kHz ([video-shotcraft](https://github.com/Vincentwei1021/video-shotcraft)).
- **Whooshes:** the peak goes on the fastest point of the move or the cut centre. The build starts as the motion begins ([Sonilo](https://sonilo.com/ai-music/whoosh-sound-effect-guide); [Videomaker](https://www.videomaker.com/how-to-combine-sound-effects-with-motion-graphics/)). In practice the whoosh starts 3–8 frames before the cut (anecdotal; derived from peak position × length).
- **Risers:** work backward from the reveal frame (`start = reveal − riserPeakOffset`), cut hard into the impact, and leave a few frames of near-silence before the hit to increase contrast ([Violet Recording](https://violetrecording.com/sound-design-for-trailers/); [Morphic](https://morphic.com/ai-glossary/riser)). "A few frames early often reads better" is one vendor's claim (anecdotal).
- **Voice:** effects must not cover stressed words. A hit stays with its visual event, and Motion craft puts that event within ±3–4 frames of its trigger word, so many hits land near a stressed word. Use the word timestamps: move the visual event inside that window so the hit falls in the gap just after the word. When there is no gap, keep the hit 3+ dB under the voice.

### 3.4 Density and layering
- **Layers:** (1) an ambience/room-tone bed, low and continuous; (2) a music bed; (3) transition whooshes at scene boundaries; (4) accents (pops, ticks, impacts) ([Sonilo layering](https://sonilo.com/ai-music/whoosh-sound-effect-guide)).
- **Our density heuristic (anecdotal, derived from the "few and exact" sources above):**
  - At most 4 accent cues per 10 s of voiced content.
  - At least 0.5 s between accents, unless they are a deliberate rhythmic sequence.
  - Exactly one transition cue per scene boundary, or none.
  - One riser→impact per video.
  - Ambience is not counted.
- Rotate 2–3 variants of any repeated sound ([HyperFrames](https://github.com/heygen-com/hyperframes/blob/main/skills/hyperframes/references/sound.md)).
- For bursts, step the volume down 0.40→0.25. When hits get too dense to hear individually, merge them into one swoosh ([video-shotcraft](https://github.com/Vincentwei1021/video-shotcraft)).
- Don't loop one music bed unchanged for more than about 30–60 s ([Descript](https://www.descript.com/blog/article/how-to-sound-design-a-youtube-video)).

### 3.5 Levels, ducking, fades, loudness
- **Dialogue:** about −12 dB average, everything else set relative to it ([Epidemic Sound](https://www.epidemicsound.com/blog/how-to-get-the-volume-right-in-your-videos/)). Dialogue −12 to −6 dBFS; SFX −15 to −10; music −25 to −18 under dialogue ([Adorama](https://www.adorama.com/alc/mastering-audio-levels/)).
- **Music under voice:** −18 to −22 dB beneath dialogue ([Storyblocks](https://www.storyblocks.com/resources/tutorials/how-to-balance-audio-premiere-pro)). HyperFrames uses a 0.12–0.14 linear bed (≈ −18 dB) ([bgm.md](https://github.com/heygen-com/hyperframes/blob/main/skills/media-use/audio/references/bgm.md)). The W3C's accessibility technique asks for background sound at least 20 dB below speech ([WCAG G56](https://www.w3.org/WAI/WCAG22/Techniques/general/G56.html)).
- **What we use:** the bed 20–23 dB under the voice, and a further 8 dB down while the voice speaks. The first videos were judged too loud in the music at −18; this is the level that was approved.
- **Duck depth:** 6–12 dB ([CapCut](https://www.capcut.com/create/audio-ducking-for-clear-dialogue-in-video)); −12 dB subtle, −18 dB obvious ([Freepik/Premiere](https://www.freepik.com/blog/how-to-use-auto-ducking-in-premiere-pro-for-clean-professional-audio)). Bring the music back up in pauses longer than about 1 s ([Descript](https://www.descript.com/blog/article/how-to-sound-design-a-youtube-video)).
- **SFX level:** accents 3–6 dB over the bed ([HyperFrames](https://github.com/heygen-com/hyperframes/blob/main/skills/hyperframes/references/sound.md)). HyperFrames' default SFX gain is 0.35 ([sfx.md](https://github.com/heygen-com/hyperframes/blob/main/skills/media-use/audio/references/sfx.md)). A bed whose energy sits under 150 Hz disappears on phone speakers ([HyperFrames](https://github.com/heygen-com/hyperframes/blob/main/skills/hyperframes/references/sound.md)).
- **Master:** −14 LUFS integrated, true peak ≤ −1 dBTP for YouTube ([DEV guide](https://dev.to/arthurvalle1_a2586dd2b4bc/mastering-for-reels-tiktok-and-youtube-shorts-the-lufs-14-standard-2ck5)). YouTube publishes no official spec, and TikTok's target is unpublished and possibly about −14 ([Forasoft](https://www.forasoft.com/learn/audio-for-video/articles-audio/lufs-targets-per-platform-2026)) **[U]**. The published limits agree on −1 dBTP at the codec input: EBU R 128, AES TD1008 and [Spotify](https://support.spotify.com/artists/article/loudness-normalization/); AES adds that the overshoot grows as the bitrate falls. So −1 dBTP is the limit and we aim lower: normalise in post with ffmpeg `loudnorm=I=-14:TP=-1.5:LRA=11`.
- **Fades** (anecdotal working values; Remotion fades with `interpolate` over frames, [docs](https://www.remotion.dev/docs/audio/volume)):
  - Music in: 0.5–1 s. Start at a strong bar, not the quiet intro ([bgm.md](https://github.com/heygen-com/hyperframes/blob/main/skills/media-use/audio/references/bgm.md)).
  - Music out: 1.5–3 s under the end card, ending on a bar line.
  - Duck ramps: 150–300 ms down, 400–800 ms up.
  - SFX tails: 50–100 ms fade-out when trimmed. Let impact tails ring rather than hard-cutting ([video-shotcraft](https://github.com/Vincentwei1021/video-shotcraft)).
- **Remotion `volume`** takes 0–1 (linear). Convert with `gain = 10^(dB/20)`; −18 dB ≈ 0.126.

### 3.6 Cue-sheet JSON schema (LLM output, validated before render)

```json
{
  "fps": 30,
  "master": { "targetLufs": -14, "truePeakDbtp": -1.5 },
  "music": {
    "trackId": "abyss_mariokhol_268026", "startAtSec": 12.0,
    "gainDb": -6, "duckUnderVoiceDb": -12, "duckAttackMs": 200, "duckReleaseMs": 600,
    "fadeInMs": 800, "fadeOutMs": 2500
  },
  "beds": [
    { "id": "amb1", "asset": "abyss_drone_loop", "fromFrame": 0, "toFrame": 1800, "gainDb": -30, "loop": true }
  ],
  "cues": [
    {
      "id": "c07",
      "sceneId": "s3",
      "event": { "kind": "element_land", "ref": "stat_chip_2", "frame": 412 },
      "type": "pop",
      "asset": "pop_soft_b",
      "align": "peak",
      "offsetFrames": 1,
      "durationFrames": 9,
      "gainDb": -16,
      "fadeOutMs": 60,
      "priority": 2,
      "reason": "chip lands on the word 'forty'"
    }
  ]
}
```

- **Enums.** `type`: whoosh, swish, pop, click, tick, counter, data, glitch, impact, riser, shimmer. `align`: `peak` (default) or `start`. `event.kind`: scene_cut, camera_move, element_land, element_exit, text_type, counter, reveal, line_draw.
- **Validator responsibilities.**
  - Resolve `asset.peakOffsetFrames` from the manifest.
  - Compute `startFrame = event.frame + offsetFrames − (align=="peak" ? peakOffsetFrames : 0) − renderAacOffsetFrames`.
  - Enforce the density limits, dropping the lowest `priority` first.
  - Clamp `gainDb`.
  - Rotate variants.
  - Log every dropped cue.

### 3.7 Rulebook for the planning agent (paste into its prompt)
1. Add a cue only for a visible event: a cut, a camera move, an element landing, text typing, a counter or a reveal. Never cue words alone.
2. Map types this way. Cut or camera move → whoosh. Chip, number or icon landing → pop. Typing or list steps → tick. Counter → counter, ending in a pop. Hero reveal → impact, optionally preceded by a riser, **once per video**. Glow → shimmer. Abyss line-draw or data → data/glitch, softly.
3. Hits land 0–1 frame after the event, aligned on the asset's peak. Whooshes peak on the fastest frame of the move. Risers end exactly on the reveal frame. Never play a cue early.
4. At most 4 accents per 10 s, at least 0.5 s apart, at most 1 transition per scene boundary. Skip a cue if the motion reads clearly without it.
5. Keep hits off stressed words. A hit never leaves its visual event; instead move the event, inside Motion craft's ±3–4 frames, so the hit falls in the gap after the word. With no gap, keep the hit 3+ dB under the voice.
6. Gains: voice is the reference at 0 dB. Music bed 20–23 dB under the voice, ducked a further 8 dB while it speaks (6–12 by ear). Ambience −24 to −30 dB. Accents −12 to −18 dB, above the bed. Impacts may reach −8 dB.
7. Never reuse the same file for consecutive identical cues; rotate variants.
8. Give each art direction its palette. **Abyss:** sub drones, soft glassy pops, filtered whooshes, sonar-like data pings, one deep impact. **Isometric:** wooden or plastic clicks, marimba-ish pops, light paper or air whooshes, room tone, no heavy impacts.
9. Output only the JSON cue sheet. Include a `reason` for every cue.
10. After the render, measure the mix: −14 LUFS integrated, true peak at about −1.5 dBTP and never above −1, and hits where the picture hits ([HyperFrames](https://github.com/heygen-com/hyperframes/blob/main/skills/hyperframes/references/sound.md)).

### 3.8 Cue table and validator (2026-12-09, supersedes the density numbers in 3.4 and 3.7)

Sources and reasoning: the sound-library research report in the homos branch (`docs/research/sound-library/reports/`).

**Timing.**
- Peak offsets are relative to the event frame at 30 fps. In our cue sheets, the timeline peak is `startFrame + (peakOffsetFrames − trimBeforeFrames) / rate`.
- The house convention is `startFrame = event − peak + 1`.

**Reaction cues (sting, fail, realization, awkward).**
- These are anchored to the *end of the punchline's last word* (from `*.words.json`).
- No word may sound from 3 frames before the peak to 12 frames after it. The script therefore needs a pause (`<break>`) after every punchline.

| Cue | Trigger | Peak vs event (frames) | Gain vs voice | Max / 60 s | Notes |
|---|---|---|---|---|---|
| `hook_hit` | First visual beat, frames 0–45 | 0..+1 | −6 to −3 dB | 1 | Strongest sound in the first 3 s |
| `whoosh` (`swish`) | Hard cut, swipe, camera push | −1..+1 on the cut | −12 to −8 dB | ≤ 60% of cuts, max 10 | None on dissolves; ≥ 3 takes |
| `swish_zoom` | Snap or punch-in zoom | 0..+1 on settle | −14 to −10 dB | 4 | Not stacked with a whoosh |
| `pop` | Emphasis caption, emoji, badge lands | 0..+1 | −14 to −10 over speech; −10 to −6 in a gap | 12 | Never per caption word |
| `tick_run` | Typing or list cascade | Start at first item | −20 to −16 dB | 3 runs | One run counts as one accent |
| `counter` | Number counting up | Loop for the tween, end ding 0..+1 | Loop −20, end −10 dB | 2 | |
| `money` | Cash, price, coin lands | 0..+1 | −12 to −8 dB | 2 | |
| `impact` | Contact, fall, heavy landing | 0..+1 | −8 to −4 dB | 4 | Needs energy at 200 Hz–2 kHz; high-pass 100–150 Hz |
| `riser` | Build into a reveal | Ends 2–6 frames before its paired hit | Ramps −24 to −10 dB | 2 | Must pair with a hit; ≤ 1 chain / 30 s |
| `reveal_hit` | Key fact or answer | 0..+1 | −6 to −3 dB | 2 | |
| `drop_out` | Before a payoff | Music −12 dB or mute from −30..−6 | — | 3 | Silence is a cue |
| `sting` | Punchline's last word ends | +6..+15 | −6 to −2 dB, gap only | preset | Same asset ≤ 2 per video, ≥ 15 s apart |
| `fail` | Mishap | +10..+15 | −8 to −4 dB | 1 | With a music drop-out |
| `realization` | "Dawning" beat | +25..+50 | −12 to −8 dB | 1 | |
| `awkward` | Awkward-pause gag | +45..+75 | −14 to −10 dB | 1 | Needs 45+ frames with no voice |
| `foley` | Visible character action | 0..+1 on contact | −18 to −12 dB | per action | Not an accent |
| `ambience` | Scene start | Fade in 10–20 frames | −30 to −26 dB | — | Crossfade at scene changes |

**Presets.** Choose one per series. The limits are accents per rolling 10 s, accents per 60 s, and reaction stings per 60 s.

| Preset | Accents / 10 s | Accents / 60 s | Stings / 60 s |
|---|---|---|---|
| `explainer` (Kurzgesagt-like narrative) | 4 | 15 | 1 |
| `facts` (facts, brainrot) | 6 | 24 | 3 |
| `comedy` (character comedy, foley-led) | 3 | 12 | 4 |

Accents must be at least 15 frames apart. A cue louder than −10 dB must not peak on a spoken word. Never play the same file twice in a row for one cue type.

**Validator** (`tools/soundlib/validate_cues.py` in the homos branch; run it on every cue sheet before rendering).
- It reports ERROR and WARN lines and exits with code 1 on any ERROR.
- `--prune` drops the lowest-priority accents first (highest `priority` number, then the latest) until the density, budget and chain errors are gone. It prints every cue it drops.
- The marathon sheet currently fails `explainer`: 6 impacts against a budget of 4, and one swish file used 5 times in a row. That sheet was built before these rules.

**Choosing assets.**
- Search the library first with `search_sounds`; each result shows its peak offset and risk.
- Take the peak offset from the result. Divide it by 33.3 to get `peakOffsetFrames`.
- Skip `risk: risky` records, and `credit_required` records unless the description will carry the credit.
- Impact, sting and reveal assets with `energy_low_share` > 0.5 vanish on phones. High-pass them or pick another.

---
Not verified: Mixkit licence text, Zapsplat and Uppbeat API status, current FMA API, Sonniss 2026 licence wording, TikTok loudness, and per-file licences of the `@remotion/sfx` meme sounds. Tracks were picked from page metadata only and **have not been listened to**.
