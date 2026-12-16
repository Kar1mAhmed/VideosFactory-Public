---
name: Social branding
description: Read when a project needs its social media identity, during project setup or when a person asks: the channel name viewers see, handles, bio and channel description, the logo, profile picture and banners, and how to save all of it to the project's Branding tab.
order: 50
---

A channel is found and remembered by its name and its profile picture long before anyone watches a full video. This skill is how to make that identity with a person and save it on the project's **Branding** tab. The person decides every step; you bring options, reasons and finished files.

Where things live: the branding is part of the project (`update_project` with `branding`, files with `add_branding_file`), and every change is kept in the project's history. The project name is the team's internal name; the **channel name** is what viewers see, and the two may differ. Once a channel name is set, every video uses it wherever it names the channel.

## The order

1. **Read the project first** (`get_project`): concept, audience, tone, language, recurring topics, the style, and whatever branding is already filled. Never ask again for what is there.
2. **Name.** Propose three to five names, each with a one-line reason and a matching handle. Let the person pick or mix. Save the pick at once (`branding.channelName`), and the rejected names in `branding.notes` so nobody proposes them again.
3. **Handles.** One handle for every platform if possible. Give the person the links to check each one (the Branding tab has an Open button per platform); never claim a handle is free unless you checked it. Save the handles; record the taken ones and the fallback in the notes.
4. **Words.** Write a short bio and the long channel description, and a tagline if the banner needs one. Save them.
5. **Logo directions.** Propose three to five directions in words first: the idea, the colours and the type. When the person picks one, draw it in a page they can compare (two or three colourways, each with a small circle preview at profile-picture size). Then the font: show the same design in a few fonts. Expect the person to change their mind; draw again rather than argue.
6. **Final files.** Export the files at the platform sizes below, check each one by looking at it, then add each with `add_branding_file` (one call per file, it returns an upload command). Save the logo idea, the colours and the fonts too, so the next person can extend the brand.
7. Finish with `get_project` and tell the person what is set and what is theirs to do, usually: create the accounts, upload the profile picture and banner, paste the bio.

Do not create accounts, sign in, or post anything on the platforms. The person does that.

## The name

- It is in the channel's language and sounds like the audience talks. A good name is short (one to three words), easy to say out loud, easy to spell after hearing it once, and says what the viewer gets or makes them curious.
- Patterns that work: a question the channel answers ("عايشين إزاي؟"), the promise ("بالجنيه المصري"), the world it opens ("عالم تاني خالص"), a word the audience already uses, a narrator character.
- Avoid: names of real brands or people, a name that only works with the first video's topic, a name that is the project's internal working title by default, hard-to-type spellings, numbers that read ambiguously.
- Arabic and other non-Latin names need a Latin handle. Offer a transliteration people would actually type (`3ayshin.ezay`, `alathrya.gdan`) and one English fallback.

## Handles

- Lower case, no spaces. TikTok and Instagram allow letters, numbers, dots and underscores; YouTube handles allow dots, dashes and underscores but are checked separately; X allows letters, numbers and underscores only, up to 15 characters. When one platform refuses a dot, use the same handle without it there and note it.
- Prefer the same handle everywhere over a "better" one on a single platform.

## Words

- **Bio:** TikTok shows 80 characters, Instagram 150, X 160. Write it to fit 80 if it is used everywhere. Say what the channel shows and why it is worth following, in the channel's voice. No hashtags, no "follow for more" unless the project instructions ask for calls to action.
- **Channel description** (YouTube, Facebook): two to four short lines: what every video is, what makes it different, how often it posts. Same voice, same rules as the project instructions (if the project bans calls to action, so does the description).
- **Tagline:** one line, for the banner. It can be the bio's first sentence.

## Logo and profile picture

- The profile picture is a circle of about 48 px in a feed. Whatever is in it must read at that size: one word or one symbol, high contrast, no thin strokes, nothing touching the edge of the circle. Check it by drawing it as a small circle next to the large version.
- Tie the look to the project's style (its colours, its texture, its type) so a video and the profile feel like one channel. A style with a print or paper texture should get the same texture in the logo.
- Text in the logo: use a font with real weight and character in the channel's script (for Arabic: Lalezar, Rakkas, Cairo Black, Reem Kufi, Changa and others on Google Fonts, all under the Open Font License). Check that every word is shaped correctly: some display fonts join or stack letters in ways that change how a word reads; point it out and let the person decide.
- Fonts come from a free, licensed source (Google Fonts), and the font names go in `branding.fonts`. Write the hex colours in `branding.colors` with their role.
- Keep the source file (HTML/SVG, or the design file) with the project's other files and say where in the notes, so the logo can be re-exported later.

## Sizes and safe areas

| File | Size | Keep in mind |
| --- | --- | --- |
| Profile picture | 1080×1080 | Shown as a circle everywhere; keep the mark inside the circle. |
| YouTube banner | 2560×1440 | Only the middle 1546×423 shows on every device; all text and the logo go inside it. |
| Facebook cover | 1640×624 | Phones crop the sides; keep the middle clear. |
| X header | 1500×500 | The profile picture covers the lower left. |

Export PNG (or SVG for a flat logo). Rendering a page with a headless browser at the exact size works well: `msedge --headless=new --window-size=1080,1080 --screenshot=out.png <url>` (or Chrome), with the fonts loaded locally. A headless screenshot can finish after the command returns; wait for the file before using it.

## Saving it

- `update_project` with `branding`: `channelName`, `tagline`, `bio`, `description`, `handles` (per platform, without the @), `logoConcept`, `colors`, `fonts`, `notes`. Only the keys you pass change; give a `note`.
- `add_branding_file` with `kind` (`logo`, `avatar`, `banner`, `other`) and a `label` that names the platform and size, then run the returned curl command. `get_branding_file` shows you a saved file; `remove_branding_file` removes one the person replaced.
- When something is already filled, show the new version next to the old and save only after a yes.
