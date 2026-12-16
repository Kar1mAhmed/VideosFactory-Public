## The idea

A story is told as if it were a live sports broadcast. The narrator is the commentator, and what he says becomes real TV graphics: a scorebug, name straps, score chips, stamps. Under the graphics is a clean, warm, flat-vector cartoon with rounded characters.

## Frame layout (1080 by 1920)

| Zone | y range | Content |
|---|---|---|
| Scorebug | 292 to 356 | LIVE tag, event name, one live value |
| Headline | 390 to about 760 | up to four short lines at 112 px |
| Graphics | 560 to 1240 | lower-third, chips, labels, stamp, bubble |
| Action | 900 to 1920 | characters, props, ground |

Readable words on props stay above y 1248.

## How things are drawn

- Flat fills only. No outlines, no gradients on objects (the sky is the one gradient, `#FFE9C2` to `#FFD59A`), no texture, no glow.
- Round everything: round line caps and joins, rounded rectangles, circles for bushes and tree crowns.
- Shadows are flat and navy at 12% opacity with no blur: a 14 px downward offset on shadowed props, an ellipse 260 wide and 36 high under each standing character, and an 8 to 10 px hard offset under scorebug boxes and chips.
- Far-side limbs use the near-side colour darkened to 86%.
- Scenery is three parallax depths: pale trees at 0.3 speed, fence at 1, foreground bushes at 1.25.

## The broadcast graphics

- **Scorebug**, always on from frame 2: a red LIVE box with a pulsing white dot joined to a navy box with the event name, radius 14; on the right a white box with one value in navy that ticks on spoken words (MILE 00 to 26, FINISH, RUNNERS 32 to 14). JetBrains Mono 40 px.
- **Lower-third**: an 18 px red bar, a navy strap with the name in white mono 800 at 44 px, and an optional second strap in blue at 40 px. It wipes in from the left in 9 frames. One per character introduction.
- **Chip**: a pill with white mono text on navy or red, used for counters and short facts such as "BY CAR: 11 MI".
- **Stamp**: red text in a 10 px red border, radius 18, rotated -12 degrees.

## Typical shots

Start line with the hook headline; crowd or stadium establishing shot; sweating close-up with a prop meter; side-on tracking shot of runners with scrolling scenery; character introduction with a lower-third; gag close-up on props; counter or grid shot for a statistic; payoff with confetti and a still hold.

## Never

- No black, no outlines around shapes, no gradients or textures on objects.
- No blurred or soft shadows.
- No text under 40 px, and no headline covered by a prop or flash.
- No more than one red accent word per headline.
