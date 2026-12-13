# Plan 050: Take the page's ground, its live dot and one still texture from the sunrise photo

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
>   src/content/design.ts src/lib/brand-mark.ts DESIGN.md design_tokens.json \
>   public/preview.jpg CLAUDE.md
> ```
>
> If any of those files changed since `354c5da`, compare the "Current state" excerpts below
> with the live code before you go on. **A mismatch is a STOP condition.**

## Status

- **Priority**: P3
- **Effort**: M (direction B); S (A); L (C)
- **Risk**: LOW. Colour values change, and one still, decorative SVG is added. No layout or
  data changes.
- **Depends on**: none in this repository. It feeds PR 5 ("token changes") of the redesign
  plan kept outside this repository (`~/.claude/plans/design-orchestration.md`, section 7).
  It can land before PR 5 or with it.
- **Category**: direction
- **Planned at**: commit `354c5da`, 2026-12-14

## What only the maintainer can give (read before anything else)

Nothing below runs until he has answered these two questions:

1. **Which direction: A, B or C.** The steps are written for **B (recommended)**:
   - for A, run steps 1, 5, 6 and 7 only;
   - for C, run every step, including step 4.

   The preview page with all three, at 390 and 1440 px in light and dark, is
   <https://claude.ai/artifact/QEDoRRhzeDGPJ4EqGC4cEV>.
2. **Whether to add one build-time library (simplex-noise)** for the cloud-cell look. The
   recommendation is **no**: build with the site's own tools. See "Alternatives to React
   Bits".

Nothing else needs him: no secret, no account and no purchase.

## Why this matters

The site's brand mark is already a sunrise over a bar, and the bar fills as the year's two
goals progress (`src/lib/brand-mark.ts`). The rest of the page is drawn in cool greys that say
nothing about it.

The maintainer's photo of a sunrise on the east coast of Taiwan gives the page a ground and a
sky that agree with the mark. It was taken on 13 Nov 2026 at 06:19, on Day 7 of his
round-island ride. He posted another frame of the same dawn on 28 Nov, tagged at the Tropic of
Cancer seaside, with "It's 6am on a weekend, do you?" over a checklist of a gym hour, a long
run, a ride and sleeping in. His caption asked "what gets you out of your bed to simply show
up". That is the story the page should carry: every 6 am he shows up moves the bar under the
mark.

When this plan lands:

- the page and card greys are warmed towards the photo's rock and cloud;
- the live dot takes the colour of the sun (red stays for ride data);
- with B, a faint, still field of cloud ripples sits behind the intro card.

**The photo itself is never published.** Private people are in it, so no crop, asset or pattern
in this repository may trace a person. Only measured colours and spacings are taken from it.

## The three directions

| | A · Rock and cloud | B · Altocumulus (recommended) | C · Horizon |
|---|---|---|---|
| Takes | the rock's warm blacks and the cloud's cream, as hue only | A, plus the sun as the live dot, plus a still ripple field | B's sun, plus a cool sky band under the name, plus pebble dots |
| Token values changed | 6 (3 tokens × 2 themes) | 10 (A's 6, plus `--status-live` and `--status-halo` × 2) | 10, plus one new token `--horizon-sky` (2 values) |
| New bytes on `/` | 0 | ~4.4 KB of inline SVG (~2.4 KB gzip), plus 87 B of guard CSS | ~1.6 KB of SVG (~0.8 KB gzip), plus a token, plus 87 B |
| Worst text contrast | 17.97:1 light, 17.09:1 dark (body text on the card) | the same; the live dot is 3.81:1 light and 10.16:1 dark (floor 3:1) | sky band: 6.25:1 (accent, light); live dot on the band: 3.67:1 |
| Cost | none | one module to own | the band hides the portrait behind the type below `md` (see STOP) |

How the values were found:

- Palette: k-means in Oklab on 172,800 pixels, with chroma weighted twice, reported in OKLCH.
- Contrast: WCAG 2.2 relative luminance, with 4.5:1 for text and 3:1 for a status graphic
  (SC 1.4.11).
- Ripple spacing: from the photo's measured wavelength, 15.4% of the frame width, with bands
  rising about 28°.

| Token | Light today | Light proposed | Dark today | Dark proposed | A | B | C |
|---|---|---|---|---|---|---|---|
| `--background` | `#FAFAFA` | `#FDFAF6` | `#111111` | `#13110F` | ✓ | ✓ | ✓ |
| `--card-background` | `#F5F5F5` | `#F8F4EF` | `#171717` | `#1A1715` | ✓ | ✓ | ✓ |
| `--card-border` | `#E5E5E5` | `#E9E3DC` | `#2C2C2C` | `#322C29` | ✓ | ✓ | ✓ |
| `--status-live` | `#A82334` | `#C3610D` | `#F3A3AA` | `#FEB556` | | ✓ | ✓ |
| `--status-halo` | `#A82334` | `#C3610D` | `#F9CDD3` | `#FEB556` | | ✓ | ✓ |
| `--horizon-sky` (new) | none | `#EBF1F8` | none | `#1C2128` | | | ✓ |

Every other token keeps today's value. That includes `--brand-ink`, `--accent`,
`--sport-ride` and `--progress-track`.

## The brand mark in the redesign

Where it shows today (found with
`grep -rln "markSvg\|BrandMark\|brand-mark\|/brand/" src public`):

| Place | File | In this plan |
|---|---|---|
| The intro card's `<h1>`, at `1.4em` | `src/components/IntroCard.astro:214` | unchanged. With B, the ripple keeps one mark-width clear of it: the rays are its thinnest ink and the first thing a texture would muddy. With C, the mark sits in the sky band, rising over the horizon edge. |
| The tab icon (`/brand/mark.svg`), and `public/favicon.ico` frozen | `src/layouts/BasicLayout.astro:194`, `src/pages/brand/` | unchanged |
| The share image `public/preview.jpg`, a render of the intro card | `tests/content.test.ts` (the recipe sits beside the gate) | **re-render**, step 7: the card's ground changes |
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

- The photo gives the page its sky and ground.
- The mark stays the sun he draws for himself: fetched or rendered by `markSvg`, never redrawn,
  and drawn in `--brand-ink` over `--progress-track` in both themes.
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

Each direction's texture was built with only these, in Node:

- B's ripple: 161 arcs, 4,011 B, 2,063 B gzip. It is the same on every run, takes 1.5 ms and
  ships 0 B of browser JavaScript.
- C's pebbles: 1,598 B.

**Measured gap: none.** A library could only add a different look.

### Comparison

Licences were read from each repository's own LICENSE file (`opensrc path github:<repo>`,
14 Dec 2026). Maintenance comes from the GitHub API, sizes from `npm view`, and reduced-motion
support from a source grep for `prefers-reduced-motion`, `reducedMotion` and
`useReducedMotion`.

The licence passes if it is MIT, Apache-2.0, ISC or CC0. It fails on a Commons Clause or any
no-redistribution term, because this repository is public and MIT and invites forks.

| Candidate (found via) | Licence | Copy into this repo | Fit: no React, no browser JS | Deps and weight | Maintenance | Reduced motion | Hand-off | Agent surface | Human steps (lifetime) |
|---|---|---|---|---|---|---|---|---|---|
| **The site's own toolset** (step 2 of the method) | the repo's MIT | yes | yes | 0 | this repo | `motion-safe:`, gated in `tests/build-output.test.ts` | preview page, no clicks | all source | his pick only |
| simplex-noise 4.0.3 (memory) | MIT | yes | yes: build time only, 0 B shipped | 0 deps; 18,735 B ESM at build | released 2024-07-26; 7 open issues | n/a (draws a still) | preview page | npm API, source | pick; Dependabot PRs |
| Open Props (memory) | MIT | yes | partly: CSS only, but it brings its own colour scales, a second home for token values | 1.29 MB package | npm 2026-01-31; 77 open issues | yes | preview page | CSS source | pick; Dependabot |
| pattern.monster (web search) | MIT | yes | yes: plain SVG strings | none | head 2024-09-01; 17 open issues | n/a | preview page | source | pick |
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
| simplex-noise | 23 |
| pattern.monster | 20 |
| Uiverse | 20 |

**Hands-on test.** The same ripple was built with simplex-noise driving its density. It drew
83 arcs, 2,174 B (1,190 B gzip), deterministic, in 2.9 ms, with 0 B shipped. It clusters arcs
into cloud cells, closer to the photo's altocumulus, but needs its own tuning. A 15-line random-field function
inside the site would do the same.

**First pick: the site's own toolset.** simplex-noise only if he wants the clustered look.

## The rule this plan carries: no React Bits code, in any form

React Bits (`DavidHDev/react-bits`) was the maintainer's source of ideas, and it stays only
that. His words: "inspiration, not a solution" (60dc4566).

Its `LICENSE.md` is MIT plus the Commons Clause, which forbids redistributing its components
"as a ported version". This repository is public, MIT and open to forks. So **no React Bits
code goes in, whether pasted or translated line by line into Astro, CSS, SVG or canvas**. The
same holds for Animate UI, under the same clause.

The ideas behind each direction, and how this plan differs:

- **A: none taken.** React Bits' Grainient defaults to a `#120f17 → #fed7aa` sunset wash,
  which is exactly what this direction refuses. The warmth here is a tone, never a gradient
  (S01 of the design skill's anti-slop signs).
- **B:** Topography, LineWaves and Waves draw line fields from random fields in WebGL that move and
  answer the pointer. This one is drawn once at build time from the photo's measured band angle
  and wavelength. It holds still, has no script and no pointer reaction, and sits behind one
  card.
- **C:** DotGrid and Noise draw animated dot and grain fields on canvas or WebGL. This is a
  fixed set of dots in one SVG. LightRays was left out: rays from a point are a coloured glow
  (S04).

## Current state

- `src/layouts/BasicLayout.astro:473-502` holds the two token blocks, which `src/lib/palette.ts`
  reads as text at build time:

  ```css
  :root[data-theme='light'] {
      --background: #FAFAFA; /* grey-50 */
      --card-background: #F5F5F5; /* grey-100 */
      --card-border: #E5E5E5; /* grey-200 */
      ...
      --status-live: #A82334; /* primary-600 */
      --status-halo: #A82334; /* primary-600 */
      --brand-ink: #A82334; /* primary-600 — 6.52:1 on the card */
  :root[data-theme='dark'] {
      --background: #111111; /* darkslate-700 */
      --card-background: #171717; /* darkslate-500 */
      --card-border: #2C2C2C; /* darkslate-100 */
      ...
      --status-live: #F3A3AA; /* primary-200 */
      --status-halo: #F9CDD3; /* primary-100 */
  ```

- **The live dot is one component, `src/components/Pulse.astro`**, worn by the Now card and by
  `/training`'s current week. Changing `--status-live` changes both.
  `tests/build-output.test.ts` (around line 1397) asserts that the dot holds at least 3:1
  against its surface on every page that wears it. That test is this plan's contrast gate for
  the dot.
- **Below `md`, the portrait is painted behind the intro card's type, under a scrim**
  (`src/components/IntroCard.astro:291` and the `.intro-type` rule after line 315).
  `tests/mobile-hero-contrast.test.ts` holds that type at 4.5:1 against the worst pixel. That
  is why the ripple is drawn only from `md` up.
- **`src/lib/brand-mark.ts` is the only module in `src/` that writes a number of its own**
  (CLAUDE.md, "THE SITE HAS A BRAND MARK"). The texture module this plan adds is a second one,
  so step 3 corrects that sentence.
- **`DESIGN.md` and `design_tokens.json` are generated and committed.** `pnpm test:update`
  regenerates them, and `pnpm test` fails on drift (`tests/design-system.test.ts:147`).
- **The anti-slop lint is not yet in `./gate`** (the redesign's PR 4 has not landed), so step 8
  runs it by hand: `~/.claude/skills/design/scripts/slop_lint.py`.
  - S01 blocks a gradient between two hues.
  - S06 blocks a literal colour outside the token block.
  - S04 blocks a coloured glow.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Install | `pnpm install` | exit 0 |
| Types | `pnpm check` | exit 0 |
| Lint | `pnpm eslint` | exit 0 |
| Tests (builds first) | `pnpm test` | all pass |
| Regenerate DESIGN.md and design_tokens.json | `pnpm test:update` | the two files change only in the token values this plan sets |
| Anti-slop lint | `python3 ~/.claude/skills/design/scripts/slop_lint.py dist/index.html` | `0 block` |

## Scope

**In scope**:

- `src/layouts/BasicLayout.astro` (token values; C only: a new token)
- `src/lib/sky-texture.ts` (create; B: the ripple; C: the pebbles)
- `src/components/IntroCard.astro` (draw the texture)
- `src/content/design.ts` (one Do and one Don't about the texture, in the Colors section)
- `DESIGN.md`, `design_tokens.json` (regenerated, never hand-edited)
- `public/preview.jpg` (re-rendered by its recipe)
- `CLAUDE.md` (one sentence: the second module that writes numbers)
- `tests/sky-texture.test.ts` (create)

**Out of scope**:

- `--brand-ink`, `--accent`, `--sport-ride`, `--sport-run`, `--progress-*`, `--shadow`. The
  brand and the data keep their colours.
- `src/lib/brand-mark.ts` and every brand-mark placement. The mark is never redrawn or
  recoloured.
- Any animation. The texture is still.
- Any dependency. Adding simplex-noise needs his answer to question 2 first.
- The photo file, and any crop or trace of it.

## Git workflow

- Branch: `plan/050-sunrise`
- Conventional commits, one per step, for example
  `feat(design): warm the ground tokens towards the sunrise photo (plan 050)`.
- Push through `~/.config/bin/gh-bot git` and open one PR. It merges on green.

## Steps

### Step 1: Warm the ground tokens (A, B, C)

In `src/layouts/BasicLayout.astro`, set `--background`, `--card-background` and `--card-border`
to the proposed values in the token table, in both blocks. Replace each trailing comment with
its source, for example `/* sunrise: rock h 58, L .99 */`. Keep the selector shape, which three
readers depend on.

**Verify**: `pnpm check` exits 0. Then
`grep -c "FDFAF6\|F8F4EF\|E9E3DC\|13110F\|1A1715\|322C29" src/layouts/BasicLayout.astro` returns 6.

### Step 2: Give the live dot the sun's colour (B, C)

Set `--status-live` and `--status-halo` to `#C3610D` (light) and `#FEB556` (dark).

**Verify**: `pnpm test -- tests/build-output.test.ts tests/training-page.test.ts` passes. The
dot's 3:1 gate covers both pages that wear it.

### Step 3: Add the texture module (B; C adds pebbles in step 4)

Create `src/lib/sky-texture.ts`, exporting `rippleSvg(): string`. It must:

- **use a seeded generator** (mulberry32, seed `4350`), so every build writes the same bytes;
- **draw the photo's measures**: rows of short quadratic arcs along a band rising 28.3°
  (wave-vector angle 61.7°), spaced at a sixth of a wavelength of `0.154 × 1000` units, in a
  `0 0 1000 600` viewBox. Draw density highest at 45% of the height (Gaussian, σ 0.28) and
  rising to the right. Segments are 10–34 units, gaps 6–40, bulges 2–5;
- **leave a clear zone of one mark-width around the `<h1>`'s mark**: the top-left 12% × 20% of
  the viewBox;
- **stroke with `var(--card-border)`** at 1.5 with `vector-effect="non-scaling-stroke"`,
  `fill="none"`, and carry `aria-hidden="true"`, `focusable="false"` and
  `preserveAspectRatio="xMaxYMin slice"`;
- **contain no colour literal and choose no colour**, the same bargain `brand-mark.ts` makes.

In `CLAUDE.md`, change "the only module in `src/` that writes a number of its own" so that it
names both modules.

**Verify**: `pnpm check` exits 0.

### Step 4: The horizon band and the pebbles (C only)

Add `--horizon-sky` (`#EBF1F8` light, `#1C2128` dark) to both token blocks, and
`pebbleSvg(): string` to `src/lib/sky-texture.ts`: seeded dots, at most 131 in the same
viewBox. **Before drawing the band below `md`, read the STOP condition about the portrait.**

**Verify**: `pnpm test -- tests/palette.test.ts tests/design-system.test.ts` passes after
`pnpm test:update`.

### Step 5: Draw the texture behind the intro card, only where it may be (B, C)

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

### Step 6: Write the texture into the design system (A, B, C)

Add to the Colors section in `src/content/design.ts`:

- **one Do**: "Take a texture from the token that draws card edges, and draw it once, still,
  behind one card";
- **one Don't**: "Wash a ground with a gradient between two hues, or animate a texture".

Then run `pnpm test:update`.

**Verify**: `git diff --stat DESIGN.md design_tokens.json` shows only those two files changed,
and `pnpm test -- tests/design-system.test.ts` passes.

### Step 7: Re-render the share image

`public/preview.jpg` is a render of the intro card, and the card's ground changed. Follow the
recipe beside the gate in `tests/content.test.ts` (`describe("public/preview.jpg"`). It is
acceptance criteria: reproduce the composition, change nothing else.

**Verify**: `pnpm test -- tests/content.test.ts` passes. The new image's corner pixel matches
the new `--card-background` to within 2 in each channel.

### Step 8: Check the build, then check it is not a port

1. Run `pnpm test`: all pass.
2. Run the anti-slop lint: `python3 ~/.claude/skills/design/scripts/slop_lint.py dist/index.html dist/training/index.html dist/design/index.html`
   should report `0 block`.
3. On the 390 px home page (`pnpm preview`, Chromium, both themes), measure the largest paint
   and layout shift. The largest paint must not be the texture, and the shift must be 0.
4. **The not-a-port check.**
   1. Run `opensrc path github:DavidHDev/react-bits`.
   2. From the folders for Topography, LineWaves, Waves, DotGrid, Noise and Grainient,
      collect every identifier and numeric literal of 3 or more characters.
   3. Intersect them with `src/lib/sky-texture.ts`.
   4. In the PR body, list the intersection, which should be empty or only generic words such
      as `width` and `height`. Say in one paragraph how the module draws: a seeded arc field
      from the photo's measures, at build time. Then say why that is not a port of any
      React Bits component: no shader, no animation loop, no pointer handling, and no shared
      constants.

**Verify**: all four results are in the PR body.

## Test plan

Create `tests/sky-texture.test.ts`, starting with a line saying what the suite is for (the
docs-drift gate asks for one). It covers:

- `rippleSvg()` returns the same string on two calls;
- the string contains no `#` colour literal, and contains `aria-hidden="true"` and
  `var(--card-border)`;
- no arc starts inside the mark's clear zone;
- the built `/` carries the guard media query, and the `.texture` rule sits under `md`;
- for C only: the same three checks for `pebbleSvg()`.

Model it on `tests/palette.test.ts`.

## Done criteria

- [ ] `pnpm check`, `pnpm eslint` and `pnpm test` exit 0
- [ ] `slop_lint.py` reports `0 block` on the three built pages
- [ ] `grep -rn "react-bits\|reactbits" src/` returns nothing
- [ ] The not-a-port comparison is in the PR body
- [ ] `git status` shows only in-scope files

## STOP conditions

Stop and report if:

- the dot's 3:1 gate fails on any page in either theme;
- a test asks for a new design-system section, rather than lines in Colors: that moves the
  `/design` entrance ladder (see the note on 048 and 049 in `plans/README.md`);
- **C is picked and the sky band would sit over the portrait below `md`.** An opaque band hides
  the portrait there. Ask whether the band starts at `md`;
- the not-a-port intersection holds anything beyond generic words;
- any step seems to need the photo file, or a shape traced from it.

## Maintenance notes

- The texture's numbers come from one photo. If he picks another photo later, re-measure; do
  not tune by eye.
- The redesign's PR 4 will put the anti-slop lint into `./gate`. Step 8's manual run then
  becomes part of the gate.
- The review should check that the brand mark is unchanged: same function, same ink, same
  places.
