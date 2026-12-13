# Plan 050: Re-tone the site palette from the sunrise photo, with one still texture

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
> with the live code before you go on. **A mismatch is a STOP condition.**

## Status

- **Priority**: P3
- **Effort**: M
- **Risk**: LOW. Five colour values change in each theme, one colour token is added, keyboard
  focus gets one shared drawing, and one still, decorative SVG is added. No layout or data
  changes.
- **Depends on**: none in this repository. It feeds PR 5 ("token changes") of the redesign
  plan kept outside this repository (`~/.claude/plans/design-orchestration.md`, section 7).
  It can land before PR 5 or with it.
- **Category**: direction
- **Planned at**: commit `354c5da`, 2026-12-14

## What only the maintainer can give (read before anything else)

Nothing. He was asked two questions and answered both on 14 Dec 2026 at 07:07 SGT (orchestrator
transcript, record `d057e112`):

1. On the direction: "you decide. consider using this to rethink my calvin.sg redesign site
   color palette. consider related best practices first".
2. On the texture library: "you decide, weigh based on best practices and how you need,
   effectiveness, efficiency/performance, …"

So this plan now re-tones the whole palette, not only the ground and the live dot. The two
decisions and their runners-up are in "Decisions". No secret, account or purchase is needed.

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

- the ground, the card, its edge and the ink take the photo's cloud and rock;
- the live dot takes the colour of the sun;
- keyboard focus gets one ring, in the ink, on every control;
- a faint, still field of cloud ripples sits behind the intro card from `md` up.

The brand's red, the brand mark and the two sports' colours do not change.

**The photo itself is never published.** Private people are in it, so no crop, asset or pattern
in this repository may trace a person. Only measured colours and spacings are taken from it.

## Best practice, read first

Each source was read on 14 Dec 2026. What this plan takes from it:

| Source | What it says | What this plan does with it |
|---|---|---|
| [WCAG 2.2, SC 1.4.3 Contrast (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) | Text needs 4.5:1, large text 3:1. Ratios are not rounded: 4.499:1 does not meet 4.5:1. Logotypes are exempt. | Every text pair below is measured unrounded and held at 4.5:1, small text included. |
| [WCAG 2.2, SC 1.4.11 Non-text Contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) | 3:1 for what identifies a control and its state, and for graphics needed to understand content, focus indicators included. | The live dot, the focus ring, control borders and data marks are held at 3:1. |
| [WCAG 2.2, SC 1.4.6 Contrast (Enhanced)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-enhanced.html) | AAA: 7:1, large text 4.5:1. | A stretch goal. Body ink and muted ink reach it in both themes; the brand red in light does not (6.49:1), and that red does not change. |
| [WCAG 2.2, SC 2.4.13 Focus Appearance](https://www.w3.org/WAI/WCAG22/Understanding/focus-appearance.html) | AAA: a ring at least as large as a 2px perimeter, with 3:1 between the same pixels focused and unfocused. | The new ring is 2px, ink against the card: 17.44:1 light, 16.59:1 dark. |
| [APCA in a Nutshell](https://git.apcacontrast.com/documentation/APCA_in_a_Nutshell) | Lc 90 preferred for body text, 75 the floor for body columns, 60 for other content text, 15 for non-text. It is the candidate method for WCAG 3, not part of WCAG 2. | A cross-check only, beside each WCAG figure. It finds one thing WCAG does not: see "What the cross-check found". |
| [MDN, `oklch()`](https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/oklch) and [caniuse](https://caniuse.com/mdn-css_types_color_oklch) | Baseline since May 2023; 95.32% of global use (November 2026). | Values are **authored** in OKLCH, so lightness steps are even to the eye, and **shipped as hex**. See "Decisions". |
| [MDN, `prefers-color-scheme`](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-color-scheme) | Follows the reader's system setting. | Already honoured: the inline script in `src/layouts/BasicLayout.astro` (line 249) reads it before first paint. Unchanged. |
| [MDN, `forced-colors`](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/forced-colors) | Author colours on `color`, `background-color`, `border-color` and `outline-color` are dropped; system colours (`Canvas`, `CanvasText`, `LinkText`, `Highlight`) take over. Make small tweaks only. | Six components already carry `forced-colors` blocks. The texture is hidden there; the ring keeps its width and takes the system colour. |
| [Radix Colors, understanding the scale](https://www.radix-ui.com/colors/docs/palette-composition/understanding-the-scale) | Twelve steps by job: 1–2 backgrounds, 3–5 component fills, 6–8 borders (8 also focus rings), 9–10 solid fills, 11–12 text. Dark uses its own scale, not an inversion. | A pattern, not a dependency: each token below names its job, and dark values are chosen, not flipped. |
| `DESIGN.md`, Colors and its Don'ts | One token per role, defined once per theme. Never hardcode a hex. Dark is not light inverted. The brand mark is never recoloured. | Every change is a token value, plus one new role token. |

Material Design 3's colour pages did not render without script on the day, so they are not
cited.

## The palette, role by role

The photo was measured with k-means in Oklab on 172,800 pixels. Four of its colours carry the
palette:

- **Cloud** (median hue 67.5°): the light ground, card and edge, and the dark theme's ink.
- **Rock** (hues 55.7–57.5°, chroma 0.004–0.008): the light theme's ink and the dark ground.
- **Sun** (at the horizon: lightness 0.824, chroma 0.139, hue 70.7°): the live dot, and only it.
- **Sky** (median hue 261°): already in the palette. `--sport-run` sits at hue 260.1°, so the
  running mark keeps its value.

The brand red (`#A82334`, hue 19.9°) stays the identity and the interactive colour. Changing it
would recolour the brand mark, which `DESIGN.md` refuses.

| Token | Job | Light today | Light new (authored as OKLCH) | Dark today | Dark new (authored as OKLCH) | From |
|---|---|---|---|---|---|---|
| `--background` | the page ground | `#FAFAFA` | `#FDFAF6` (0.987 0.006 75) | `#111111` | `#100F0D` (0.168 0.004 56) | cloud / rock |
| `--card-background` | a card's plate | `#F5F5F5` | `#F8F4EF` (0.968 0.008 72) | `#171717` | `#1A1715` (0.207 0.006 57) | cloud / rock |
| `--card-border` | the plate's edge | `#E5E5E5` | `#E9E3DC` (0.918 0.012 68) | `#2C2C2C` | `#322C29` (0.300 0.010 50) | cloud / rock |
| `--text` | body ink | `#0B0B0B` | `#120F0D` (0.170 0.006 57) | `#FAFAFA` | `#FAF6F2` (0.975 0.007 75) | rock / cloud |
| `--status-live` | the live dot | `#A82334` | `#C3610D` (0.600 0.150 52) | `#F3A3AA` | `#FEB556` (0.824 0.139 70.7) | sun |
| `--status-halo` | the dot's halo | `#A82334` | `#C3610D` | `#F9CDD3` | `#FEB556` | sun |
| `--focus-ring` (new) | keyboard focus | browser default (`--accent` on the events link) | `#120F0D` | browser default (`--accent` on the events link) | `#FAF6F2` | the ink |
| `--accent`, `--shadow`, `--brand-ink`, `--progress-fill`, `--progress-track`, `--sport-ride`, `--sport-ride-on-ink`, `--sport-run`, `--sport-run-on-ink` | brand, controls, data | unchanged | unchanged | unchanged | unchanged | — |

Muted ink is not a token here: components paint `--text` at opacity 0.7 or 0.8, and hairlines
mix it at 32%. Both follow `--text`, and both are measured below.

The light live dot is the sun **deepened** until it holds 3:1 on the light card. The photo's
own sun (`#FEB556`) measures 1.60:1 there, so it is used only in dark.

`--focus-ring` matches `--text` in value today. It is a separate token because it is a
separate job, as `--shadow` and `--progress-fill` are (the header comment above the token
blocks says why two equal values are still two tokens).

### Every pair, measured

Measured by `palette.py` (WCAG 2.2 relative luminance, unrounded; APCA-W3 0.0.98G-4g, shown as
the size of Lc). "Today" is the live palette at `354c5da`.

| Pair | Floor | Light today | Light new | Light APCA Lc | Dark today | Dark new | Dark APCA Lc |
|---|---|---|---|---|---|---|---|
| body ink on background | 4.5 (text) | 18.86 | 18.35 (AAA) | 103 | 18.09 | 17.82 (AAA) | 102 |
| muted ink (opacity 0.8) on background | 4.5 (text) | 10.73 | 10.20 (AAA) | 92 | 11.64 | 11.49 (AAA) | 73 |
| muted ink (opacity 0.7) on background | 4.5 (text) | 7.37 | 7.03 (AAA) | 83 | 9.11 | 8.97 (AAA) | 60 |
| hover and press ink (`--accent`) on background | 4.5 (text) | 6.81 | 6.83 | 80 | 13.22 | 13.41 (AAA) | 82 |
| brand ink (a word in prose) on background | 4.5 (text) | 6.81 | 6.83 | 80 | 9.56 | 9.70 (AAA) | 64 |
| live dot on background | 3 (graphic) | 6.81 | 4.01 | 65 | 9.56 | 10.91 | 70 |
| focus ring on background | 3 (graphic) | 6.81 | 18.35 | 103 | 13.22 | 17.82 | 102 |
| control border (`--accent`) on background | 3 (graphic) | 6.81 | 6.83 | 80 | 13.22 | 13.41 | 82 |
| body ink on card | 4.5 (text) | 18.05 | 17.44 (AAA) | 99 | 17.18 | 16.59 (AAA) | 101 |
| muted ink (opacity 0.8) on card | 4.5 (text) | 10.43 | 9.85 (AAA) | 89 | 11.28 | 10.84 (AAA) | 73 |
| muted ink (opacity 0.7) on card | 4.5 (text) | 7.28 | 6.87 | 80 | 8.84 | 8.57 (AAA) | 60 |
| hover and press ink (`--accent`) on card | 4.5 (text) | 6.52 | 6.49 | 77 | 12.55 | 12.49 (AAA) | 82 |
| brand ink (a word in prose) on card | 4.5 (text) | 6.52 | 6.49 | 77 | 9.08 | 9.03 (AAA) | 63 |
| live dot on card | 3 (graphic) | 6.52 | 3.81 | 62 | 9.08 | 10.16 | 70 |
| focus ring on card | 3 (graphic) | 6.52 | 17.44 | 99 | 12.55 | 16.59 | 101 |
| control border (`--accent`) on card | 3 (graphic) | 6.52 | 6.49 | 77 | 12.55 | 12.49 | 82 |
| progress fill on card | 3 (graphic) | 6.52 | 6.49 | 77 | 12.55 | 12.49 | 82 |
| ride mark on card | 3 (graphic) | 6.52 | 6.49 | 77 | 9.08 | 9.03 | 63 |
| run mark on card | 3 (graphic) | 7.33 | 7.30 | 81 | 9.62 | 9.57 | 66 |
| ride mark on the ink face | 3 (graphic) | 9.96 | 9.67 | 64 | 6.81 | 6.61 | 78 |
| run mark on the ink face | 3 (graphic) | 10.57 | 10.25 | 67 | 7.66 | 7.43 | 82 |
| ground-coloured words on the ink face | 4.5 (text) | 18.86 | 18.35 (AAA) | 104 | 18.09 | 17.82 (AAA) | 100 |
| body ink over a ripple stroke (worst case under text) | 4.5 (text) | n/a | 14.99 (AAA) | 90 | n/a | 12.78 (AAA) | 98 |
| focus ring beside the control plate (`--shadow`) | none: a 1px lane of card separates them | 1.00 | 2.69 | 20 | 1.38 | 1.84 | 37 |
| chip hairline (ink at 32%) on background | none: the chip's own words identify it | 2.13 | 2.10 | 40 | 2.82 | 2.74 | 17 |
| not-earned outline (ink at 32%) on card | none: the printed word carries the state | 2.13 | 2.09 | 39 | 2.85 | 2.78 | 19 |
| progress track on card | none: a quiet channel, aim near 1.5 | 1.69 | 1.68 | 28 | 1.46 | 1.46 | 0 |
| card on background | none | 1.04 | 1.05 | 0 | 1.05 | 1.07 | 0 |
| card border on card | none: decorative | 1.16 | 1.16 | 7 | 1.28 | 1.30 | 0 |
| live dot against `--accent` | none: they differ by hue, 52° against 20° | 1.00 | 1.70 | 14 | 1.38 | 1.23 | 9 |

**Every pair with a floor passes in both themes.** The lowest is the light live dot on the card,
3.81:1 against 3:1.

**The focus ring's offset stays 3px.** `src/components/EventsLink.astro` (from line 282) measured
why: at 2px the ring lands on the control's plate. At 3px a 1px lane of card sits between them,
so the ring's neighbour is the card (17.44:1, 16.59:1), not the plate.

### What the cross-check found

- **APCA agrees with WCAG everywhere but one place: muted ink in dark.** At opacity 0.7 it is
  8.57:1 by WCAG but Lc 60 by APCA, under APCA's Lc 75 floor for body text. Light-on-dark thin
  text reads lighter than the WCAG figure suggests, and APCA models that. It is the same today
  (Lc 60). This plan does not change the opacities: that is a component change, outside a
  palette plan. "Maintenance notes" records it as a follow-up.
- **The brand red misses AAA in light (6.49:1 on the card).** It is the identity, it passes AA,
  and changing it would recolour the brand mark.

## Decisions

He chose neither option and asked that each be weighed. Both are decided here.

### Direction: B, Altocumulus

| | A · Rock and cloud | **B · Altocumulus (chosen)** | C · Horizon |
|---|---|---|---|
| What it adds | the warm neutrals | A, plus the sun as the live dot, the focus ring and one still ripple field | B, plus a cool sky band under the name and pebble dots |
| Effectiveness | the page agrees with the mark, but nothing says "sunrise" | the story reads at a glance: rock and cloud for ground, the sun only where something is live | strongest picture, but the band covers the portrait below `md` |
| Bytes shipped on `/` | 0 | about 1 KB gzip of inline SVG, plus about 90 B of CSS | about 0.8 KB gzip, plus a token and its CSS |
| Bytes on other pages | 0 | 0 (the texture is drawn on `/` only) | 0 |
| Layout shift and paint | none | none: the texture is positioned absolutely and is `display: none` below `md`; an inline SVG with no image is not a largest-paint candidate (step 9 measures both) | the band would change the card's height rule on small screens |
| Maintenance | none | one module, no dependency | one module and one more token |
| Best practice | meets every floor | meets every floor; nothing moves, nothing answers the pointer | meets every floor; breaks the small-screen portrait |

**Chosen: B.** It is the only direction that tells the 6 am story without costing the small-screen
portrait. **Runner-up: A**, the same palette without the texture, if a reviewer finds the ripple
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

Where it shows today (found with
`grep -rln "markSvg\|BrandMark\|brand-mark\|/brand/" src public`):

| Place | File | In this plan |
|---|---|---|
| The intro card's `<h1>`, at `1.4em` | `src/components/IntroCard.astro:214` | unchanged. The ripple keeps one mark-width clear of it: the rays are its thinnest ink and the first thing a texture would muddy. |
| The tab icon (`/brand/mark.svg`), and `public/favicon.ico` frozen | `src/layouts/BasicLayout.astro:194`, `src/pages/brand/` | unchanged |
| The share image `public/preview.jpg`, a render of the intro card | `tests/content.test.ts` (the recipe sits beside the gate) | **re-render**, step 8: the card's ground and ink change |
| The `/design` specimen, and the share card's top-right chip | `src/pages/design.astro`, `src/lib/share-card.ts` | unchanged; both call `markSvg` |
| `llms.txt` | `src/pages/llms.txt.ts:278` | unchanged; it links `/brand/mark.svg` |

**No new place is added.** DESIGN.md's Brand Mark rules decide the places that were looked at:

- The page header, the 404 and the footer are refused by its Don't: "Draw it where a control's
  own mark belongs".
- `/training`'s year summary was considered and refused. That page has room for words, so the
  mark's bar would have to name its scale (the Data Visualization rules). It would also sit
  next to a different bar, the year's kilometres. The mark's job is identity, not a second
  chart.

**How the photo and the mark speak to each other:**

- The photo gives the page its sky, ground and ink.
- The mark stays the sun he draws for himself: fetched or rendered by `markSvg`, never redrawn,
  and drawn in `--brand-ink` over `--progress-track` in both themes. Neither token changes.
- The photo's real sun colour goes only to the live dot, the thing that says "now".

The two never share a colour, so the mark is never recoloured. That keeps DESIGN.md's Don't,
"Recolor it".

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
- **The live dot is one component, `src/components/Pulse.astro`**, worn by the Now card and by
  `/training`'s current week. `tests/build-output.test.ts` (around line 1397) asserts that the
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

- `src/layouts/BasicLayout.astro` (five token values per theme, one new token, one shared
  focus rule)
- `src/components/EventsLink.astro` (its focus rule moves to the shared one)
- `src/lib/sky-texture.ts` (create)
- `src/components/IntroCard.astro` (draw the texture)
- `src/content/design.ts` (the new token's job; one Do and one Don't about the texture)
- Comments that quote today's neutral hexes as current values (listed in "Current state")
- `DESIGN.md`, `design_tokens.json` (regenerated, never hand-edited)
- `public/preview.jpg` (re-rendered by its recipe)
- `CLAUDE.md` (one sentence: the second module that writes numbers)
- `tests/palette-contrast.test.ts`, `tests/sky-texture.test.ts` (create)

**Out of scope**:

- `--brand-ink`, `--accent`, `--shadow`, `--progress-*`, `--sport-*`. The brand and the data
  keep their colours.
- `src/lib/brand-mark.ts` and every brand-mark placement.
- The opacities that make muted ink (a follow-up; see "Maintenance notes").
- Any animation. The texture is still.
- Any dependency.
- The photo file, and any crop or trace of it.

## Git workflow

- Branch: `plan/050-sunrise`
- Conventional commits, one per step, for example
  `feat(design): re-tone the ground and ink from the sunrise photo (plan 050)`.
- Push through `~/.config/bin/gh-bot git` and open one PR. It merges on green.

## Steps

### Step 1: Re-tone the ground, card, edge and ink

In `src/layouts/BasicLayout.astro`, set `--background`, `--card-background`, `--card-border`
and `--text` to the new values in "The palette, role by role", in both blocks. Replace each
trailing comment with its source, for example `/* sunrise cloud: oklch(0.987 0.006 75) */`.
Keep the selector shape, which three readers depend on.

Then update the comments listed under "Current state" that quote an old neutral as today's
value. Where a comment records a past measurement, leave the number and add the date it was
measured.

**Verify**: `pnpm check` exits 0. Then
`grep -c "FDFAF6\|F8F4EF\|E9E3DC\|120F0D\|100F0D\|1A1715\|322C29\|FAF6F2" src/layouts/BasicLayout.astro`
returns 8.

### Step 2: Give the live dot the sun's colour

Set `--status-live` and `--status-halo` to `#C3610D` (light) and `#FEB556` (dark).

**Verify**: `pnpm test -- tests/build-output.test.ts tests/training-page.test.ts` passes. The
dot's 3:1 gate covers both pages that wear it.

### Step 3: One focus ring, in the ink

1. Add `--focus-ring` to both token blocks: `#120F0D` light, `#FAF6F2` dark, each with a
   comment saying it is the ink's value by choice, not by coupling.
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
- **leave a clear zone of one mark-width around the `<h1>`'s mark**: the top-left 12% × 20% of
  the viewBox;
- **stroke with `var(--card-border)`** at 1.5 with `vector-effect="non-scaling-stroke"`,
  `fill="none"`, and carry `aria-hidden="true"`, `focusable="false"` and
  `preserveAspectRatio="xMaxYMin slice"`;
- **contain no colour literal and choose no colour**, the same bargain `brand-mark.ts` makes.

In `CLAUDE.md`, change "the only module in `src/` that writes a number of its own" so that it
names both modules.

**Verify**: `pnpm check` exits 0. The SVG is at most 1,200 B gzip (the measured draft was 975).

### Step 5: Draw the texture behind the intro card, only where it may be

In `src/components/IntroCard.astro`, add the SVG as the card's first child, inside a
`<div class="texture">` that:

- is absolutely positioned over the card, with no pointer events;
- is `display: none` below `md` (48rem; the portrait sits behind the type there);
- is hidden under the high-contrast and forced-colours settings:

  ```css
  @media (prefers-contrast: more), (forced-colors: active) { .texture { display: none } }
  ```

There is no animation, and no `motion-safe:` rule is needed.

**Verify**: `pnpm test -- tests/mobile-hero-contrast.test.ts tests/rendered-html.test.ts tests/card-fill.test.ts` passes.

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
- muted ink is measured as `--text` at opacity 0.7 over the surface (use `over`);
- `--focus-ring` differs from `--accent` in both themes (focus is drawn apart from hover).

Open the file with a line saying what the suite is for (the docs-drift gate asks for one).

**Verify**: `pnpm test -- tests/palette-contrast.test.ts` passes. Then set light `--status-live`
to the photo's own `#FEB556`, run it again, see it fail, and put the value back.

### Step 8: Re-render the share image

`public/preview.jpg` is a render of the intro card, and the card's ground and ink changed.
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
  - no arc starts inside the mark's clear zone;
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

- any row with a floor fails in either theme, in step 7's test or in the dot's own gate;
- a test asks for a new design-system section, rather than lines in Colors: that moves the
  `/design` entrance ladder (see the note on 048 and 049 in `plans/README.md`);
- the shared focus rule changes a control's measured box in `tests/control-geometry.test.ts`
  (an outline should not; if it does, something else changed);
- the not-a-port intersection holds anything beyond generic words;
- any step seems to need the photo file, or a shape traced from it.

## Maintenance notes

- The texture's numbers come from one photo. If he picks another photo later, re-measure; do
  not tune by eye.
- **Follow-up, not in this plan: muted ink in dark.** APCA puts ink at opacity 0.7 on the dark
  card at Lc 60, under its Lc 75 body floor, though WCAG gives 8.57:1. Raising those opacities
  to 0.8 in dark gives Lc 73. It is a component change across `WeekRow.astro`, `Patch.astro`
  and the pages that set an opacity, so it wants its own plan.
- The training wiki's share-card renderer (`hermes-training-wiki`, `tools/bft_card.py`) reads
  the published tokens. Its cards take the new ground and ink on its next run; tell its owner
  when this merges.
- The redesign's PR 4 will put the anti-slop lint into `./gate`. Step 9's manual run then
  becomes part of the gate.
- The review should check that the brand mark is unchanged: same function, same ink, same
  places.
