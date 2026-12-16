# Dashboard design: Color Blocks

The dashboard's own look. Every value below is a CSS variable in [src/web/styles/tokens.css](../src/web/styles/tokens.css) or a component in [src/web/ui/](../src/web/ui/). Use those, not new values. Styles live under `src/web/styles/`: `tokens.css`, `base.css`, `app.css` (the shell), `ui/<Component>.css`, `features/<feature>.css`, all imported in order by `index.css`.

## Idea

White paper on a warm grey desk, large flat colour tiles, heavy display type, solid black buttons. Corners are only slightly rounded. Friendly and clear, with no gradients or glass.

Ink is used sparingly so the page stays calm: the outline of the main sheet, primary buttons, the active tab and the selected item. Inputs, selects and outline buttons rest on `--border-control`; lists, cards and dividers on the quieter `--border`; both turn ink only on hover or focus. Soft shadows appear only on things that float: modals, menus, toasts, the mobile nav and a hovered style frame.

## Tokens

Components use semantic tokens only. A colour value anywhere outside `tokens.css` is a lint error, with three exceptions: the two desk colours in the inline theme script of `index.html`, and the two declared data files whose colours are data, not the dashboard's look (`features/projects/branding-data.ts`, `features/styles/style-data.ts`). Every font size, radius, layer, duration and 4 px spacing value in the CSS is a token too.

The table below is generated from `tokens.css` (the comment after each token is its "Use"): after changing a token run `node scripts/design-tokens.mjs`, and `node scripts/design-tokens.mjs --check` says whether the table is current. A UI test (`styles/design-doc.test.ts`) fails when a token is missing from it.

<!-- tokens:start -->
| Token | Light | Dark | Use |
|---|---|---|---|
| **surfaces** | | | |
| `--surface-desk` | `#ecebe6` | `#121110` | behind the sheet |
| `--surface-sheet` | `#ffffff` | `#1c1b19` | the main sheet, inputs, outlined cards |
| `--surface-raised` | `#ffffff` | `#252421` | things that float: modals, menus |
| `--surface-sunken` | `#f4f3ef` | `#171614` | quiet cards, the tab track, code |
| `--surface-hover` | `rgba(17, 17, 17, 0.06)` | `rgba(237, 234, 227, 0.07)` | hover on nav rows and plain icon buttons |
| `--surface-hover-soft` | `rgba(17, 17, 17, 0.04)` | `rgba(237, 234, 227, 0.05)` | a quieter hover (the Settings group toggle) |
| `--surface-inverse` | `#111111` | `#edeae3` | selected nav item, active tab, dark chip, toast |
| `--surface-float` | `#111111` | `#2b2a27` | the floating bottom nav on phones |
| `--surface-media` | `#000000` | same | behind a video |
| `--surface-logo` | `#ffffff` | same | behind a logo or a transparent picture, in both themes |
| `--surface-comment` | `#fff8e6` | `#2f2914` | an open review comment |
| **text** | | | |
| `--text` | `#111111` | `#edeae3` | text |
| `--text-muted` | `#5c5a54` | `#a8a49a` | secondary text |
| `--text-faint` | `#696760` | `#94908a` | placeholders, "not posted"; never for body text (4.5:1 on sheet and sunken) |
| `--text-on-inverse` | `#ffffff` | `#141311` | text on --surface-inverse |
| `--text-on-inverse-muted` | `rgba(255, 255, 255, 0.7)` | `rgba(20, 19, 17, 0.7)` | secondary text on --surface-inverse |
| `--text-on-chart-tip-muted` | `rgba(255, 255, 255, 0.7)` | `rgba(20, 19, 17, 0.7)` | the date line in a chart tooltip |
| `--text-on-float` | `#ffffff` | `#edeae3` | text on the phone bottom bar |
| `--text-on-float-muted` | `rgba(255, 255, 255, 0.72)` | `rgba(237, 234, 227, 0.66)` | a phone tab that is not the current page |
| **borders** | | | |
| `--border` | `#dddbd3` | `#34332f` | lists, cards, dividers |
| `--border-strong` | `#b9b7ae` | `#4a4843` | dashed empty states, secondary outlines |
| `--border-control` | `#8f8c84` | `#76736b` | the resting edge of inputs and outline buttons (3:1) |
| `--border-ink` | `#111111` | `#d9d5cb` | the sheet, focused inputs, selection |
| `--border-faint` | `rgba(17, 17, 17, 0.1)` | `rgba(237, 234, 227, 0.1)` | the hairline around a picture |
| `--border-faint-strong` | `rgba(17, 17, 17, 0.18)` | `rgba(237, 234, 227, 0.18)` | the ring around a colour swatch |
| `--border-comment` | `#f1dfa8` | `#5a4b1c` | the edge of an open review comment |
| **the main action: ink in light, inverted in dark** | | | |
| `--accent` | `#111111` | `#edeae3` | the primary button |
| `--accent-hover` | `#2b2b2b` | `#ffffff` | the primary button, hovered |
| `--text-on-accent` | `#ffffff` | `#141311` | text on the primary button |
| **highlight: sun yellow in both themes** | | | |
| `--highlight` | `#ffe07a` | same | sun yellow: notices, the setup bar, the headline KPI, selection, the active phone tab |
| `--text-on-highlight` | `#111111` | same | text on sun yellow |
| `--text-on-highlight-muted` | `rgba(17, 17, 17, 0.7)` | same | secondary text on sun yellow |
| **tiles: flat colour blocks with no meaning** | | | |
| `--tile-lilac` | `#d8ccff` | `#3a3358` | a tile colour |
| `--tile-mint` | `#bdebd0` | `#21402f` | a tile colour |
| `--tile-sun` | `#ffe07a` | `#4a3c12` | a tile colour |
| `--tile-coral` | `#ffc9b8` | `#552d26` | a tile colour |
| `--tile-sky` | `#bfdfff` | `#1d3650` | a tile colour |
| `--tile-text` | `#111111` | `#f2efe8` | text on tiles |
| `--tile-text-muted` | `rgba(17, 17, 17, 0.62)` | `rgba(242, 239, 232, 0.7)` | secondary text on tiles |
| `--tile-rule` | `rgba(17, 17, 17, 0.14)` | `rgba(242, 239, 232, 0.16)` | a line on a tile |
| **platform brands: only for a platform logo (ui/PlatformLogo.tsx)** | | | |
| `--brand-tiktok` | `#111111` | `#f2efe8` | the TikTok logo |
| `--brand-youtube` | `#ff0000` | `#ff3b30` | the YouTube logo |
| `--brand-instagram` | `#ff0069` | `#ff4d94` | the Instagram logo |
| `--brand-facebook` | `#0866ff` | `#4d8eff` | the Facebook logo |
| **status** | | | |
| `--ok` | `#1f9d62` | `#3fb67a` | dots, solid marks |
| `--ok-text` | `#14683f` | `#6fd19c` | posted, connected, approved: text |
| `--ok-soft` | `#e7f5ee` | `#163126` | the ok chip and notice background |
| `--warn` | `#c27f00` | `#d9a03a` | in review, scheduled: dots and marks |
| `--warn-text` | `#8a5c00` | `#e9bb5c` | in review, scheduled: text |
| `--warn-soft` | `#fdf3d8` | `#352a10` | the warn chip background |
| `--warn-line` | `#a87a14` | `#9a7a2c` | a ring that must show on --warn-soft (3:1) |
| `--warn-wash` | `#fdf8ee` | `#241f12` | an open row that needs a look |
| `--danger` | `#b3261e` | `#c2392f` | destructive buttons, errors |
| `--danger-hover` | `#971f18` | `#a92f26` | the solid danger button, hovered |
| `--text-on-danger` | `#ffffff` | same | text on --danger (the solid danger button, an error toast) |
| `--danger-dot` | `#c33f2e` | `#e5584c` | the failed status dot |
| `--danger-text` | `#8f2417` | `#ff9086` | danger text: the danger button, errors, failed |
| `--danger-soft` | `#fbe6e2` | `#3b1d1a` | the danger chip and notice background |
| `--danger-line` | `#c8766d` | `#b0544b` | the danger button's edge (3:1 on the sheet) |
| `--danger-wash` | `#fdf3f1` | `#261715` | an open row that failed |
| `--info` | `#2f6fb5` | `#5a9de0` | neutral information: dots |
| `--info-text` | `#1d5b99` | `#8cc3ff` | neutral information: text |
| `--info-soft` | `#dcecff` | `#182c42` | the info chip background |
| `--claude` | `#a9502f` | `#e8896a` | the Claude mark: a Claude session wrote it, not a person |
| `--claude-soft` | `#f8e4da` | `#3d241b` | the tile behind the Claude mark |
| `--attention` | `#e0603f` | `#ef7a5c` | "changes asked" on a script |
| `--diff-insert` | `#d6f2e1` | `#1d4030` | added words in a revised script |
| `--diff-delete` | `#ffe1dc` | `#4a2420` | removed words in a revised script |
| **focus** | | | |
| `--focus` | `#4b32c3` | `#a593ff` | the keyboard focus ring (--focus-ring, 3 px) |
| `--input-focus-glow` | `0 0 0 3px rgba(17, 17, 17, 0.1)` | `0 0 0 3px rgba(237, 234, 227, 0.14)` | the soft glow of a focused input |
| **elevation** | | | |
| `--shadow-lift` | `0 10px 24px rgba(17, 17, 17, 0.1)` | `0 10px 24px rgba(0, 0, 0, 0.45)` | a hovered card |
| `--shadow-lift-strong` | `0 10px 22px rgba(17, 17, 17, 0.12)` | `0 10px 22px rgba(0, 0, 0, 0.5)` | a hovered style frame |
| `--shadow-menu` | `0 12px 28px rgba(17, 17, 17, 0.16)` | `0 12px 28px rgba(0, 0, 0, 0.55)` | menus, the chart tooltip |
| `--shadow-bar` | `0 10px 28px rgba(17, 17, 17, 0.14)` | `0 10px 28px rgba(0, 0, 0, 0.5)` | the sticky action bar |
| `--shadow-float` | `0 8px 24px rgba(17, 17, 17, 0.22)` | `0 8px 24px rgba(0, 0, 0, 0.6)` | the phone bottom bar |
| `--shadow-toast` | `0 8px 24px rgba(0, 0, 0, 0.25)` | `0 8px 24px rgba(0, 0, 0, 0.6)` | toasts |
| `--shadow-modal` | `0 24px 60px rgba(17, 17, 17, 0.28)` | `0 24px 60px rgba(0, 0, 0, 0.65), 0 0 0 1px var(--border)` | dialogs (with a ring in dark) |
| `--scrim` | `rgba(17, 17, 17, 0.4)` | `rgba(0, 0, 0, 0.62)` | behind a dialog |
| `--scrollbar` | `rgba(17, 17, 17, 0.2)` | `rgba(237, 234, 227, 0.22)` | the sidebar's thin scrollbar |
| `--mask-solid` | `#000000` | same | fades use alpha only; the colour never shows |
| `--skeleton` | `#ecebe5` | `#2a2926` | loading blocks |
| `--skeleton-shine` | `#f6f5f1` | `#33322e` | the moving shine on loading blocks |
| **charts** | | | |
| `--chart-1` | `#111111` | `#edeae3` | the one chart series |
| `--chart-tip` | `#111111` | `#edeae3` | the chart tooltip |
| `--text-on-chart-tip` | `#ffffff` | `#141311` | text in the chart tooltip |
| **icons drawn in CSS** | | | |
| `--icon-chevron` | `an SVG (data URL)` | `an SVG (data URL)` | the select's chevron (an SVG data URL) |
| **shape** | | | |
| `--r-2xl` | `16px` | same | the floating phone bar |
| `--r-xl` | `14px` | same | sheet, tiles |
| `--r-lg` | `10px` | same | cards, lists, frames |
| `--r-md` | `8px` | same | buttons, inputs |
| `--r-sm` | `6px` | same | chips, tabs |
| `--r-xs` | `4px` | same | small marks, kbd, the menu tick box |
| `--r-2xs` | `2px` | same | tiny marks: a colour bar, a diff highlight, preview blocks |
| `--r-full` | `999px` | same | the on/off switch, the only pill |
| **spacing (4 px steps)** | | | |
| `--space-1` | `4px` | same |  |
| `--space-2` | `8px` | same |  |
| `--space-3` | `12px` | same |  |
| `--space-4` | `16px` | same |  |
| `--space-5` | `20px` | same |  |
| `--space-6` | `24px` | same |  |
| `--space-8` | `32px` | same |  |
| `--space-10` | `40px` | same |  |
| **type** | | | |
| `--display` | `"Bricolage Grotesque", "DM Sans", system-ui, sans-serif` | same | display font: titles, tile names |
| `--body` | `"DM Sans", system-ui, -apple-system, "Segoe UI", sans-serif` | same | body font |
| `--mono` | `"JetBrains Mono", ui-monospace, "Cascadia Mono", monospace` | same | code, tokens, Markdown editors |
| `--fs-3xs` | `10px` | same | marks inside a 18 px badge, the sort arrow |
| `--fs-2xs` | `11px` | same | tiny labels over a picture, tile help |
| `--fs-xs` | `12px` | same | chips, captions |
| `--fs-label` | `12.5px` | same | help and error under a field, small meta |
| `--fs-sm` | `13px` | same | field labels, small buttons, secondary text |
| `--fs-ui` | `14px` | same | tabs, menus, toasts, table text |
| `--fs-md` | `14.5px` | same | buttons, a row's title |
| `--fs-base` | `15px` | same | body text |
| `--fs-read` | `16.5px` | same | long reading text: a script under review |
| `--fs-lg` | `17px` | same | a large avatar's initials |
| `--fs-xl` | `20px` | same | the brand, a card's display title |
| `--fs-heading` | `24px` | same | the first heading of a document |
| `--fs-2xl` | `26px` | same | the large display size |
| `--fs-h1` | `clamp(26px, 3.2vw, 34px)` | same | page titles |
| **controls** | | | |
| `--control-h` | `42px` | same | inputs and buttons |
| `--control-h-sm` | `36px` | same | small inputs and buttons |
| **layers** | | | |
| `--z-sticky` | `4` | same | sticky table heads, toolbars, the action bar |
| `--z-topbar` | `20` | same | the phone top bar |
| `--z-float` | `30` | same | the phone bottom bar |
| `--z-modal` | `50` | same | dialogs |
| `--z-menu` | `55` | same | a Menu opened inside a dialog sits above it |
| `--z-toast` | `60` | same | toasts |
| `--z-progress` | `70` | same | the route progress bar |
| **motion** | | | |
| `--dur-press` | `60ms` | same | a pressed button sinks |
| `--dur-fast` | `120ms` | same | hover and border fades |
| `--dur-base` | `150ms` | same | switches, tile lifts |
| `--dur-slow` | `240ms` | same | only for progress that is not feedback (the setup bar) |
| `--ease` | `ease` | same | the easing of every transition |
| **shell layout** | | | |
| `--topbar-h` | `0px` | same | what a sticky element stays below: the phone top bar On phones (≤ 860 px): `55px`. |
| `--float-bottom` | `28px` | same | where toasts float: above the phone bottom bar On phones (≤ 860 px): `92px`. |
| **derived (recomputed in each theme)** | | | |
| `--focus-ring` | `3px solid var(--focus)` | same |  |
| `--chart-grid` | `var(--border)` | same |  |
| `--chart-axis` | `var(--border-strong)` | same |  |
| `--chart-track` | `var(--surface-sunken)` | same |  |
<!-- tokens:end -->

Contrast is tested, not claimed: `styles/contrast.test.ts` reads `tokens.css` and checks every pair the dashboard draws together, in both themes, against WCAG AA: 4.5:1 for text (text, muted, faint (placeholders), status and danger text on every surface they sit on, text on every fill and tile), 3:1 for what a person must see (control edges, the focus ring, status dots, the danger button's edge, the scheduled ring, chart bars). Add a pair there when you put two tokens together in a new way. Two pairs are never drawn and are left out on purpose: the focus ring sits 1 to 2 px outside a control, on the surface around it, never on an ink fill; and no control sits on the desk.

Tile colours carry no meaning. A project keeps the colour it was given so it is easy to find. Sun yellow also marks "Soon" and notices.

## Dark theme

- **Switch.** Account → Appearance: Light, Dark or Match system (`app/ThemeProvider.tsx` keeps it; any component reads it with `useTheme()` from `lib/theme.ts`). Saved on the account (`PUT /api/auth/theme`) and mirrored in `localStorage` under `vf:theme`; Match system follows the device live. Signed in, the account is the source of truth: `app/AccountTheme.tsx` applies its value on sign-in and on load, and a change shows at once and is saved, going back with a toast if the save fails. Signed out, the browser's own value is used. The inline script in `index.html` sets `data-theme` and `color-scheme` on `<html>` and the browser's theme colour before the first paint from the mirrored value, so there is no flash, not even of the browser's own canvas (`ThemeProvider` keeps `color-scheme` in step afterwards).
- **The same design at night, not an inversion.** A near-black warm desk, a charcoal sheet with a light outline, tiles as deep tints with light text, the primary button inverted to light on dark, sun yellow kept as the highlight. No gradients, no glass. The surfaces step in order: desk, then sunken (a well, darker than the sheet, as it is in light), then the sheet, then raised (dialogs, menus); a sunken card inside a dialog still shows. Dialogs carry a thin ring in dark (part of `--shadow-modal`), since a shadow does not show on a dark scrim.
- **Sun-yellow surfaces stay light.** The setup bar, sun-yellow notices, the created-link box and the headline KPI carry `data-theme="light"` on their element in the code, so they keep the light tokens inside the dark theme and a button or text on them keeps its contrast. A new sun-yellow box does the same; nothing is listed in `tokens.css`.
- **Nested themes.** Any element can carry `data-theme="light"` or `"dark"` to show that theme inside the other; the Appearance previews do this.
- **Native controls follow.** `color-scheme` is set per theme, so scrollbars, date pickers and checkboxes match.
- **Print is always light.** The dark tokens apply on screen only; a printed page has no sidebar, bars, toasts or dialogs and plain backgrounds (`base.css`, `@media print`).
- **Forced colours** (Windows high contrast): focus is always an outline, never only a box-shadow, so it stays visible.
- **Pictures are not themed.** Logos sit on `--surface-logo` (white) in both themes; video and style frames show as they are.
- **Check every screen in both themes** before pushing. A colour added without a dark value is a bug.

## Type

| Role | Font | Notes |
|---|---|---|
| Display | Bricolage Grotesque 700 to 800 | Page titles, tile names. Tight tracking |
| Body | DM Sans 400 to 700 | Everything else. 15 px base |
| Mono | JetBrains Mono | Code, tokens, markdown editors |

Classes: `.h1`, `.h2`, `.h3`, `.muted`, `.small`, `.mono`. Sentence case everywhere.

Sizes come from the `--fs-*` scale only (10, 11, 12, 12.5, 13, 14, 14.5, 15, 16.5, 17, 20, 24, 26 px and the page title's clamp); a size between two steps takes the nearer step rather than a new raw value.

## Shape

- Radius: 16 px for the phone bottom bar and the top of a phone sheet, 14 px for the main sheet and tiles, 10 px for cards, lists and frames, 8 px for buttons and inputs, 6 px for chips and tabs, 4 and 2 px for small marks. Nothing is a full pill except the on/off switch.
- The main sheet has a 2 px ink border. Everything inside uses 1.5 px `--border` (controls `--border-control`). A surface is either outlined or filled, not both.
- Spacing is on the 4 px grid of `--space-*` where a value fits it; the in-between values (10, 14, 18, 22 px) that the layout uses stay as they are.
- Controls are 42 px tall, small ones 36 px.
- Forms are two columns at most and no wider than 760 px.

## Layout

- **One window breakpoint: 860 px** (the shell). From 861 px: a sidebar on the desk whose width scales with the window (168 to 208 px), and one outlined white sheet holding the page. The sheet's padding scales too. CSS variables cannot be used in a media query, so every file that switches at the shell writes `(max-width: 860px)` or `(min-width: 861px)`; the one other window query is the sidebar's tighter rows under 880 px of height. A dialog that is not in the page column (the video dialog, the review dialog) also switches at 860 px.
- **Container breakpoints, of the page column: 520, 640, 760 and 940 px.** Components that need room (the style editor, the palette rows, tables, the publishing tiles) respond to the width of the page column through container queries, not the window, so they behave the same on a laptop with a sidebar as on a tablet without one. Use one of these four; a new layout does not add a fifth.
- Sticky things (a table's header, the scripts toolbar) stick at `top: var(--topbar-h)`, which is 0 with the sidebar and the phone top bar's height below 860 px, so they never slide under it.
- The style editor has three layouts: menu, form and preview side by side from 940 px of column width; menu as a row above form and preview down to 640 px; one column below that. The preview is capped by the window height so Save stays visible.
- Below that: a top bar with the name and your photo (Your account), the page full width, and a floating black bar at the bottom: an icon over a label for Projects, Ideas, Tasks and Videos, then Menu. The current page sits on a sun-yellow pill; the others are `--text-on-float-muted`.
- A page is a `.page` column: a `PageHead` (title, one line of explanation, the main action on the right), then content.

## Components

### The kit: `src/web/ui/`

One component per file, named exports, a props interface, no knowledge of any feature; import from `src/web/ui` (the barrel). Its CSS is `styles/ui/<Component>.css`; the class column names the classes it renders. A UI test (`styles/css-classes.test.tsx`) fails when a stylesheet defines a class that no code writes.

Every control forwards its `ref` and passes native attributes (`id`, `disabled`, `aria-*`, handlers) to its element. Colour meaning is always the prop `tone` with the same words: `ok`, `warn`, `danger`, `info`, `ink` (and on Chip `paper`, `soft`, `line`, `sun`); shape is `variant` and `size`. A feature never draws its own `<button>`, `<input>`, `<select>` or `<textarea>` (ESLint): it uses the control below that fits.

| Component | Class | What and when |
|---|---|---|
| `Button` | `.btn` `.ghost` `.soft` `.danger` `.sm` `.block` | Every button. `variant` primary (one per view, the main action), ghost (the rest), soft (quiet, on grey), danger (destructive), danger-solid (the confirm of a destructive dialog). `pending` shows a spinner at once and ignores clicks; pair it with `useAction`. `buttonClass()` gives the look to something that is not a button |
| `LinkButton` | `a.btn` | An action that goes to another page ("New project") |
| `IconButton` | `.icon-btn` | A square button with only an icon; `label` is required. `to` makes it a link (Back), keeping every other prop (a prefetch on hover, a click handler). `pending` shows a spinner in place of the icon |
| `TextButton` | `.text-btn` | A row's title that opens it in a dialog (a video, a sound): looks like a link's title, is a button |
| `Pressable` | `.pressable` | A whole card, thumbnail, file row or count tile that is pressed: a real button with the focus ring and press feedback; the feature's class gives the look |
| `Icon` | | The few line icons the kit draws: `back`, `close`, `chevronDown`, `chevronRight`, `search`, `check`, `copy`, `more` (three dots, an icon-only More menu), `reply` |
| `Field` | `.field` `.label` `.help` `.field-error` | Label above, the control, help or an `error` below. The label points at the control with `htmlFor`: the kit control inside takes the Field's id, the help or error as its description (`aria-describedby`) and `aria-invalid` from a context (`ui/useFieldControl.ts`), so a TagsInput's × buttons never take the label's click. The error is announced (`role="alert"`). Only the first control claims the id; a Checkbox or Switch with its own label leaves it to the next one. `group` names several controls as a group instead. A plain `<input>` inside still gets the label and description, but use the kit |
| `FormError` | `.form-error` | Why a form was refused, above its button, until the next try (`role="alert"`). Sign-in, setup and invite use it with the field marked `invalid`, so a wrong password stays in view while it is typed again. Pair it with `useAction({ toastError: false })`; successes stay toasts |
| `Input`, `Textarea`, `Select` | `.input` `.textarea` `.select` `.range` | Form controls; `size="sm"`, `invalid`; `Textarea code` for Markdown and JSON; `Input type="range"` is a slider |
| `Checkbox` | `.checkbox` | A choice in a list of options. Without `label` it is bare, named by its Field |
| `Switch` | `.switch` | On/off that takes effect at once, next to the thing it switches. Without `label` it is bare, named by its Field (a style token's on/off) |
| `RadioGroup` | `.radio-group` `.radio-option` | One choice of a few, shown as options a person presses (theme previews, colour swatches, style frames). WAI-ARIA radio group: one tab stop on the checked option, arrows move and choose, Home and End, disabled options skipped. Its default look is the segmented track; `className` and `optionClassName` give a feature's look |
| `ColorInput` | `.swatch` | A colour swatch that opens the browser's picker (a palette or brand colour, which is data) |
| `FileInput` | `.sr` | The browser's file chooser, out of sight; a Button or tile calls `.click()` on it through its ref |
| `SearchInput` | `.search-input` | The search box of a list: debounced, clears with Escape or × |
| `TagsInput` | `.tag-list` `.tag` | Short tags, Enter or comma to add |
| `Tabs` | `.tabs` `.tab` / `.tabs-underline` | One choice of a few. `variant` segmented (sections, filters, toggles) or underline (sections of a detail view). Roving tabindex, arrows, Home, End. `hrefFor` makes route tabs. A grey bar gives its tabs a white track with `--track-bg`. A track too narrow for its tabs scrolls sideways and fades at the edge that has more tabs past it (`data-more`) |
| `Toolbar` | `.toolbar` | Search and filters above a long list; `end` for sort or view controls |
| `Table` | `.table` | Anything that can grow into the hundreds: sticky header (below the phone top bar), sortable columns (`sortValue`; a faint ↕ until the first sort), `main` column, card layout below 760 px of column width (`data-label` set for you). Put the row's link in the main column; `onRowClick` is a mouse shortcut and ignores clicks on links and controls inside the row. Free-text columns never use `nowrap`: give the table `table-layout: fixed` with set widths for the short columns and clamp long text with `.t-clip` (full text in `title`) |
| `List`, `ListRow` | `.list` `.list-row` | People, tokens, versions: a bordered list of rows, each a link, a button or plain, with one visible action on the right. A link row keeps the link role (the list item is a wrapper around it) |
| `Menu` | `.menu` `.menu-items` | Extra row actions under "More". The list is drawn in a portal with fixed position next to its button, so no list, card or dialog clips it (even on the last row); it opens above when there is no room below. Arrows, Home, End and a typed letter move; Escape and Tab close it back to the button; a click outside, scrolling or resizing closes it. `tone: "danger"` for a destructive item; a `disabled` item stays reachable but does nothing (`aria-disabled`). An item with `checked` is a checkbox (`menuitemcheckbox`); `keepOpen` leaves the menu open so several can be switched in a row (the Analytics Columns menu) |
| `Modal` | `.modal` | A dialog named by its heading: focus trap, Escape (top dialog only), backdrop, focus back to the opener, and the page behind does not scroll while one is open; `size` sm, md, lg, xl. Its buttons go in `footer`: Cancel, then the primary on the right, a submit tied to its form with `form={formId}`; a progress line or a destructive button sits at the footer's start (`.modal-foot-start`). `placement="sheet"` rises from the bottom edge on a phone, full width with a grab handle (the phone menu); on a wide screen it is a normal dialog |
| `Disclosure` | `.disclosure` | A part that opens under a one-line summary: a button with `aria-expanded` and the region it controls. `card` is an outlined box (a style guide, the script notes); `row` is one row of a bordered list (a platform's posts or checks). Closed, the body is not rendered. Native `<details>` stays only in `MarkdownSections`, for a person's own Markdown |
| `useConfirm` (`ConfirmProvider`) | | Our confirm dialog, in the action's words: an alert dialog described by its message. A destructive question opens with Cancel focused, so Enter never destroys; otherwise the action is focused. A second question while one is open answers the first "no" |
| `useToast` (`ToastProvider`) | `.toast` `.toast-close` | `toast("Saved")` in a polite status region; `toast(text, { tone: "danger" })` in red in its own alert region (never nested in the polite one). A failure stays until its × is pressed, or 10 s after the pointer and focus have left it |
| `Card` | `.card` `.card.outline` | Groups related content: soft (filled grey) or outline (white with a line). Never both |
| `Tile` | `.tile` `.bg-*` | A flat colour block: skills, coming-soon parts |
| `Chip` | `.chip` + `.ink` `.soft` `.line` `.ok` `.warn` `.danger` `.info` `.sun`, `.xs` | A small fact. `tone` its colour; `size="xs"` laid over a thumbnail (`variant` with the old words `dark` and `bad` still works and is deprecated) |
| `StatusChip` | `.status.tone-*` | A status as a dot and a word (tables, headers), or a filled chip. The colour never stands alone |
| `Meter`      | `.meter.tone-*` | How much is left, as a thin bar (a key's credits). `tone` colours the fill like StatusChip; it always sits next to the number it shows |
| `Avatar` | `.avatar` | A person's photo (`src`), or their initials when there is none or it fails to load. Sizes `xs` (the Made column), `sm`, `md`, `lg`, `xl` (the Account page) |
| `AppIcon` | `.app-icon` | The product's own icon beside its name (see Icon). Sizes `sm` (phone top bar), `md` (home page, sidebar), `lg` (sign-in) |
| `ClaudeAvatar` | `.claude-avatar` | Claude as an author: the Claude mark on its own tile (`--claude` on `--claude-soft`), never a person's photo. `owner` puts the photo of the person the session works for on the corner as a small round badge (not at `xs`). Sizes `xs` (before a name in idea notes and script comments), `sm`, `md` (Community posts). Use it wherever something may be written by a person or by Claude, so the two never look alike |
| `EmptyState` | `.empty` | What a list shows when empty: what the thing is and the next step |
| `Spinner` | `.spinner` | Work in progress inside a button or a short wait; not for a page |
| `Skeleton`, `SkeletonText`, `SkeletonRows`, `SkeletonGrid` | `.skeleton` | Shaped placeholders for a first load |
| `QueryState` | `.notice.danger` | Renders a `useQuery` result: skeleton, error with Try again, empty, or the data. When a refresh fails, the data stays and a line above it says it could not be refreshed |
| `NewerVersionNotice` | `.notice` | The line a form shows when a newer version of what it edits was saved meanwhile (`newer` from `useServerDraft`): the edits are kept, one button loads the newer version instead |
| `ShowMore`, `Pagination` | `.show-more` `.pagination` | Paging a loaded list by "Show N more" (the count from `useShowMore`, which starts again when the filters change); page numbers only when the server pages |
| `PlayButton` | `.play-btn` | The round play button of a sound, voiceover or voice sample in its row. One thing plays at a time in the whole dashboard (a video or `<audio>` that starts stops it); shows loading until the audio starts; only the two buttons involved re-render. `stopPlayback()` (from `ui/PlayButton.tsx`) stops whatever plays |
| `PageHead` | `.page-head` | Title (and browser tab title), one line of explanation, the main action on the right, optional Back |
| `CopyButton` | | Copies text, says "Copied" |
| `IdChip` | `.id-chip` | An id a person says out loud (Project ID, source id): a quiet mono chip with a label and a copy mark; a click copies and says "Copied". Every id shown for copying (a project's, a source's, a component's) is an `IdChip` |
| `Thumb` | `.thumb` | A video's poster frame in a list row: a 9:16 box that keeps its shape (never squeezed by a crowded table), empty without a poster; `size="lg"` (60 px) is the Videos table's main picture |
| `ScrollText` | `.scroll-text` | A long text as written (a script, a voiceover's text) in a quiet box that scrolls; `tall` in the video dialog |
| `PromptBox` | `.prompt-box` | A ready prompt for Claude: label, the prompt in a mono box, Copy prompt (or another `action`), a short note on where to paste it. Every copy-a-prompt box is one; several requests about one thing get a small segmented choice above it (`AskClaude` in features/sources, used by sources, components and the video dialog) |
| `Markdown`, `MarkdownField`, `MarkdownSections` | `.md` `.md-read` `.doc` | Long texts open formatted for reading, with Edit one click away; a long document folds into sections at its headings |

### `src/web/lib/`

`http.ts` (`request` for JSON and `sendFile` for a file's bytes, with the same errors; `uploadAsset` and `assetUrl` for the asset store several features share; `ApiError`, `errorMessage`; a 401 fires `vf:signed-out`), `query.ts` (the cache: `useQuery`, `invalidate`, `setQueryData`, `optimisticUpdate`, `prefetchQuery`, `getQueryData`, `clearQueryCache`), `hooks/` (all exported from `lib/hooks`: `useAction`, `useUrlFields` (the one way to write the URL's search params: several values in one step, and changes in a row build on each other), `useUrlState` (the same for one value), `useLocalState`, `useSessionUrlFlag` (an on/off URL value the tab remembers until it is closed, in `sessionStorage`: "Mine only" on Projects, Videos and Analytics), `useShowMore`, `useCopy`, `useDocumentTitle`, `useHotkey`, `useServerDraft` (a form's draft of server data: a refresh never overwrites unsaved edits, and `changedFields` sends only what the person changed), `useRefreshWhile` (refresh on an interval while something is under way, paused while the tab is hidden)), `format.ts` (every date, size, duration, count and word formatter; nothing else calls `toLocaleString`. Publishing times are Cairo time whatever the browser's zone: `teamInputValue` and `fromTeamInput` for the datetime field, `teamTime` to show one, "11 Dec 2026, 17:30 Cairo time"), `theme.ts` (`useTheme`), `toast.ts` (the toast channel, so hooks can report without importing `ui/`), `lazy.ts` (code splitting: `lazyModule`, `useChunksLoading`).

### Features and their public surface

Each folder in `src/web/features/` is private except its `index.ts`. Another feature, and `app/`, import only `features/<name>` (that `index.ts`); a test of the architecture (`src/web/architecture.test.ts`) fails on any other path, and on `ui/` or `lib/` importing a feature or the app. An `index.ts` exports:

- the feature's code-split modules, made with `lazyModule` from `lib/lazy.ts`: one for its route pages and the components other features show lazily (`pages/index.ts`), and a separate one only for a page or embed that must load on its own (the projects home page, the style editor, a project's Distribution tab). `app/pages.ts` and the project tabs build their pages from these;
- small components other features show inline (`StyleThumb`, `PlatformStrip`, `AskClaude`);
- labels and pure helpers others need (`languageLabel`, `usesLocalVoice`);
- the read calls and query keys another feature legitimately shares (`listProjects` and `PROJECTS_KEY`, `listVideos` and `videosKey`, `listTeam`, `listKeys`), so every endpoint is called from exactly one feature's `api.ts` and cached under one key with one shape.

It stays cheap to import: it is in the first-load chunk, so it never re-exports a large component (that is a lazy module) or a module with work at load time.

Inside a feature the files are always the same: `api.ts` (its calls and query keys), `labels.ts` (the words and tones of its enums, typed `Record<Enum, …>` from the contract: `STATUS_LABEL`, `STATUS_TONE`, or `*_WORDS` for richer entries), `hooks.ts` (a `hooks/` folder with one hook per file once they pass about 150 lines, as in analytics), `pages/`, `components/` (one component per file) and kebab-case topic files for pure helpers (`project-filter.ts`, `word-diff.ts`). Tests sit next to the file they test.

### Feature patterns

| Pattern | Where | Use |
|---|---|---|
| Projects list | `ProjectsTable` (`.projects-*`, features/projects) | The home page: one row per project with its tile colour bar, name, description and Project ID, status dot, style frame (a reserved 9:16 box), owner, language, pace, updated. Search, status, Mine only and sort live in the URL, and Mine only once turned on stays on every time the page opens until the tab is closed; the first load shows skeleton rows of the real row height; hovering a project loads its page |
| Project page | `ProjectPage` (features/projects) | Title, then status (a one-click menu, optimistic), language and the Project ID chip; the sun setup bar with a meter; route tabs (`/projects/:id/:tab`) whose code loads per tab and starts loading on hover or focus |
| Style card | `.style-card` (styles) | A style shown by its first example frame (9:16 box reserved), name and technique underneath, no box around it. Without frames: an empty box saying "No frames yet" (`.style-thumb-empty`), never a drawn stand-in, and a red line saying how many frames it still needs (`.style-card-warn`). A link, or a radio in `StylePicker`, which offers only styles with their frames |
| Editor menu | `.editor-nav` > `.side-tab` (styles) | The style editor's grouped section list; a scrolling row of pills on narrow screens. The open section is in the URL (`?section=`) |
| Detail modal | The video modal (`VideoModal` and its parts in `features/media/components`, `.video-modal`) | A record with a lot behind it opens in one screen, no long scroll: on the left a sticky preview, a short facts list (`.vm-facts`) and the file actions, with destructive actions as small red buttons at the bottom that ask first in words; on the right the status control (changes show at once and roll back on failure), the description, then underline tabs for the rest (Platforms, Script, Source, Notes). Only tabs that have content show. The open record and its tab are in the URL (`?video=…&videoTab=…`), so reload and Back work and a link opens it |
| Media library | Sounds (`features/sounds`) | A library that grows into the thousands: the kind is the route, search, filters, sort and the open item are in the URL. Sounds are searched, sorted and paged by the server (`Pagination`). Items play or open where they are listed |
| Scoped workspace | The Publishing page (`features/publishing`): `ScopeBar` (`.pub-scope`), `ViewTiles` (`.pub-tiles`) | A page that answers "what needs doing, where" picks its scope once at the top (project select, platform tabs, channel select, all in the URL: `view`, `project`, `platform`, `channel_id`; old `?tab=` links still land) and shows count tiles that double as the view switcher (pressed buttons); the active tile is ink, a tile with work waiting (to review, failed) has a coloured number. Every list below follows the scope, so a person never filters the same thing twice. The lists refresh every 10 s only while a post is due or uploading, and never while the tab is hidden |
| Where it is posted | `PlatformStrip`, `PlatformCell`, `PlatformsPanel`, `PlatformLegend` (`features/publishing`; other features take `PlatformStrip`, `PlatformsPanel` and `PlatformLegend` from its `index.ts`) | One look for per-platform state everywhere. Lists show four marks in a fixed order (YT, TT, IG, FB): green with ✓ posted, amber ◷ scheduled, amber ↑ uploading, red ! failed, grey outline not posted; `PlatformLegend` under the list shows the same five marks and words. The publishing grid has one column per platform (`PlatformCell`). A video's Platforms tab has one collapsible row per platform with its channels, links, check verdict and actions; rows start closed; the one-line summary says what each needs. Never show a status the platforms do not back: Published is a derived state, not a button, and "Uploading" shows only when the server says the upload started |
| Outward actions | `ChannelPostRow`, `ReviewModal`, `AccountActions` (publishing) | Anything that posts to a platform or cuts a channel off asks first in our dialog, naming the video, the channel and what happens ("It goes live on the channel"). The row's button shows its spinner in place and the row's other buttons wait, so a double click never posts twice. In the send dialog each channel is **Post now** (the default, asked first in words) or **Schedule** (a date and time); scheduling more than 5 minutes ahead needs no question: it can still be cancelled. A failed post shows its reason in plain words and what to do (`PublishError`, from `shared/domain/publish-errors.ts`), the platform's own message under "Technical details" with a copy button, and **Try again now** posts at once with the same settings. Every schedule time is picked and shown in Cairo time, and says so ("Cairo time (Egypt)" beside the field, "Scheduled for 11 Dec 2026, 17:30 Cairo time"); a posted row shows the exact Cairo time on hover. A TikTok channel also shows TikTok's own settings under its time (`TikTokPostOptions`): the account it posts as, who can see it (no default), Comment, Duet and Stitch off until ticked, and commercial content; TikTok's terms sit beside the button |
| Analytics dashboard | `features/analytics` (`.an-*`) | The pattern for a numbers page: one grey filter bar (a Mine only switch that keeps the whole page to the projects you own and stays on until the tab is closed, selects with a small label above, a search, Clear filters) whose values live in the URL so a view can be shared; a row of KPI cards (`.an-kpi-headline` in sun yellow for the headline number, which keeps the light tokens in dark; a green/red arrow for change against the previous period); outlined cards for a chart and a breakdown, each with its own small segmented `Tabs` in the card head; then the full `Table` with sortable headers (sort in the URL), a Columns `Menu` with checkable items (kept in `localStorage`), Export CSV (built in the browser from the filtered, sorted rows and the chosen columns) and `ShowMore` paging. Charts are one series in `--chart-1`, bars with 4 px rounded tops, dashed recessive grid (`--chart-grid`), a tooltip in `--chart-tip` on hover and arrow keys; every chart colour is a token, so they follow the theme |
| Guided start | Start here (`features/guide`, `.guide-*`, `.cue-*`) | Teaching a whole path, one step at a time: a row of numbered square marks on a track that fills to the next step (done marks are ink with a tick, the next one sun yellow, one that waits on the team dashed), any step opens from it and the open step is in the URL (`?step=`). The step itself is an outlined panel: the guide's character on a tile of the step's colour (sticky beside the text on a wide column, above it on a narrow one), a kicker ("Step 3 of 8 · Next"), the title, what the character says as a speech bubble whose tail points at it (green once done, amber while it waits), the how-to as a short numbered list, the step's own action (a page to open or a `PromptBox` that already carries the ids), a tip under a rule, and Back and Next naming the steps. Steps tick themselves off from real data, never from a button the person presses. A sun-yellow card on the home page (light in both themes) shows the progress and the next step until the path is done |
| Check rows | `PlatformChecks` (`features/publishing`, `.prows`, each row a `Disclosure` `row` with class `prow`) | One collapsible row per platform: dot, name, one-line summary, verdict chip. Every row starts closed, so the list stays short; the summary line and the colour say which need a person, and those sort first |

## Loading and feedback

The dashboard must feel instant: a visited page shows its content in under 100 ms, a first visit shows a skeleton at once, and every click shows a response within 100 ms.

- **Cached files.** The site's JS and CSS are named by their content and served with `Cache-Control: immutable` (`public/_headers`), so a return visit downloads nothing but `index.html`. A missing file under `/assets/` answers an uncached 404 (`src/worker/platform/static-files.ts`), so an old or not-yet-live file never gets kept as HTML. A tab left open across a deploy then reloads itself once when it opens a page whose file is gone (`reloadOnceForNewVersion` in `src/web/lib/lazy.ts`, called from `app/RouteBoundary.tsx`); if it already did so in the last minute, the page shows the message and its Reload button instead, so it can never loop. Background preloads never reload the tab.
- **Cached pages.** Read data with `useQuery(key, fetcher)` (key = the API path). A page visited before shows its last data at once and refreshes behind it; data younger than 5 s is not fetched again on mount, so a row hovered (prefetched) and then clicked loads once; two components asking for the same key share one request; mounted queries refresh when the window regains focus. Only the latest request for a key may write it: an older, slower answer, or a GET that started before a save, is dropped. After a save, `invalidate(prefix)` or put the returned record in with `setQueryData`. The cache keeps the 300 most recently used keys and empties on sign-out, on any 401 and when another person signs in.
- **Skeleton, not spinner, for content.** A first load shows a skeleton shaped like what is coming (`SkeletonRows` for lists and tables, `SkeletonGrid` for cards, `SkeletonText` for documents), through `QueryState`. A spinner is only for a button or a short wait inside a dialog. Data already on screen never goes back to a skeleton while it refreshes.
- **Pending buttons.** Every button that starts work is a `Button` with `pending` from `useAction`: the spinner shows at once, a double click runs the work once, focus stays, a failure is toasted with the server's message and a success with a short confirmation when it is not obvious on screen.
- **Optimistic updates** for toggles, status changes and archive: `optimisticUpdate(key, apply, save, undo)` shows the change at once; if the save fails, `undo` takes back only that change from the data as it is by then (put one field back, re-insert one item), so another change made meanwhile stays, and the key is refetched. Without `undo` the old data comes back only if nothing else wrote the key since.
- **Navigation.** Once the first page has painted, every page's code loads one module per idle moment (not when the person saves data or is on 2G), and any in-app link starts loading its page's code when it is pointed at, focused or touched (`app/preload.ts`, one listener for the whole document). So a click usually finds the code ready. If a page still waits for it, the old page stays on screen and a thin bar shows at the top after 80 ms; a background preload never shows the bar; the sidebar never reloads. A new page starts at the top; Back and Forward return to where you were, until the person scrolls, presses a key or touches the scrollbar. A page that fails shows the error in the sheet with Try again (or Reload, when the dashboard was updated since the tab was opened).
- **Search waits for a pause** (`SearchInput`, 200 ms) and lists that can pass a few hundred rows page with `ShowMore` (`Pagination` when the server pages) or mount a screenful at a time (the image grid).
- **Press feedback.** Buttons, icon buttons, pressable cards and rows, tabs, radio options, menu items and list rows sink or darken on `:active` at once (60 ms, `--dur-press`); no feedback to a press or hover takes longer than 150 ms. Switched off with reduced motion.

## Review lists

The Scripts tab is the pattern for anything a person reviews in bulk: one readable column (max 820 px) of full items, not a table of titles. Each card carries its status as a coloured left edge, the text at 16.5 px, its comments inline, and its actions at the bottom. Keyboard keys move and decide (J, K, A, R, C, E), with a hint line under the filter. A decision shows at once and is put back, with a toast, if the server refuses. An item whose status changes stays in view until the filter is changed, and the view moves to the next one. The filter is in the URL.

## Wording

`/` is always the public home page, signed in or not; the dashboard starts at `/projects` (the Projects list), where signing in, the brand mark, the Projects nav item and any unknown address lead. The home page (`features/auth/pages/HomePage.tsx`, direction A "Studio sheet", styles at the end of `styles/features/auth.css`): a top bar with section links and Sign in (Open dashboard when signed in); the hero (headline, Request access, the platforms with their own logos, a drawn dashboard with a script under review, Claude's reply and the video's four channels with their status, with two floating notes; no style frames in the hero); the styles band (the starter styles, a drawn Styles page with their cover frames, and a slowly moving strip of all their real frames that pauses on hover); six feature cards with an icon on a tile (Ideas, Scripts, Styles, Libraries, Claude through MCP, Scheduling); four steps on tiles (Set up, Make, Review, Publish); publishing with a drawn week of posts and the "Posting to TikTok" note; an ink call to action; Privacy and Terms in the footer. The pictures are real: the example frames of the starter styles (`seed/styles/<slug>/examples/*.jpg`), copied to `public/home/<slug>-0N.jpg` so a signed-out visitor loads them; replace them there when a style's frames change. Around them are drawings of the dashboard's own screens (`components/HomeMocks.tsx`), made of tokens. Platforms always show their own logo (`ui/PlatformLogo.tsx`, Simple Icons paths, CC0) in their `--brand-*` token, never letters. Motion: the notes float, the strip moves, sections rise in as they scroll in (scroll-driven animation where supported) and section links scroll smoothly; all of it stops under reduced motion. Signed out, `/login` and every address other than `/` show sign-in. The policies (`public/privacy.html`, `public/terms.html`) share `public/legal.css`, which mirrors the tokens as static values (they load without the app). Platform reviews (TikTok's app audit, Google's consent screen) need these pages. Keep them true to the product: never add numbers, logos or quotes we do not have.

Plain, short, specific. Buttons say what happens ("Save as version 3", "Add and get invite link"). A confirmation says the consequence. Unfinished parts are labelled "Coming soon" and say that nothing on them works yet.

## Motion

Cue, the start guide's character (`features/guide/components/GuideCharacter.tsx`: a sun-yellow clapperboard with the icon's play mark on its belly, drawn with tokens and kept in the light theme in both themes), moves on its own: it bobs, blinks, hops into each new pose, waves, snaps its clapper, and throws confetti when a step is done. Every loop is slow and small, and all of it stops under reduced motion (`styles/features/guide.css`). Tiles and style frames lift two pixels on hover; borders and backgrounds fade in 120 ms (`--dur-fast`); pressed buttons sink one pixel. All of it is switched off when the system asks for reduced motion, by one rule in `base.css` that lists every lift and press (add a new one there), except spinners and the route progress bar, which are the only sign that work is happening (the bar stops moving and stays visible).

## Icon

One icon everywhere: `brand/app-icon.svg`, three fanned video cards with a play mark on a sun tile. `public/favicon.svg` is an exact copy (a test compares them); `favicon.ico` and `apple-touch-icon.png` are made from `brand/app-icon-1024.png`, the file to upload to TikTok, Meta and Google. On a page, use `AppIcon` (`src/web/ui`) next to the product's name: the home page, sign-in, the sidebar and the phone top bar show it, and the policies show the same file. TikTok refused the app in December 2026 because these differed, so change all of them together, the platforms' app pages included.

## Interaction rules

These come from a usability review against Nielsen's heuristics and the common UX laws. Keep to them when adding pages.

- **Confirm in our own dialog, in the action's words.** Use `useConfirm()` from `src/web/ui`, never the browser's confirm box. The title and the button both name the action ("Archive project"), and the body says the consequence.
- **Destructive actions sit at the end of the page**, in a `.quiet-zone`, not in the page header next to the main action.
- **One visible action per row.** Extra row actions go in a `Menu` under "More".
- **Switch things on and off where they are listed.** A skill's on/off switch is in the list, so pausing one does not need a trip into its page.
- **The next step stays in reach.** A long form ends in a sticky `.action-bar` that also says what is still missing.
- **Unfinished parts are grouped and labelled**, under "Coming soon" in the sidebar and with a "Soon" tag on a tab, so nobody clicks into a dead end by surprise.
- **Status sits next to the thing it describes.** A project's status and language are under its title, not across the page.
- **Every page sets the browser tab title** through `PageHead`.
- **Saving has a shortcut** in the style editor: Ctrl+S or ⌘S.
- **Work that happens in Claude starts from a ready prompt.** New style and Edit with Claude open a dialog with short steps, one text box and a prompt to copy that already carries the ids Claude needs.
- **The sidebar is grouped by what a person is doing.** What is being made (Projects, Ideas, Tasks, Videos), the Library it is made from (Styles, Sounds), the Workspace (Publishing, Accounts…), Settings (Configuration, Skills, Claude, Team), then Coming soon.
- **Settings folds away.** It is a collapsible group (`app/NavGroup.tsx`, `.nav-toggle`): closed by default, remembers being left open, and always open while you are on one of its pages.
- **The sidebar never cuts links off.** The brand stays at the top and the account card at the bottom; the links between them (`.side-links`) scroll on their own when the window is too short, with a soft fade at the bottom edge, and the current page's link is scrolled into view. Voiceovers and Sources have no sidebar link: they live only in each project's Voiceovers and Sources tabs (the old `/voiceovers` and `/sources` addresses go to Projects). On windows under 880 px tall the rows get tighter so the menu usually fits without scrolling. On phones the bottom bar is the sidebar's first group (Projects, Ideas, Tasks, Videos; a creator's is Start here, Projects, Videos) and Menu. Menu opens a sheet from the bottom edge (`Modal` with `placement="sheet"`, app/PhoneMenu.tsx): your account card on top, then Library, Workspace and Settings as four-across icon tiles, all made from `NAV` in app/nav.ts, so a page added to the sidebar appears on phones without more work. Each nav link names its icon in `nav.ts`; the sidebar itself stays text only. Picking a page or changing page closes the sheet, and Menu shows as active on every page it lists and on Your account. The old `/more` address shows the same menu as a page. Tasks (`features/tasks/`) is the pattern for a light work list: sections with a small heading and count, quiet rows whose More menu shows on hover (always on touch screens), a quick-add box, and a two-column sheet dialog (main text on the left, properties as vertical choices on a sunken side panel). A link can carry a small red count (`.nav-count`, `NavItem`'s `count`): Tasks shows how many open tasks are assigned to you, in the sidebar and as a badge on the phone bar's Tasks icon.
- **Secrets are shown once.** An API key is typed into a password field and afterwards shown only as its last four characters, next to the projects that use it.
- **Anything with audio or video plays where it is listed.** A row has its own play button; the full player is in the row's dialog.
- **Anything Claude can do for a person has a "with Claude" button next to the form.** It opens a dialog with a ready prompt that already carries the ids, and a copy button. The form stays for people who want it.
- **Ids a person has to say out loud are shown as a copy chip**, not buried in a URL.
- **No all-caps labels**, and no label that only decorates.
