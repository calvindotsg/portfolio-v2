# Plan 050: A palette built from the sunrise photo for the redesign, with one still texture

> **Executor instructions**: Follow this plan step by step. Run every verification command
> and confirm the expected result before moving to the next step. If anything in the "STOP
> conditions" section occurs, stop and report. Do not improvise. Your reviewer maintains
> `plans/README.md`, so do not edit it. This repository overrides the upstream instruction to
> update your own status row.
>
> **Drift check (run first)**:
>
> ```sh
> git diff --stat 354c5da..HEAD -- \
>   src/layouts/BasicLayout.astro src/components/IntroCard.astro src/components/Pulse.astro \
>   src/components/EventsLink.astro src/content/design.ts src/lib/brand-mark.ts \
>   src/lib/palette.ts DESIGN.md design_tokens.json public/preview.jpg CLAUDE.md
> ```
>
> If any of those files changed since `354c5da`, compare the "Current state" excerpts below
> with the live code before you go on. **A mismatch is a STOP condition**, except a change made
> by one of the redesign's own PRs (see "Depends on"): those are expected, and this plan is
> written against the redesign's pages.

## Status

- **Priority**: P3
- **Effort**: M
- **Risk**: MEDIUM. Every colour token changes value in both themes and six role tokens are
  added; keyboard focus gets one shared drawing; one still, decorative SVG is added. No layout
  or data changes: the layout is the redesign proposal's.
- **Depends on**: the redesign plan kept outside this repository
  (`~/.claude/plans/design-orchestration.md`; its page is the "Design Orchestration Plan"
  Artifact, version `1797190395-36ea`). That proposal decides what is on each page; this plan
  only colours it. It is PR 5 ("token changes") of that plan's section 7, and step 5 needs the
  proposal's home page (its who block) to exist.
- **Category**: direction
- **Planned at**: commit `354c5da`, 2026-12-14

## What only the maintainer can give (read before anything else)

Nothing. He was asked two questions and answered both on 14 Dec 2026 at 07:07 SGT (orchestrator
transcript, record `d057e112`):

1. On the direction: "you decide. consider using this to rethink my calvin.sg redesign site
   color palette. consider related best practices first".
2. On the texture library: "you decide, weigh based on best practices and how you need,
   effectiveness, efficiency/performance, …"

At 07:33:47 he added (record `ad15ce9f`): "you should have used the latest calvin.sg redesign
proposal … you do not have to keep any colors from the current color palette and you are free
to build color palette for the redesign from scratch (this is the second time i am saying
this)."

So this plan now builds the whole palette from scratch, for the redesign proposal's pages, and
keeps no colour of today's by default. The decisions and their runners-up are in "Decisions".
No secret, account or purchase is needed. The mockups of the proposal's pages in this palette
are on the canvas "calvin.sg redesign: the sunrise palette"
(`https://claude.ai/artifact/QEDoRRhzeDGPJ4EqGC4cEV`).

## Why this matters

The site's brand mark is already a sunrise over a bar, and the bar fills as the year's two
goals progress (`src/lib/brand-mark.ts`). The rest of the page is drawn in cool, neutral greys
that say nothing about it.

The maintainer's photo of a sunrise on the east coast of Taiwan gives the page a ground and a
sky that agree with the mark. It was taken on 13 Nov 2026 at 06:19, on Day 7 of his
round-island ride. He posted another frame of the same dawn on 28 Nov, tagged at the Tropic of
Cancer seaside, with "It's 6am on a weekend, do you?" over a checklist of a gym hour, a long
run, a ride and sleeping in. His caption asked "what gets you out of your bed to simply show
up". That is the story the page should carry: every 6 am he shows up moves the bar under the
mark.

When this plan lands:

- every colour on the redesign's pages is a step on one of five scales measured from the photo:
  rock for ground, edges and ink; sun for the brand mark and links; sky, a red from the sun's
  glow, and a sea green for the three sports;
- keyboard focus gets one ring, in sky-11, on every control;
- a faint, still field of cloud ripples sits behind the home page's who block from `md` up.

The brand mark keeps its shape and its rule (one ink, never recoloured by itself). Its ink is a
new value, sun-11 in light and sun-9 in dark. The finisher patches' own colours are content and
do not change.

**The photo itself is never published.** Private people are in it, so no crop, asset or pattern
in this repository may trace a person. Only measured colours and spacings are taken from it.

## Best practice, read first

Each source was read on 14 Dec 2026. What this plan takes from it:

| Source | What it says | What this plan does with it |
|---|---|---|
| [WCAG 2.2, SC 1.4.3 Contrast (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) | Text needs 4.5:1, large text 3:1. Ratios are not rounded: 4.499:1 does not meet 4.5:1. Logotypes are exempt. | Every text pair below is measured unrounded and held at 4.5:1, small text included. |
| [WCAG 2.2, SC 1.4.11 Non-text Contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) | 3:1 for what identifies a control and its state, and for graphics needed to understand content, focus indicators included. | The focus ring, control borders and data marks are held at 3:1. |
| [WCAG 2.2, SC 1.4.6 Contrast (Enhanced)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-enhanced.html) | AAA: 7:1, large text 4.5:1. | A stretch goal, not a floor. Body ink reaches it in both themes (17.42:1 light, 16.87:1 dark on the ground). |
| [WCAG 2.2, SC 2.4.13 Focus Appearance](https://www.w3.org/WAI/WCAG22/Understanding/focus-appearance.html) | AAA: a ring at least as large as a 2px perimeter, with 3:1 between the same pixels focused and unfocused. | The new ring is 2px, sky-11 against the card: 6.89:1 light, 9.84:1 dark. |
| [APCA in a Nutshell](https://git.apcacontrast.com/documentation/APCA_in_a_Nutshell) | Lc 90 preferred for body text, 75 the floor for body columns, 60 for other content text, 15 for non-text. It is the candidate method for WCAG 3, not part of WCAG 2. | A cross-check only, beside each WCAG figure. It finds one thing WCAG does not: see "What the cross-check found". |
| [MDN, `oklch()`](https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/oklch) and [caniuse](https://caniuse.com/mdn-css_types_color_oklch) | Baseline since May 2023; 95.32% of global use (November 2026). | Values are **authored** in OKLCH, so lightness steps are even to the eye, and **shipped as hex**. See "Decisions". |
| [MDN, `prefers-color-scheme`](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-color-scheme) | Follows the reader's system setting. | Already honoured: the inline script in `src/layouts/BasicLayout.astro` (line 249) reads it before first paint. Unchanged. |
| [MDN, `forced-colors`](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/forced-colors) | Author colours on `color`, `background-color`, `border-color` and `outline-color` are dropped; system colours (`Canvas`, `CanvasText`, `LinkText`, `Highlight`) take over. Make small tweaks only. | Six components already carry `forced-colors` blocks. The texture is hidden there; the ring keeps its width and takes the system colour. |
| [Radix Colors, understanding the scale](https://www.radix-ui.com/colors/docs/palette-composition/understanding-the-scale) | Twelve steps by job: 1–2 backgrounds, 3–5 component fills, 6–8 borders (8 also focus rings), 9–10 solid fills, 11–12 text. Dark uses its own scale, not an inversion. | A pattern, not a dependency: each token below names its job, and dark values are chosen, not flipped. |
| `DESIGN.md`, Colors and its Don'ts | One token per role, defined once per theme. Never hardcode a hex. Dark is not light inverted. The brand mark is never recoloured. | Every change is a token value, plus six new role tokens. |

Material Design 3's colour pages did not render without script on the day, so they are not
cited.

## The palette, built from scratch

He asked twice for a palette built from scratch, keeping nothing from today's by default: 07:07:45 (record `d057e112`, "rethink my calvin.sg redesign site color palette") and 07:33:47 (record `ad15ce9f`, "you do not have to keep any colors from the current color palette"). This section replaces the first draft, which kept the brand red and the sport colours.

**Five scales of twelve steps, one set per theme**, authored in OKLCH (Radix's pattern: 1–2 grounds, 3–5 fills, 6–8 borders, 9–10 solid, 11–12 text; dark is its own set). Each comes from a measured part of the photo:

| Scale | From the photo | Hue, light | Hue, dark | Wears |
|---|---|---|---|---|
| rock | the shore before light, warm and almost grey | 68 | 62 | grounds, borders, ink |
| sun | the sun at the horizon (#FEB555, L 0.82, hue 71) | 62 | 66 | the brand mark, links' underline, the accent, the portrait block |
| sky | the blue above it (median hue 261) | 258 | 258 | running, the focus ring |
| ride | the red edge of the sun's glow | 38 | 40 | cycling |
| sea | the water under the horizon, turned green so it parts from the sky | 168 | 165 | swimming |

Steps outside sRGB had their chroma lowered at the same lightness and hue, by bisection (`pal3.py`, the planning session's scratch folder).

### Every token

**No value from today's palette is kept**: the script compares each new value with every value in today's two token blocks and finds no match. The brand mark keeps its shape and its rule (one ink, never recoloured by itself); its ink is a new value.

| Token | Job | Light | Light OKLCH | Dark | Dark OKLCH | Today light / dark |
|---|---|---|---|---|---|---|
| `--background` | the page ground | `#FDFBF8` (rock-1) | oklch(0.988 0.004 68) | `#100E0C` (rock-1) | oklch(0.165 0.005 62) | `#FAFAFA` / `#111111` |
| `--card-background` | a card's plate | `#F9F5F2` (rock-2) | oklch(0.972 0.006 68) | `#171412` (rock-2) | oklch(0.195 0.006 62) | `#F5F5F5` / `#171717` |
| `--card-border` | the plate's edge, and the ripple's stroke | `#DCD6D0` (rock-6) | oklch(0.880 0.011 68) | `#332E2A` (rock-6) | oklch(0.305 0.010 62) | `#E5E5E5` / `#2C2C2C` |
| `--text` | body ink | `#1A1612` (rock-12) | oklch(0.205 0.010 68) | `#F4EFEB` (rock-12) | oklch(0.955 0.008 62) | `#0B0B0B` / `#FAFAFA` |
| `--muted` | the muted line (new: replaces ink at an opacity) | `#5F5A54` (rock-11) | oklch(0.470 0.012 68) | `#CCC6C1` (rock-11) | oklch(0.830 0.010 62) | new |
| `--track` | the empty part of a bar | `#EBE6E1` (rock-4) | oklch(0.928 0.009 68) | `#25211E` (rock-4) | oklch(0.250 0.008 62) | new |
| `--patch-hairline` | the 1px ring outside a patch (new) | `#B7B0A8` (rock-8) | oklch(0.760 0.013 68) | `#554E49` (rock-8) | oklch(0.430 0.012 62) | new |
| `--accent` | links' underline, hover and press, control borders | `#985602` (sun-11) | oklch(0.520 0.119 62) | `#FFBF7F` (sun-11) | oklch(0.850 0.109 66) | `#A82334` / `#F9CDD3` |
| `--shadow` | the portrait's offset block | `#FFA753` (sun-9) | oklch(0.800 0.143 62) | `#FFB15E` (sun-9) | oklch(0.820 0.134 66) | `#A82334` / `#F3A3AA` |
| `--brand-ink` | the brand mark's ink | `#985602` (sun-11) | oklch(0.520 0.119 62) | `#FFB15E` (sun-9) | oklch(0.820 0.134 66) | `#A82334` / `#F3A3AA` |
| `--focus-ring` | keyboard focus (new) | `#2B5591` (sky-11) | oklch(0.450 0.110 258) | `#A0C0EE` (sky-11) | oklch(0.800 0.075 258) | new |
| `--progress-fill` | the brand mark's bar fill | `#985602` (sun-11) | oklch(0.520 0.119 62) | `#FFB15E` (sun-9) | oklch(0.820 0.134 66) | `#A82334` / `#F9CDD3` |
| `--progress-track` | the brand mark's bar track | `#FFD3AD` (sun-5) | oklch(0.895 0.070 62) | `#4E2C01` (sun-5) | oklch(0.330 0.073 66) | `#E3B3B8` / `#462F32` |
| `--sport-ride` | cycling | `#CA4B20` (ride-9) | oklch(0.580 0.170 38) | `#D6673F` (ride-9) | oklch(0.640 0.150 40) | `#A82334` / `#F3A3AA` |
| `--sport-run` | running | `#2F62AC` (sky-9) | oklch(0.500 0.130 258) | `#5787CE` (sky-9) | oklch(0.620 0.120 258) | `#1F4E9C` / `#9FC0F0` |
| `--sport-swim` | swimming (new) | `#269573` (sea-9) | oklch(0.600 0.110 168) | `#4BAE87` (sea-9) | oklch(0.680 0.110 165) | new |
| `--chart-ride` | cycling in a chart | `#CA4B20` (ride-9) | oklch(0.580 0.170 38) | `#D6673F` (ride-9) | oklch(0.640 0.150 40) | new |
| `--chart-run` | running in a chart | `#2F62AC` (sky-9) | oklch(0.500 0.130 258) | `#5787CE` (sky-9) | oklch(0.620 0.120 258) | new |
| `--chart-swim` | swimming in a chart (new) | `#269573` (sea-9) | oklch(0.600 0.110 168) | `#4BAE87` (sea-9) | oklch(0.680 0.110 165) | new |
| `--ride-track` | a ride bar's track (new) | `#FFD9CE` (ride-4) | oklch(0.915 0.045 38) | `#491B0A` (ride-4) | oklch(0.290 0.075 40) | new |
| `--run-track` | a run bar's track (new) | `#D8E6FA` (sky-4) | oklch(0.920 0.032 258) | `#1B2A42` (sky-4) | oklch(0.285 0.048 258) | new |

The finisher patches are not palette. Their black base, white letters, the organiser's colours on the mark and a 2px edge, and the flag line are content, ruled by him on 28 Nov (records `12451811`, `04c4ea22`, `c5104b1b`) and kept as the redesign proposal draws them.

### Every pair, measured

Measured by script (WCAG 2.2 relative luminance, unrounded; APCA-W3 0.0.98G-4g as Lc). Floors: text 4.5:1 (1.4.3), controls and chart marks 3:1 (1.4.11). APCA cross-check on text: Lc 75 body, 60 for the muted line. A row with no floor says why.

**Light**

| Pair | Colour | On | WCAG | APCA Lc | Floor and result |
|---|---|---|---|---|---|
| text on background | `#1A1612` | `#FDFBF8` | 17.42 | 102.5 | pass 4.5:1 · APCA pass |
| text on card-background | `#1A1612` | `#F9F5F2` | 16.59 | 99.1 | pass 4.5:1 · APCA pass |
| muted on background | `#5F5A54` | `#FDFBF8` | 6.61 | 81.3 | pass 4.5:1 · APCA pass |
| muted on card-background | `#5F5A54` | `#F9F5F2` | 6.30 | 78.0 | pass 4.5:1 · APCA pass |
| accent on background | `#985602` | `#FDFBF8` | 5.54 | 76.0 | pass 4.5:1 · APCA pass |
| accent on card-background | `#985602` | `#F9F5F2` | 5.28 | 72.6 | pass 4.5:1 · APCA pass |
| brand-ink on background | `#985602` | `#FDFBF8` | 5.54 | 76.0 | pass 3.0:1 |
| brand-ink on card-background | `#985602` | `#F9F5F2` | 5.28 | 72.6 | pass 3.0:1 |
| progress-track on background | `#FFD3AD` | `#FDFBF8` | 1.34 | 16.4 | no floor: the unfilled part of a bar; the figure is printed beside it |
| brand-ink on progress-track | `#985602` | `#FFD3AD` | 4.14 | 57.2 | pass 3.0:1 |
| focus-ring on background | `#2B5591` | `#FDFBF8` | 7.23 | 83.4 | pass 3.0:1 |
| focus-ring on card-background | `#2B5591` | `#F9F5F2` | 6.89 | 80.1 | pass 3.0:1 |
| card-border on background | `#DCD6D0` | `#FDFBF8` | 1.40 | 18.8 | no floor: a card is also set apart by its ground and spacing; 1.4.11 asks 3:1 only of a boundary needed to find a control |
| card-border on card-background | `#DCD6D0` | `#F9F5F2` | 1.33 | 15.5 | no floor: a card is also set apart by its ground and spacing; 1.4.11 asks 3:1 only of a boundary needed to find a control |
| patch-hairline on background | `#B7B0A8` | `#FDFBF8` | 2.08 | 39.9 | no floor: a 1px ring outside a patch's own 2px organiser line (his pick, row 1938); the organiser line is the boundary |
| track on card-background | `#EBE6E1` | `#F9F5F2` | 1.14 | 0.0 | no floor: the empty part of a bar; the figure is printed beside it |
| sport-ride on background | `#CA4B20` | `#FDFBF8` | 4.48 | 68.9 | pass 3.0:1 |
| sport-ride on card-background | `#CA4B20` | `#F9F5F2` | 4.27 | 65.6 | pass 3.0:1 |
| sport-run on background | `#2F62AC` | `#FDFBF8` | 5.87 | 77.7 | pass 3.0:1 |
| sport-run on card-background | `#2F62AC` | `#F9F5F2` | 5.59 | 74.4 | pass 3.0:1 |
| sport-swim on background | `#269573` | `#FDFBF8` | 3.61 | 62.2 | pass 3.0:1 |
| sport-swim on card-background | `#269573` | `#F9F5F2` | 3.44 | 58.9 | pass 3.0:1 |
| sport-ride on ride-track | `#CA4B20` | `#FFD9CE` | 3.54 | 53.6 | pass 3.0:1 |
| sport-run on run-track | `#2F62AC` | `#D8E6FA` | 4.80 | 64.4 | pass 3.0:1 |
| shadow on background | `#FFA753` | `#FDFBF8` | 1.86 | 34.3 | no floor: the portrait's offset block, decoration |

**Dark**

| Pair | Colour | On | WCAG | APCA Lc | Floor and result |
|---|---|---|---|---|---|
| text on background | `#F4EFEB` | `#100E0C` | 16.87 | 97.6 | pass 4.5:1 · APCA pass |
| text on card-background | `#F4EFEB` | `#171412` | 16.06 | 97.1 | pass 4.5:1 · APCA pass |
| muted on background | `#CCC6C1` | `#100E0C` | 11.39 | 72.3 | pass 4.5:1 · APCA pass |
| muted on card-background | `#CCC6C1` | `#171412` | 10.84 | 71.9 | pass 4.5:1 · APCA pass |
| accent on background | `#FFBF7F` | `#100E0C` | 11.93 | 75.2 | pass 4.5:1 · APCA pass |
| accent on card-background | `#FFBF7F` | `#171412` | 11.36 | 74.7 | pass 4.5:1 · APCA pass |
| brand-ink on background | `#FFB15E` | `#100E0C` | 10.73 | 69.3 | pass 3.0:1 |
| brand-ink on card-background | `#FFB15E` | `#171412` | 10.22 | 68.8 | pass 3.0:1 |
| progress-track on background | `#4E2C01` | `#100E0C` | 1.55 | 0.0 | no floor: the unfilled part of a bar; the figure is printed beside it |
| brand-ink on progress-track | `#FFB15E` | `#4E2C01` | 6.95 | 63.2 | pass 3.0:1 |
| focus-ring on background | `#A0C0EE` | `#100E0C` | 10.34 | 67.0 | pass 3.0:1 |
| focus-ring on card-background | `#A0C0EE` | `#171412` | 9.84 | 66.6 | pass 3.0:1 |
| card-border on background | `#332E2A` | `#100E0C` | 1.44 | 0.0 | no floor: a card is also set apart by its ground and spacing; 1.4.11 asks 3:1 only of a boundary needed to find a control |
| card-border on card-background | `#332E2A` | `#171412` | 1.37 | 0.0 | no floor: a card is also set apart by its ground and spacing; 1.4.11 asks 3:1 only of a boundary needed to find a control |
| patch-hairline on background | `#554E49` | `#100E0C` | 2.36 | 13.6 | no floor: a 1px ring outside a patch's own 2px organiser line (his pick, row 1938); the organiser line is the boundary |
| track on card-background | `#25211E` | `#171412` | 1.15 | 0.0 | no floor: the empty part of a bar; the figure is printed beside it |
| sport-ride on background | `#D6673F` | `#100E0C` | 5.39 | 38.6 | pass 3.0:1 |
| sport-ride on card-background | `#D6673F` | `#171412` | 5.13 | 38.1 | pass 3.0:1 |
| sport-run on background | `#5787CE` | `#100E0C` | 5.29 | 37.5 | pass 3.0:1 |
| sport-run on card-background | `#5787CE` | `#171412` | 5.03 | 37.0 | pass 3.0:1 |
| sport-swim on background | `#4BAE87` | `#100E0C` | 7.07 | 49.0 | pass 3.0:1 |
| sport-swim on card-background | `#4BAE87` | `#171412` | 6.73 | 48.6 | pass 3.0:1 |
| sport-ride on ride-track | `#D6673F` | `#491B0A` | 4.06 | 34.9 | pass 3.0:1 |
| sport-run on run-track | `#5787CE` | `#1B2A42` | 3.96 | 34.0 | pass 3.0:1 |
| shadow on background | `#FFB15E` | `#100E0C` | 10.73 | 69.3 | no floor: the portrait's offset block, decoration |

**50 pairs, 0 fail a floor that applies.** Ink over a ripple stroke, the worst case under text: 12.48:1 light, 11.75:1 dark.

### The three sport colours as chart colours

The dataviz skill's `validate_palette.js`, all pairs, on each theme's card ground. Both themes pass every check:

- **Light** (`#269573,#CA4B20,#2F62AC`): [PASS] Lightness band all 3 inside L 0.43–0.78; [PASS] Chroma floor all 3 >= 0.1; [PASS] CVD separation worst all-pairs #CA4B20↔#269573 ΔE 9.9 (deutan) · tritan 10.4; [PASS] Normal-vision floor worst all-pairs #2F62AC↔#269573 ΔE 19.9 (normal); [PASS] Contrast vs surface all 3 >= 3:1
- **Dark** (`#4BAE87,#D6673F,#5787CE`): [PASS] Lightness band all 3 inside L 0.48–0.7; [PASS] Chroma floor all 3 >= 0.1; [PASS] CVD separation worst all-pairs #D6673F↔#4BAE87 ΔE 8.9 (deutan) · tritan 7.1; [PASS] Normal-vision floor worst all-pairs #5787CE↔#4BAE87 ΔE 17.8 (normal); [PASS] Contrast vs surface all 3 >= 3:1

Dark's tritan figure (7.1) sits in the 6–8 band, which is legal only with secondary encoding. The proposal labels every bar with its sport's name, so it has that.

### What the cross-check found

- **The sun is quiet in light.** As text or a mark on a light ground it must hold 4.5:1, so sun-11 is a deep amber-brown (`#985602`). The bright sun shows as fills in dark and as the portrait's offset block in light. A reviewer who wants more sun in light can only add it as a fill with no floor; that is the one taste call left.
- **APCA and WCAG agree on every text pair.** Muted ink is now its own token (`--muted`), not ink at an opacity, so the old dark-theme gap (Lc 60) is closed: Lc 72.3 on the ground, over the muted line's 60.
- **`--focus-ring` is sky-11, not the ink.** A focused link then differs from its own underline and from hover (`--accent`) by hue: 1.30:1 and 1.15:1 by luminance, which is why the step 7 gate asks only that the two differ.

## Decisions

He chose neither option and asked that each be weighed. Both are decided here.

### Direction: B, Altocumulus

| | A · Rock and cloud | **B · Altocumulus (chosen)** | C · Horizon |
|---|---|---|---|
| What it adds | the palette alone | A, plus one still ripple field | B, plus a cool sky band under the name and pebble dots |
| Effectiveness | the page agrees with the mark, but nothing says "sunrise" | the story reads at a glance: rock and cloud for ground, the sun only where something is live | strongest picture, but the band covers the portrait below `md` |
| Bytes shipped on `/` | 0 | about 1 KB gzip of inline SVG, plus about 90 B of CSS | about 0.8 KB gzip, plus a token and its CSS |
| Bytes on other pages | 0 | 0 (the texture is drawn on `/` only) | 0 |
| Layout shift and paint | none | none: the texture is positioned absolutely and is `display: none` below `md`; an inline SVG with no image is not a largest-paint candidate (step 9 measures both) | the band would change the card's height rule on small screens |
| Maintenance | none | one module, no dependency | one module and one more token |
| Best practice | meets every floor | meets every floor; nothing moves, nothing answers the pointer | meets every floor; breaks the small-screen portrait |

**Chosen: B.** It is the only direction that tells the 6 am story without costing the small-screen
portrait. (Amended 14 Dec: B first also gave the live dot the sun's colour. The redesign
proposal has no live dot, since it cut the Now card's pulse as a pulse on nothing live, so that
part is dropped.) **Runner-up: A**, the same palette without the texture, if a reviewer finds the ripple
too busy behind the card.

### Texture: the site's own tools, no library

The same ripple was built three ways at build time in Node (14 Dec 2026, `ripple2.mjs` in the
planning session's scratch folder). All three ship 0 B of browser JavaScript and give the same
bytes on every run.

| Way | Arcs | Bytes | Gzip | Build time | New dependency |
|---|---|---|---|---|---|
| Even band (the plan's first draft) | 161 | 4,011 | 2,063 | 1.5 ms | none |
| `simplex-noise` 4.0.3 field | 83 | 2,174 | 1,190 | 3.0 ms | 18,735 B at build, Dependabot PRs for its lifetime |
| **A smooth random field of the site's own, about 10 lines** | 64 | 1,722 | 975 | 1.6 ms | none |

The library's look, arcs clustered into cloud patches, comes from a smooth random field. Ten
lines of the site's own code give the same clustering, so the library brings nothing the site
cannot already draw.

**Chosen: the site's own field.** It ships the fewest bytes, adds no dependency and no
Dependabot work, and follows the pattern `src/lib/brand-mark.ts` already sets. **Runner-up:
`simplex-noise`** (MIT, build-time only), if the own field's clusters ever need tuning that a
standard algorithm makes easier.

### Ship hex, author in OKLCH

The values are chosen in OKLCH, where equal lightness steps look equal. They ship as hex
because:

- `src/lib/palette.ts`, `tests/design-system.test.ts` and `.design-sync/prepare-css.mjs` read
  the token blocks as text, and the training wiki's share-card renderer reads the published
  tokens;
- `oklch()` reaches 95.32% of readers, so the rest would need a fallback value anyway.

Each token's comment carries its OKLCH source, so the choice can be re-made by lightness.

## The brand mark in the redesign

- **Shape and rule unchanged.** `markSvg` draws it; it never chooses a colour; it is drawn in
  `--brand-ink` over `--progress-track` and never recoloured by itself (`DESIGN.md`, "Recolor
  it").
- **The ink is a new value**, because no colour is kept by default: sun-11 `#985602` in light,
  sun-9 `#FFB15E` in dark, over sun-5 (`#FFD3AD` / `#4E2C01`). Measured on both grounds: 5.54:1
  and 5.28:1 in light, 10.73:1 and 10.22:1 in dark; on its own track 4.14:1 light, 6.95:1 dark.
  The canvas shows it on all four grounds.
- **Its places are the redesign proposal's call, not this plan's.** The proposal's home page
  draws no intro card and no mark. The tab icon (`/brand/mark.svg`), the frozen
  `public/favicon.ico`, `/design`'s specimen, the share card's chip and `llms.txt`'s link stay
  where they are and take the new ink from the tokens. `public/preview.jpg` is re-rendered in
  step 8.
- The frozen `public/favicon.ico` cannot re-tone: it is a raster with no rasteriser in the build.
  Re-export it by hand from `/brand/mark.svg` in the same PR, or record it as frozen in the old
  ink.

## Alternatives to React Bits

His asks of 14 Dec 2026 were 3b56a1ca and 2214f884: "consider more permissible/suitable for my
needs and use case alternatives to react-bits", "to replace in design sources". The method is
`~/.claude/skills/orchestrator/references/tool-picks.md`.

### Installed tools already tried

The site's own toolset:

- Astro components and UnoCSS.
- The colour tokens in `src/layouts/BasicLayout.astro`.
- CSS animations behind `motion-safe:`.
- A build-time module that writes SVG: `src/lib/brand-mark.ts` is the pattern.
- Native SVG.

The chosen ripple was built with only these (see "Texture" above). **Measured gap: none.** A
library could only add a different look.

### Comparison

Licences were read from each repository's own LICENSE file (`opensrc path github:<repo>`,
14 Dec 2026). Maintenance comes from the GitHub API, sizes from `npm view`, and reduced-motion
support from a source grep for `prefers-reduced-motion`, `reducedMotion` and
`useReducedMotion`.

The licence passes if it is MIT, Apache-2.0, ISC or CC0. It fails on a Commons Clause or any
no-redistribution term, because this repository is public and MIT and invites forks.

| Candidate (found via) | Licence | Copy into this repo | Fit: no React, no browser JS | Deps and weight | Maintenance | Reduced motion | Hand-off | Agent surface | Human steps (lifetime) |
|---|---|---|---|---|---|---|---|---|---|
| **The site's own toolset** (step 2 of the method) | the repo's MIT | yes | yes | 0 | this repo | `motion-safe:`, gated in `tests/build-output.test.ts` | preview page, no clicks | all source | none |
| `simplex-noise` 4.0.3 (memory) | MIT | yes | yes: build time only, 0 B shipped | 0 deps; 18,735 B ESM at build | released 2024-07-26; 7 open issues | n/a (draws a still) | preview page | npm API, source | Dependabot PRs |
| Open Props (memory) | MIT | yes | partly: CSS only, but it brings its own colour scales, a second home for token values | 1.29 MB package | npm 2026-01-31; 77 open issues | yes | preview page | CSS source | Dependabot |
| pattern.monster (web search) | MIT | yes | yes: plain SVG strings | none | head 2024-09-01; 17 open issues | n/a | preview page | source | none |
| GeoPattern (web search) | MIT | yes | yes | depends on `extend` | last release 2015 | n/a | preview page | source | out: unmaintained |
| css-doodle (memory) | MIT | yes | no: renders in the browser | 846 KB package | v0.74.0, 2026-12-12; 0 open issues | yes | n/a | source | out |
| anime.js v5 (memory) | MIT | yes | no: browser JS | 2.46 MB package | v5.0.0, 2026-12-01; 133 open issues | not in source | n/a | source | out |
| Motion (memory) | MIT | yes | no: browser JS, depends on framer-motion | 1.11 MB package | 15.0.2, 2026-12-08 | yes | n/a | source | out |
| Magic UI (web search) | MIT | yes | no: React; ideas only | n/a | active 2026-12-11; 9 open issues | yes | n/a | source | ideas |
| Fancy Components (memory) | MIT | yes | no: React; ideas only | n/a | active 2026-11-23 | yes | n/a | source | ideas |
| Uiverse (memory) | MIT | yes, with the notice | yes: CSS and HTML | none | repo quiet since 2024-09-02; 16 open issues | in some elements | preview page | source | ideas |
| Animate UI (web search) | **MIT + Commons Clause** | **no** | React | n/a | v2.4.6, 2026-11-15 | n/a | n/a | n/a | out |
| React Bits (his source) | **MIT + Commons Clause** | **no** | React | n/a | n/a | n/a | n/a | n/a | ideas only |
| Hero Patterns (web search) | CC BY 4.0, from its listing; no LICENSE file to read | not on the pass list | yes | n/a | n/a | n/a | n/a | n/a | out |
| Aceternity UI, AstroAnimate (web search) | no LICENSE file found | unknown | n/a | n/a | n/a | n/a | n/a | n/a | out |

Weighted scores use tool-picks.md's weights: hand-off ×3, steps ×3, agent ×3, privacy ×2,
cost ×1, looks ×1, out of 26. Only rows that pass the fit gate are scored.

| Candidate | Score |
|---|---|
| The site's own toolset | 25 |
| `simplex-noise` | 23 |
| pattern.monster | 20 |
| Uiverse | 20 |

## The rule this plan carries: no React Bits code, in any form

React Bits (`DavidHDev/react-bits`) was the maintainer's source of ideas, and it stays only
that. His words: "inspiration, not a solution" (60dc4566).

Its `LICENSE.md` is MIT plus the Commons Clause, which forbids redistributing its components
"as a ported version". This repository is public, MIT and open to forks. So **no React Bits
code goes in, whether pasted or translated line by line into Astro, CSS, SVG or canvas**. The
same holds for Animate UI, under the same clause.

The ideas behind the plan, and how it differs:

- **The palette: none taken.** React Bits' Grainient defaults to a `#120f17 → #fed7aa` sunset
  wash, which is exactly what this plan refuses. The warmth here is a tone, never a gradient
  (S01 of the design skill's anti-slop signs).
- **The ripple:** Topography, LineWaves and Waves draw line fields from random fields in WebGL
  that move and answer the pointer. This one is drawn once at build time from the photo's
  measured band angle and wavelength. It holds still, has no script and no pointer reaction,
  and sits behind one card.
- **Not taken:** DotGrid and `Noise` (C's pebbles were dropped with C), and LightRays, whose rays
  from a point are a coloured glow (S04).

## Current state

- **This plan colours the redesign proposal's pages.** The excerpts below are today's tree at
  `354c5da`; the redesign's earlier PRs change the pages around them. Where an excerpt names an
  element the proposal removes (the intro card, the Now card), follow the proposal.
- `src/layouts/BasicLayout.astro:473-502` holds the two token blocks, which `src/lib/palette.ts`
  reads as text at build time:

  ```css
  :root[data-theme='light'] {
      --background: #FAFAFA; /* grey-50 */
      --card-background: #F5F5F5; /* grey-100 */
      --card-border: #E5E5E5; /* grey-200 */
      ...
      --text: #0B0B0B; /* darkslate-900 */
      ...
      --status-live: #A82334; /* primary-600 */
      --status-halo: #A82334; /* primary-600 */
  :root[data-theme='dark'] {
      --background: #111111; /* darkslate-700 */
      --card-background: #171717; /* darkslate-500 */
      --card-border: #2C2C2C; /* darkslate-100 */
      ...
      --text: #FAFAFA; /* grey-50 */
      ...
      --status-live: #F3A3AA; /* primary-200 */
      --status-halo: #F9CDD3; /* primary-100 */
  ```

- **Each token's job is authored once, in `src/content/design.ts`** (from line 154, for
  example `{token: "--background", role: "the page ground"}`). `/design` and `DESIGN.md` render
  from it.
- **Keyboard focus is the browser's default outline on every control but one.**
  `src/components/EventsLink.astro` (around line 300) draws `outline: 2px solid var(--accent);
  outline-offset: 3px`. Its comment says a shared rule was "the owner's call to make
  separately". That call is this plan. Its colour also matches the hover colour, which
  `DESIGN.md`'s Interaction States Do ("draw it apart from hover") asks against.
- **The live dot is one component, `src/components/Pulse.astro`**, worn today by the Now card and
  by `/training`'s current week. The redesign proposal draws no live dot on any page, so this
  plan gives it no colour (step 2). `tests/build-output.test.ts` (around line 1397) asserts that the
  dot holds at least 3:1 against its surface on every page that wears it.
- **Below `md`, the portrait is painted behind the intro card's type, under a scrim**
  (`src/components/IntroCard.astro:291` and the `.intro-type` rule after line 315).
  `tests/mobile-hero-contrast.test.ts` holds that type at 4.5:1 against the worst pixel. That
  is why the ripple is drawn only from `md` up.
- **Contrast helpers exist**: `tests/helpers/contrast.ts` exports `contrast`, `luminance`,
  `over` and `expandHex`, and `src/lib/palette.ts` exports `token()` and `valueIn()`.
- **Comments quote today's neutral hexes** as measurements: `src/components/IntroCard.astro:322`,
  `src/pages/design.astro:159`, `src/pages/404.astro:182`, `src/components/Patch.astro:569`.
- **`src/lib/brand-mark.ts` is the only module in `src/` that writes a number of its own**
  (CLAUDE.md, "THE SITE HAS A BRAND MARK"). The texture module is a second one, so step 4
  corrects that sentence.
- **`DESIGN.md` and `design_tokens.json` are generated and committed.** `pnpm test:update`
  regenerates them, and `pnpm test` fails on drift (`tests/design-system.test.ts:147`).
- **The anti-slop lint is not yet in `./gate`** (the redesign's PR 4 has not landed), so step 9
  runs it by hand: `~/.claude/skills/design/scripts/slop_lint.py`.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Install | `pnpm install` | exit 0 |
| Types | `pnpm check` | exit 0 |
| Lint | `pnpm eslint` | exit 0 |
| Tests (builds first) | `pnpm test` | all pass |
| Regenerate DESIGN.md and design_tokens.json | `pnpm test:update` | the two files change only in the values and the one role this plan sets |
| Anti-slop lint | `python3 ~/.claude/skills/design/scripts/slop_lint.py dist/index.html` | `0 block` |

## Scope

**In scope**:

- `src/layouts/BasicLayout.astro` (every colour token in both blocks, six new role tokens, one
  shared focus rule)
- `src/components/EventsLink.astro`, or its successor in the redesign (its focus rule moves to the
  shared one)
- `src/lib/sky-texture.ts` (create)
- the redesign's home component that holds the who block (draw the texture)
- `src/content/design.ts` (the new tokens' jobs; one Do and one Don't about the texture)
- Comments that quote today's hexes as current values (listed in "Current state")
- `DESIGN.md`, `design_tokens.json` (regenerated, never hand-edited)
- `public/preview.jpg` (re-rendered by its recipe), and `public/favicon.ico` (see "The brand
  mark in the redesign")
- `CLAUDE.md` (one sentence: the second module that writes numbers)
- `tests/palette-contrast.test.ts`, `tests/sky-texture.test.ts` (create)

**Out of scope**:

- What is on each page: the redesign proposal decides it.
- The finisher patches' own colours (organiser colours, flag lines, black base): content.
- `src/lib/brand-mark.ts`, the mark's shape and its places.
- Any animation. The texture is still.
- Any dependency.
- The photo file, and any crop or trace of it.

## Git workflow

- Branch: `plan/050-sunrise`
- Conventional commits, one per step, for example
  `feat(design): colour the redesign from the sunrise photo (plan 050)`.
- Push through `~/.config/bin/gh-bot git` and open one PR. It merges on green.

## Steps

### Step 1: Set every token to the new palette

In `src/layouts/BasicLayout.astro`, set every token in "Every token" to its new value, in both
blocks, and add the new ones (`--muted`, `--track`, `--patch-hairline`, `--sport-swim`,
`--chart-swim`, `--ride-track`, `--run-track`). Each trailing comment carries its scale step
and OKLCH source, for example `/* rock-1: oklch(0.988 0.004 68) */`. Keep the selector shape,
which three readers depend on. Remove `--sport-ride-on-ink`, `--sport-run-on-ink`,
`--status-live` and `--status-halo` only with their last wearer; while one remains, STOP and
report.

Then update the comments listed under "Current state" that quote an old hex as today's value.
Where a comment records a past measurement, leave the number and add the date it was measured.

**Verify**: `pnpm check` exits 0. Then
`grep -c "FDFBF8\|F9F5F2\|DCD6D0\|1A1612\|100E0C\|171412\|332E2A\|F4EFEB" src/layouts/BasicLayout.astro`
returns 8, and no hex from the "Today" column remains in either block.

### Step 2: No colour for the live dot

The redesign proposal has no live dot. This plan sets no `--status-live` or `--status-halo`
value. If `src/components/Pulse.astro` still has a wearer when this plan runs, STOP and report:
whether it stays is the proposal's call.

### Step 3: One focus ring, in sky-11

1. Add `--focus-ring` to both token blocks: `#2B5591` light, `#A0C0EE` dark (sky-11), each
   with a comment saying it is drawn apart from hover (`--accent`) by hue.
2. In the same file's global styles, add one rule, in its own selector list (never shared with
   a hover rule):

   ```css
   :focus-visible { outline: 2px solid var(--focus-ring); outline-offset: 3px; }
   ```

3. In `src/components/EventsLink.astro`, delete its own `outline` and `outline-offset`
   declarations so the shared rule applies. Keep the comment's measurement of the 3px offset,
   and point it at the shared rule.
4. In `src/content/design.ts`, add `{token: "--focus-ring", role: "the keyboard focus ring"}`
   beside the other roles.

**Verify**: `pnpm test -- tests/build-output.test.ts tests/control-geometry.test.ts tests/design-system.test.ts`
passes after `pnpm test:update`. In `pnpm preview`, Tab through `/` in both themes: every
control shows the ring, and hover still shows `--accent`.

### Step 4: Add the texture module

Create `src/lib/sky-texture.ts`, exporting `rippleSvg(): string`. It must:

- **use seeded generators** (mulberry32 seed `4350` for the arcs, a hashed lattice seed `1113`
  for the field), so every build writes the same bytes;
- **cluster with its own smooth random field**: a value on each lattice point from an integer
  hash, blended between points with smoothstep (`t * t * (3 - 2 * t)`). About ten lines. No
  library;
- **draw the photo's measures**: rows of short quadratic arcs along a band rising 28.3°
  (wave-vector angle 61.7°), spaced at a sixth of a wavelength of `0.154 × 1000` units, in a
  `0 0 1000 600` viewBox. An arc is drawn where the field, sampled at 2.5 wavelengths across
  and 1.2 down, is high, and more often towards the right. Segments are 10–34 units, gaps
  6–40, bulges 2–5;
- **leave the top-left 12% × 20% of the viewBox clear**, where the who block's portrait sits;
- **stroke with `var(--card-border)`** at 1.5 with `vector-effect="non-scaling-stroke"`,
  `fill="none"`, and carry `aria-hidden="true"`, `focusable="false"` and
  `preserveAspectRatio="xMaxYMin slice"`;
- **contain no colour literal and choose no colour**, the same bargain `brand-mark.ts` makes.

In `CLAUDE.md`, change "the only module in `src/` that writes a number of its own" so that it
names both modules.

**Verify**: `pnpm check` exits 0. The SVG is at most 1,200 B gzip (the measured draft was 975).

### Step 5: Draw the texture behind the who block, only where it may be

The redesign proposal's home page has no intro card. Its **who block** (the portrait, the name,
the roles line, the quote and the links) does the same job, so the texture goes there. In the
component that holds it, add the SVG as the block's first child, inside a `<div class="texture">`
that:

- is absolutely positioned over the block, with no pointer events, and sits under the block's
  other children;
- is `display: none` below `md` (48rem);
- is hidden under the high-contrast and forced-colours settings:

  ```css
  @media (prefers-contrast: more), (forced-colors: active) { .texture { display: none } }
  ```

There is no animation, and no `motion-safe:` rule is needed. The canvas's home boards at 1440
show it in both themes (59 arcs, 924 B gzip in the mock).

**Verify**: `pnpm test -- tests/rendered-html.test.ts tests/card-fill.test.ts` passes.

### Step 6: Write the texture into the design system

Add to the Colors section in `src/content/design.ts`:

- **one Do**: "Take a texture from the token that draws card edges, and draw it once, still,
  behind one card";
- **one Don't**: "Wash a ground with a gradient between two hues, or animate a texture".

Then run `pnpm test:update`.

**Verify**: `git diff --stat DESIGN.md design_tokens.json` shows only those two files changed by
the regeneration, and `pnpm test -- tests/design-system.test.ts` passes.

### Step 7: Make the contrast table a gate

Create `tests/palette-contrast.test.ts`. It reads each token with `token()` from
`src/lib/palette.ts` and measures with `tests/helpers/contrast.ts`, in both themes:

- every "text" row of "Every pair, measured" is at least 4.5:1, unrounded;
- every "graphic" row is at least 3:1, unrounded;
- `--muted` is measured as a text pair on both grounds;
- `--focus-ring` differs from `--accent` in both themes (focus is drawn apart from hover).

Open the file with a line saying what the suite is for (the docs-drift gate asks for one).

**Verify**: `pnpm test -- tests/palette-contrast.test.ts` passes. Then set light `--muted` to
rock-8 (`#B7B0A8`), run it again, see it fail, and put the value back.

### Step 8: Re-render the share image

`public/preview.jpg` is a render of the home page's identity block, and its ground and ink changed.
Follow the recipe beside the gate in `tests/content.test.ts` (`describe("public/preview.jpg"`).
It is acceptance criteria: reproduce the composition, change nothing else.

**Verify**: `pnpm test -- tests/content.test.ts` passes. The new image's corner pixel matches
the new `--card-background` to within 2 in each channel.

### Step 9: Check the build, then check it is not a port

1. Run `pnpm test`: all pass.
2. Run the anti-slop lint: `python3 ~/.claude/skills/design/scripts/slop_lint.py dist/index.html dist/training/index.html dist/design/index.html`
   should report `0 block`.
3. On the home page at 390 and 1440 px (`pnpm preview`, Chromium, both themes), measure the
   largest paint and layout shift. The largest paint must not be the texture, and the shift
   must be 0.
4. **The not-a-port check.**
   1. Run `opensrc path github:DavidHDev/react-bits`.
   2. From the folders for Topography, LineWaves, Waves, DotGrid, `Noise` and Grainient,
      collect every identifier and numeric literal of 3 or more characters.
   3. Intersect them with `src/lib/sky-texture.ts`.
   4. In the PR body, list the intersection, which should be empty or only generic words such
      as `width` and `height`. Say in one paragraph how the module draws: a seeded arc field
      from the photo's measures, at build time. Then say why that is not a port of any
      React Bits component: no shader, no animation loop, no pointer handling, and no shared
      constants.

**Verify**: all four results are in the PR body.

## Test plan

- `tests/palette-contrast.test.ts` (step 7): the measured table, as a gate.
- `tests/sky-texture.test.ts`, starting with a line saying what the suite is for:
  - `rippleSvg()` returns the same string on two calls;
  - the string contains no `#` colour literal, and contains `aria-hidden="true"` and
    `var(--card-border)`;
  - no arc starts inside the clear zone (the top-left 12% × 20%);
  - the gzip size is at most 1,200 B;
  - the built `/` carries the guard media query, and the `.texture` rule sits under `md`.

Model both on `tests/palette.test.ts`.

## Done criteria

- [ ] `pnpm check`, `pnpm eslint` and `pnpm test` exit 0
- [ ] `slop_lint.py` reports `0 block` on the three built pages
- [ ] `grep -rn "react-bits\|reactbits" src/` returns nothing
- [ ] `grep -rn "simplex" package.json` returns nothing
- [ ] The not-a-port comparison is in the PR body
- [ ] `git status` shows only in-scope files

## STOP conditions

Stop and report if:

- any row with a floor fails in either theme, in step 7's test;
- a test asks for a new design-system section, rather than lines in Colors: that moves the
  `/design` entrance ladder (see the note on 048 and 049 in `plans/README.md`);
- the shared focus rule changes a control's measured box in `tests/control-geometry.test.ts`
  (an outline should not; if it does, something else changed);
- the not-a-port intersection holds anything beyond generic words;
- any step seems to need the photo file, or a shape traced from it.

## Maintenance notes

- The texture's numbers come from one photo. If he picks another photo later, re-measure; do
  not tune by eye.
- The training wiki's share-card renderer (`hermes-training-wiki`, `tools/bft_card.py`) reads
  the published tokens. Every one of them changes, so tell its owner when this merges.
- The redesign's PR 4 will put the anti-slop lint into `./gate`. Step 9's manual run then
  becomes part of the gate.
- The review should check that the brand mark's shape and rule are unchanged: same function,
  one ink, and no new places.
