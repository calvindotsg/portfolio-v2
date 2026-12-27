# CLAUDE.md

## Project Overview

This is a personal portfolio website built with Astro, featuring a minimal
design. The home page is two columns and a block under them, and it scrolls: who he
is, his next event and his latest finish on the left, his year so far on the right, his work and what he
is building below both;
`/patches` is a wall of **every race he has entered**, in any year, drawn as bibs,
with a prerendered page per sport; `/training` is the same dataset drawn by year —
the year's totals against its goals, a bar for every month and week, and each event's own
box on the month it happened in. A **Finisher Patch** is a race completed and
earned, which is why the wall's headings say "events". **An outline is a bib with no patch on it,
and that is THREE different facts**, told apart by the word each prints: `Booked` or `Cancelled` in
the meta row, or `DNF` in the hero slot. See `patchState` in `projection.ts` and `.bib--dnf` in
`Patch.astro`.

**THAT OUTLINE IS ONE TREATMENT, AND THE TRAINING PAGE WEARS IT TOO.** A race that is not a patch
stands in an outlined box with its word on it, and a month or week still to come is a hairline with
the word `Ahead`. A day that has passed with nothing done keeps its grey channel and prints a dot, so
a rest week in March and a week in November are not one picture. See `TrainingCells.astro` and
`EventPatch.astro`.

**THE LIVE INDICATOR IS ONE COMPONENT.** `Pulse.astro` is a dot whose halo pulses three times when it
first comes into view and then stops, which is his choice. The training page's This week link wears it;
that week's own row further down wears the `still` form, with `aria-current="date"`, and `/design`
publishes it as Status Indicators. The halo moves only under `prefers-reduced-motion: no-preference`,
and `tests/build-output.test.ts` refuses an unconditional rule. The home page's Now line does not wear
it: that page's one moving moment is the 52-week chart's draw-in.

**THE RACES AND THE TRAINING ARE ONE DATASET.** A race's `recordings` and a `TrainingWeek`'s sessions
are the same Strava activities, so a race's kilometres are ALREADY INSIDE its week. The training page
stripes the part of a bar that was an event and never adds it (`src/lib/training-year.ts`, by Strava
id). Any figure that adds the two is the double count `src/lib/projection.ts` refuses at length.

**A race can be known TWICE and the bib prints both accounts without reconciling them.** Any bib that
is not booked carries a **ledger**, a DNF included. Each row is one source, that source's own distance
beside its own clock: `OFFICIAL 21.10 3:30:59` over `RECORDED 22.45 3:44:25`. The rule is that
**nothing a reader can divide crosses two sources**: a certified course and a GPS trace disagree by
design, and publishing that is the point. `OfficialResult` in `src/lib/race.ts` has the argument, and
`.bib-ledger` in `Patch.astro` the drawing, **including the two container arms that restack it as the
reader enlarges the text** to the 200% WCAG requires.

**The one scope rule**: the wall is the whole calendar; a goal card is `GOAL_YEAR`
alone. `EVENTS` feeds both, and `eventsInYear` in `projection.ts` is what keeps a
race booked for next November from paying off this year's required rate. Read the
block above it before giving either consumer the other's list.

## Commands

- **`pnpm-workspace.yaml` is pnpm's settings file and this is NOT a workspace** — read
  it before adding, removing or bumping a dependency. It turns peer auto-install off,
  so a package needing a required peer no longer gets one silently. It also holds the
  security `overrides`, each with its advisories and when to remove it. Settings do not go
  in `package.json`: pnpm ignores that field
- `pnpm test` — the change gate the sections below refer to. It runs `pnpm build`
  first (`globalSetup` in `vitest.config.ts` points at `tests/setup/build.ts`), so
  the `dist/` assertions have real artifacts; that setup honours `SKIP_BUILD=1` to
  reuse an existing `dist/` while iterating
- `pnpm eslint` and `pnpm check` — not `lint`, not `typecheck`; neither of those
  script names exists. The `build` job in `.github/workflows/ci.yml` runs all three (`check`,
  `eslint`, `test`), and both deploy jobs sit behind `needs: build`, so a red run of any blocks the
  deploy; separately, `build and test` is a required status check on `main`, so it also blocks the
  merge. **The required check lives in repository settings**, so no gate will notice if it is removed.
  `eslint` globs `src/**/*.{js,astro}` and `scripts/**/*.mjs`, so a clean run says nothing about the
  `.ts` files: `pnpm check` and the suite gate those. The scripts arm needs its own block in
  `eslint.config.js` with its own globals; widening the glob alone matches no config and reads as a pass
- `./gate` runs every check a pull request runs (the `build` job's steps, plus `dns.yml`'s
  `filter semantics`) and ends with one line, `GATE <passed>/<total> failed=<n> notrun=<n>
  needs-calvin=<reason|none>`; it exits 0 only when that line has nothing failed or not run.
  **It also runs rows that `ci.yml` does not**: the design skill's lint and its accessibility
  check over `dist/`, from a copy pinned under `vendor/` (its `SOURCE` names the commit). The
  `gate / linux` check runs the whole of `./gate` (`.github/workflows/gate.yml`, through the shared
  workflow in `calvindotsg/.github`; `scripts/gate/hosted.sh` sets up the runner).
  **That check is not required and does not gate the deploy.** `.github/mac-paths` lists the paths
  whose change still needs the gate on Calvin's Mac; it is empty. The lint reads its exceptions out of
  `DESIGN.md`, which is generated: author them as `LINT_EXCEPTIONS` in `src/content/design.ts`, never
  in the document. A waiver turns a rule off site-wide, so its reason must name every place the rule fires
- `pnpm preview` serves the built `dist/` directory locally on http://localhost:4321. The site is a
  static build with no adapter, and the deploy jobs upload the very `dist/` the suite asserted against.
  **A local preview is not those bytes**: `UMAMI_ID` comes from a repository variable, so the analytics
  tag renders without its id, and `src/lib/today.ts` stamps the day the build ran. Use the preview to
  check what you changed, and a preview deploy to check what will ship
- **`pnpm test` gates the prose too, and it is the only thing that does.**
  `tests/docs-drift.test.ts` **discovers** its subjects (`liveDocs` walks the tree), so a document
  added today is gated the moment it lands. **Which gate applies depends on what kind of document it is**:
  - a **current-state** document (this file, `README.md`, `CONTRIBUTING.md`,
    `scripts/README.md`, `plans/README.md`, every comment under `src/`) may state facts and is gated for
    accuracy: a path, a `pnpm` script or a configured name in backticks must exist, and this file must
    name every shortcut and how many there are, by **canonical phrase**: the number spelled out,
    followed by the word `shortcuts`, derived from `uno.config.ts`. Never edit that number by hand
  - `.devin/wiki.json` is a **standing instruction** for a wiki generator, read on every future run
    against code that has moved. It is gated for durability, not accuracy: **no counts, no component
    filenames, no exported constant names**, and every page it specifies must say where to derive those
    at generation time. Do not "helpfully" add a fact to it: delete the claim and name its source.
    **It is the only member of this class. Do not widen it**: run against the Markdown, its predicates
    flag prose those documents exist to carry
  - a numbered plan under `plans/` is a **proposal**: it is exempt from the three gates that check a
    name against the tree, and gated for everything else. `plans/README.md` is the living index and is
    gated in full. The argument sits beside `isProposal` in `tests/docs-drift.test.ts`
  - measurement and rationale are ungated everywhere; `plans/done/` is exempt as
    an archive. When one of these goes red, the document is what is wrong
- **`.claude/skills/` IS EXECUTABLE CONTENT, AND IS GATED AS SUCH**: a skill can run shell at load time,
  before the agent reads the policy in it. `tests/skill-guards.test.ts` holds what any skill may declare
  and what a merge-capable one must say. **A rule against a phrase is enforced by matching that phrase,
  so the document may not QUOTE the exception it refuses** — state the rule instead
- **A DOCUMENT THAT RESTATES A LIST THE CODE OWNS IS HELD TO THAT LIST.** `CONTRIBUTING.md`'s
  change-gate block is asserted against the steps in `.github/workflows/ci.yml`'s `build` job, in order,
  so a check added to CI reddens that document until it learns about it
- **A SUITE SAYS WHAT IT IS FOR, ABOVE ITS OWN FIRST `describe(`**, and one added without a reason is
  red. No document lists the suites, because that list would go stale
- **`pnpm test` does not cover the DNS zone**, so a green run is not evidence that a DNS change is safe:
  read the `plan` job's output for that. What a plan would do to `calvin.sg` is proved by
  `dns/test_filters.py`, which needs Python plus octoDNS and runs in `.github/workflows/dns.yml`
  and in `./gate`. `tests/dns-config.test.ts` guards that workflow's `if:` gates, `dns/config.yaml`
  and `dns/drift.sh`, and says nothing about the resulting plan

## Key Architecture Points

- **UI Components**: Astro components only — no client-side UI framework
- **Animation**: CSS animations only

### Styling System
- **UnoCSS**: Atomic CSS. `uno.config.ts` holds the icon safelist, the `blocklist`, the presets, and a
  `theme` key holding **only** the five breakpoints, restated in `rem`, which is load-bearing (see the
  note there). No colour or shadow token lives in `theme`; those are CSS custom properties in
  `BasicLayout.astro`.
  **The **six shortcuts** live in `src/lib/shortcuts.ts`**, with the prose that says what each one is
  for: the engine composes them and `src/lib/component-tokens.ts` publishes what each resolves to
- **The shortcuts are the site's kinds of control, in TWO WORLDS divided by loudness rather than by
  page: the plate is spent on a card's SINGLE ACTION and on nothing else**; everything that is chrome —
  getting somewhere, and setting a preference — is a chip. Each kind has one sentence:
  - `control-surface` — the plate, accent border, hover and press. No box, and
    nothing wears it directly
  - `control-cta` — that surface at the width of what contains it, holding a label
    and its mark centred as one legend: **this card's one action**. The home page
    draws it only when nothing is booked, as the next event block's way into the
    wall; `/design` draws it in every build as its specimen
  - `text-link` — **a link inside a run of words**: a company or project name in the Work block, and
    the year block's way to the training page
  - `chip-surface` — a hairline at a fraction of the ink, the bib's 2px corner, an
    opaque ground, NO plate. A base nothing wears directly
  - `chip` — that surface floored at 44px on both axes, holding a label set small
    and tracked wide: **a quiet control that names itself**. The wall's filter row,
    and every item in a page header
  - `chip-icon` — the same surface pinned at 44x44 for one mark: **one of a set, or
    a preference**. The who block's row of social links, and the theme toggle
    everywhere it appears

  There is deliberately **no plated box for a mark alone**: an action names itself in words.
  **A control PINS its box or FLOORS it, and which one is decided by whether its content comes from
  data**; `tests/control-geometry.test.ts` discovers every control from its own surface's signature in
  the shipped sheet and holds that line. The who block's row of controls groups its cells a fixed number
  to a row, and **this is a GROUPING, not a column count**: nothing reads a width. The count that is
  forbidden is the one a media query grants. Every link must carry a signifier a reader can perceive,
  and a gate in `tests/build-output.test.ts` walks every `<a>` on every page. A bib's stub is the one
  exception the gate names: a `.bib-stub-link` on a `.bib-stub` carries its signifier in the bib's own
  idiom — a mark, an imperative label and the perforation — rather than as a text link
- **THE SITE HAS A BRAND MARK AND IT IS NOT AN ICON.** A sunrise over a two-tone bar, authored as
  geometry in `src/lib/brand-mark.ts` — the only module in `src/` that writes a number of its own — and
  drawn from tokens `src/lib/palette.ts` reads out of the layout. `markSvg` NEVER CHOOSES A COLOUR: its
  caller supplies `ink` and `track`. **Its bar is LIVE**, filled to the average of the two goals' own
  fractions, not the sum of kilometres over the sum of targets, which is the cycling goal with a
  rounding error. It goes in FOUR places: the Who block's `<h1>`, at `0.875em`, because under 28px
  drawn the rays close against the dome (`tests/brand-mark.test.ts` holds that floor at every h1 size
  but one: he signed 26px on phones up to 25rem, so his name keeps one line); the favicon; the share
  picture; and `/design`'s specimen. It does NOT go in the page header, the 404 or the footer
- **The mark's bar is the one drawing that stands OUTSIDE the Data Visualization rules**, which require
  that a bar name its scale in words first: a browser tab has room for none. The Brand Mark section
  names the exception and the Data Visualization section points at it. Every placement WITH room takes
  the caption: the Who block's mark prints the figure and its scale in its accessible name.
  `public/favicon.ico` is a raster this build cannot redraw, so its fill is frozen at the designed
  proportion and documented as frozen
- **THE FILL IS DRAWN EVERYWHERE AND PUBLISHED NOWHERE**, because `design_tokens.json` is committed and
  asserted byte-identical to the route it renders from. Anything in it that moves when the nightly bot
  rewrites `src/data/strava-progress.json` goes stale in a pull request with no toolchain to regenerate
  it, and blocks every nightly behind it. So it carries `MARK_GEOMETRY` and the size ladder and no
  reading. `tests/design-tokens-carry-no-reading.test.ts` holds the line by mocking the bot's JSON.
  **The rule generalises past the mark**: a committed rendering may only derive from source a person
  edits in the same change
- **The `components` token group is PUBLISHED.** "The source is Astro, nothing mounts" is a fact about
  the EXPORTED BUNDLE, kept in `src/lib/design-doc.ts`, not about this group: it is a map of style
  tokens, which `src/lib/component-tokens.ts` derives by asking UnoCSS what each kind of control
  resolves to. A shortcut whose name another shortcut composes is a BASE and is refused. `typography`,
  `spacing` and `rounded` stay omitted, because this site has no such scales
- **THE SHARE CARD IS ONE FUNCTION, AND EVERY CONSTRAINT ON IT BELONGS TO SOMEBODY ELSE'S FEED.**
  `cardHtml` in `src/lib/share-card.ts` returns an HTML string and `/design` embeds it as a specimen.
  **This repository owns the card's DESIGN only** (ruled 2026-09-27): real sessions are drawn by the
  training wiki, `hermes-training-wiki`, whose `tools/bft_card.py` ports this layout and reads the
  published tokens and mark. So nothing here renders a PNG, reads the private protected-name list, or
  carries the studio's real observed labels — do not add them back. **The module may not contain a hex**:
  colours come from this site's tokens. Four rules are not taste:
  - **The brand chip goes TOP-RIGHT.** Strava overlays its own attribution chip on the top-left of every
    activity photo, so top-left belongs to Strava
  - **The type floor is 20px at 1080**, because the card renders about 350pt wide in a feed, so a step
    arrives at roughly a third of its drawn size
  - **THE CARD AND ITS DESCRIPTION ARE DISJOINT.** No fact may appear on both but the session code (a join
    key) and the publisher's name (a citation). `tests/share-card.test.ts` runs both real renderers,
    never a fixture, and asserts the intersection. Its word-overlap proxy **excludes the quote**
  - **The `/design` specimen is INVENTED and the page says so**, because the page's lede claims everything
    is real. It is shaded from its class type on purpose: a session with its movements published lights
    nearly every group, and the two fills stop being distinguishable
- **`src/lib/anatome/` is vendored MIT data, taken from `HichamELBSI/react-native-body-highlighter`**, not
  from `Rippy1911/anatome`, which redistributes the same paths under Apache-2.0 with a `NOTICE` that must
  be reproduced. **No Apache text may appear under that directory and `tests/body-map.test.ts` asserts
  it by name**; the argument lives in `README.md`. Anatome's exercise photography must never be
  vendored: its origin is unverified and it is not cleared for redistribution
- **A hover style must need a pointer to produce it.** A touch browser applies
  `:hover` on tap and holds it until the reader taps elsewhere, so every `hover:`
  utility is emitted inside `@media (hover: hover)` by the `hover-needs-a-pointer`
  preset in `uno.config.ts` — which **must stay above `presetWind3`**, since
  variants resolve in preset order and below it the guard silently emits nothing.
  A hand-written `:hover` carries the guard in its own prelude and must be split
  from any `:focus-visible` it shares a selector list with, because that one is a
  keyboard indicator every device needs. `tests/build-output.test.ts` enforces this
  as a universal with no carve-outs
- **A press must be drawn, and must outlive the finger** — two gates in `tests/build-output.test.ts`
  fail the DEPLOY, not just the suite. Any `:active` that paints ink must also carry `transition-none`
  (both shortcuts transition `color` over 300ms, so a ~100ms tap shows a third of a bare press ink), and
  any press on a link the inline script would hold needs a `[data-leaving]` twin touching at least one of
  the same properties. **`data-leaving` is an ATTRIBUTE, never a class**: as a class it would redden the
  orphan gate on a correct build. The twin may differ from the press where holding it would be wrong —
  the current sport chip is the one case. Held-eligibility is derived from the script's own refusals
  (`target="_blank"` is what excludes every link on a bib), so it follows the markup rather than a list
- **Text-relative sizing**: every breakpoint and the control box are font-relative, and no block on the
  home page has a height, so the page grows with the reader's text instead of clipping it. The home
  layout suites forbid an absolute length in a breakpoint and an absolute *height* inside a block, the
  control box included; only `tests/control-geometry.test.ts` gates that box's width. **A box is not
  enough on its own**: the events control must also let its label break, gated by
  `tests/rendered-html.test.ts`. Read the rationale before re-pinning one to pixels
- **Theme Support**: dark/light mode via CSS custom properties on
  `:root[data-theme]` in `src/layouts/BasicLayout.astro`; that block's header
  comment defines each token's role and the progress-bar polarity rule — read it
  before changing a colour. The active theme is written to `<html data-theme>`
  by an inline `<script is:inline>` in `<head>` before first paint.
  **Those two blocks are also READ AT BUILD TIME, as text, by `src/lib/palette.ts`**,
  which is what lets `/design` and `DESIGN.md` print what each token IS without a
  second home for any value. Their selector shape is therefore load-bearing for
  three readers rather than one — that module, `themeTokens()` in
  `tests/design-system.test.ts`, and `.design-sync/prepare-css.mjs` — so
  de-anchoring `:root` or moving the block retargets all three

### Layout Hierarchy
- `src/layouts/BasicLayout.astro` wraps every page
- **`src/components/PageHeader.astro` is the site's chrome, and it is ONE component.**
  The layout renders it from a `header` prop: the way back, the
  markdown twin where the page has one, and the theme toggle, every item drawn as a
  chip. `/design`, the wall and the training pages carry it; **`index.astro` does not**, because
  the home page keeps its chrome in the who block (the theme toggle beside the name), and the
  404's holds the theme toggle alone, because its way back IS its content.
  A new page gets the header by setting the prop; do not draw a way
  back by hand, or the pages drift apart on what their chrome holds, such as whether a
  reader can change theme.
  **The header is a sibling of `<main>` and never a descendant, because that is what makes it a `banner`
  landmark**: nested inside `<main>` it is silently demoted to a generic box, nothing renders
  differently, and only `tests/page-header.test.ts` notices
- `src/pages/index.astro` — layout C2 (his pick, record 826a80e8): two columns, then one block under
  them. **Nothing on it has a height and the page scrolls by design**, which is what WCAG SC 1.4.12 and
  1.4.4 ask. Read the note in `index.astro` before putting a height, `max-height` or a clipping row track
  back on `<main>`. **The HTML order is the phone order at every width** (who, year, next event):
  desktop only places the three blocks by grid area, as the signed mockup v12b draws them, and never
  moves markup. The second row is a bare `1fr`: `tests/page-fit.test.ts` allows that track and refuses
  `minmax(0, 1fr)`, whose floor is zero
- **The right column is the YEAR, and it leads with the WEEK as well as the fraction.**
  `components/YearSoFar.astro` draws "{year} so far" as a swim, cycling and running row
  on one shared grey channel (`--track`) with each sport's `--chart-*` fill and a tick at the
  goal, then `components/YearScrub.astro`, the last 52 weeks with ride up and run down, then a text
  link to `/training/`. **All the bars share one scale, and it stretches when a sport
  passes its goal** (`src/lib/year-so-far.ts` has the arithmetic). **The 52 weeks are a fieldset of
  radios and that is the control**, so the chart works with no script and from the keyboard. Its draw-in
  is the page's one authored moment, so nothing else on the site has an entrance. The link reads "Every
  year, week by week →", the owner's own words (record 7217bc7c, 14 December): his words win over
  `/training`'s own heading, and that link is not an `.events-link`, so no gate pairs the two
- **THE NEXT EVENT BLOCK IS A DECK WHILE RACES ARE BOOKED, AND A PLATE ONLY WHEN NONE IS.**
  Each booked race is a card, soonest first. **`raceHref` in `src/lib/finishes.ts` is the one
  place that knows where a race's card opens**: its own box on its year's training page
  (`#<anchor>`, the id `raceAnchor` in `src/lib/race.ts` gives it). Under
  it stands the same deck of finished races (`LatestFinish.astro`, sharing `Deck.astro` and
  `EventTitle.astro`), where a tour's legs are one card: `tour` on a race joins them. With nothing booked
  the block prints that and keeps the "My events" plate under it, the orchestrator's presentation choice
  of 20 December. `tests/build-output.test.ts` holds each card's fragment to a race's box on the page it
  names. **Neither is what keeps the wall reachable**: the reachability walk follows no href carrying a
  fragment, so it goes `/` → `/design` (the footer's way in) → `/patches`, and `/design` would hide the
  loss of the home page's way in. The heading gate pairs the plate with the wall's heading wherever it is
  drawn, `/design`'s specimen included. The who block (`IntroCard.astro`) holds no plate
- `src/pages/404.astro` — the answer to a URL the site does not have, and the only user of
  `BasicLayout`'s `noindex` prop, which flips the robots directive to `noindex, follow` **and** drops the
  canonical and `og:url` together. Without it Cloudflare Pages serves `/index.html` with a 200 for an
  unknown path. Two gates in `tests/build-output.test.ts` name it as their one exemption, because it is
  in no sitemap and nothing links to it, so a second unreachable page fails
- `src/pages/patches/[...sport].astro` — the patch wall. One rest-parameter route prerenders three pages
  (`/patches`, `/patches/cycling`, `/patches/running`), so filtering by sport is a real URL rather than
  client state. Whether a bib is earned is DERIVED every build (`patchState` in `projection.ts`) **from
  facts the build can see**, and must never become a stored `done` flag. The ONE fact no build can see is
  an abandonment, so that one is TOLD, as `RaceEvent.outcome`; read the note on the field before adding a
  second
- `src/pages/training/[...year].astro` — one page for each year, from the first event entered to the
  last one booked. **THIS YEAR IS SERVED TWICE**, at `/training/` and at `/training/<year>/`, so a
  race's address never moves when the year turns; the second names the first as its canonical
  address, and `ownPages` in `tests/helpers/pages.ts` is the list without it. "This year" is
  `GOAL_YEAR`, so this page and the home page turn over in one build.
  **EVERY SUM IS BY A SESSION'S OWN DAY**, never by the week file it is stored in. An ISO week can
  cross two months or two years; it is then drawn in both, each half holding its own days, so the
  months add up to the year. That is also why This week on 1 January counts only from the 1st.
  `src/lib/training-year.ts` is the model, pure, with the day and the data as arguments;
  `TrainingYear.astro` lays it out. **On a phone one sport is drawn at a time**, its bars, its tags
  and its events, chosen by a radio, and an address that names an event opens that event's sport.
- **Each training page has a markdown twin, and it takes TWO endpoint files.**
  `src/lib/training-doc.ts` writes it from the same model; `src/pages/training.md.ts` answers
  `/training.md` and `src/pages/training/[year].md.ts` answers the rest. Type a distance, a clock or
  a state word there rather than deriving it and it is a second home nothing will notice.
- **`public/_redirects` is configuration Cloudflare Pages executes**, and a rule in it wins over a
  file at the same address. It holds the addresses the site used to have. `tests/build-output.test.ts`
  refuses one that would hide a page or lead nowhere.
- **WHAT ONLY A BROWSER CAN SEE IS `scripts/gate/browser.mjs`, a row of `./gate`.** A bar with no
  colour, a bar at half its width, a focus outline that is gone, sideways scroll on a phone and blocks
  in the wrong order all pass every other test here, because the markup and the sheet are each right.
  `--prove` breaks each one on purpose and fails unless the check catches it.
- **Each of the wall's three URLs has a markdown twin, and it takes TWO endpoint files to serve them**:
  `src/pages/patches.md.ts` answers `/patches.md` and `src/pages/patches/[sport].md.ts` the two sport
  walls, because no single file under `patches/` can also emit `/patches.md`. `src/lib/patch-doc.ts`
  renders both and restates nothing: derive a distance, a clock, a count or a state word, never type it.
  It carries what `llms.txt` deliberately does not —
  **every source that has an account of a race, each keeping its own distance beside its
  own clock**
- **The site has TWO clocks and they answer different questions.** `UPDATED_AT` is
  the bot's stamp — "the day the kilometres last MOVED", frozen on purpose when they
  do not — and it stays on the dateline and the required rate, whose numerator and
  denominator must age together. `BUILD_DATE` (`src/lib/today.ts`, the one place in
  `src/` that reads a clock) is what day it is, and the calendar questions take it, the goal year included
  (`goalYearOn` in `src/data/goals.ts`; `tests/new-year.test.ts` asks both sides of midnight):
  `patchState`, `patchWall`, `patchesEarned`, `nextRace`. Using the stamp for those freezes the wall and
  the countdown while the owner rests. **`tests/clock-split.test.ts` holds the split** and mocks the
  bot's JSON on purpose, because the two clocks agree on most days. Mutate one default at a time when you
  touch this: flipping all four at once only proves the union is covered
- **A race with BOTH `elapsed_time` and a `recordings` entry is finished because it was run**, whatever
  the clock says: that pair is the only way a race can be recorded on the day it happened.
  **`bookedAhead` books ONLY what the wall calls `booked`**, and it asks `patchState` rather than
  re-deriving the reasons, so the card never promises kilometres the wall says are not coming. Recording a
  race you have just run is a two-step edit, and **which step goes first depends on whether the race is
  already in `EVENTS`**: a race not yet listed — fetch first
  (`gh workflow run strava-progress.yml -f dry_run=false`), then add it; a race already listed — add the
  recording first and let the cron follow. Fetching first on an already-listed race counts its distance
  twice. Read the note above `EVENTS` in `src/data/races/index.ts` before doing either, and
  `hasRecording` in `projection.ts` for why the pair means "run"
- **A race can be recorded as MORE THAN ONE Strava activity, and the bib's shape follows the count.**
  Count the rows rather than trusting any sentence about how many there are; being split and being a DNF
  are INDEPENDENT. The race's distance is the summed METRES converted once by `raceKm`, not the sum of the
  parts' printed figures, which each round down; its `elapsed_time` is first start to last stop, never the
  sum of the parts, because elapsed already contains stops. Each part's own figures are printed on its own
  link, so no link promises the bib's summed hero; see `Recording` in `src/lib/race.ts`
- **NO BIB IS EVER THE ANCHOR. Every destination is a line on the stub**, because a race can have a
  results sheet as well as a recording, and anchors do not nest. `race_name` in `src/content/races.ts`
  gives every stub link an accessible name carrying the race and its date; without it, the links on a wall
  are indistinguishable to a screen reader. **The results link goes ABOVE the Strava one**, because the
  sheets render for a logged-out visitor and every Strava link on the wall is a login wall. See
  `Patch.astro` for the whole argument

## Content Management

**Site content is split BY KIND, not by page.** The copy is under `src/content/`, the authored goals and
the races under `src/data/`, and `src/lib/goal.ts` is what the cards actually read: it derives `GOALS`
from the authored figures and is the only thing that applies the clamp. **Each module's own head says
what it holds; read that rather than a list here.**

**`src/content/` IS A NAME ASTRO RESERVES**, as the home of *content collections*, and this repo uses it
because that is not switched on: with no `src/content.config.ts` and no `src/content/config.ts` present, a
plain `.ts` module there is ordinary source. **The day anyone adds a collection config, that stops being
true**, and these modules move rather than the collection. Do not add one without reading this first.

The entries below are the ones carrying non-obvious constraints:
- `WELCOME`, and everything else the Who block renders: **`public/preview.jpg` is a signed picture of the
  same facts**, and it is both README's hero and the site's `og:image`. Nothing builds it, so
  `tests/content.test.ts` fingerprints what it depicts — his lines, the brand mark's accessible name and
  the portrait's bytes — and editing any of them reddens the suite until the picture is made again. **The
  composition is beside that gate and is his**: a new one goes to him first. A restyle still slips past.
  The `<h1>` opens with the brand mark, not an icon; `mark_label` in `WELCOME` is its accessible name,
  carrying the figure and its scale
- `CAREER[0].job_name`: the site's only record of the current job. Most surfaces derive from it;
  `README.md`'s lede and `public/resume.pdf` are typed copies. The README is gated. **The PDF is gated in
  HALF**: `tests/content.test.ts` holds its declared `/Title` to this value and refuses a title from
  further down the list. Its BODY text is unreachable from here and is still owed by hand on every
  re-export
- `NEXT_RACE`: the countdown ladder and the control's label — width-budgeted,
  and the label is also the heading of the page it opens; see the note there
- `EVENTS`: every race entered, in any year, collected from `src/data/races/` by the `index.ts` beside
  them — read by both the projection and the patch wall, at two different scopes (see the rule above).
  Adding a past race is writing one module: `elapsed_time` and `recordings` are optional, so a race
  remembered without a recording is still a complete bib. **A race is one of TWO SHAPES and the type
  enforces it:** recorded, carrying each activity's `metres` exactly as the API's `distance` reported
  them, or booked, carrying no recordings. Every consumer reads `raceKm`, which rounds the metres DOWN to
  two places, Strava's own rule, in one line in `kmFromMetres`. **WHETHER an offline run catches a mistyped
  `metres` depends on the race's YEAR**: a row inside `GOAL_YEAR` feeds the published figures, so
  `tests/derived-figures.test.ts` reddens on it. A past-year row is green everywhere; only
  `tests/strava-verify.test.ts` reads the API, and it is opt-in.
  **`advertised_km` IS THE ORGANISER'S DISTANCE AND MAY SIT BESIDE THE METRES**, because the pair is the
  ledger's whole subject. The PRECEDENCE lives in `raceKm` — the metres win wherever both exist — and
  `tests/content.test.ts` names the rule. `official` may only appear beside an `advertised_km`; the
  `Documented | Undocumented` pairing is what says so.
  **EVERY FIELD `RaceEvent` DECLARES ALSO HAS A DECLARED ORIGIN**, in `src/lib/provenance.ts`, which
  carries the site's position on Strava's API Policy; `tests/data-contract.test.ts` holds the two together
  in both directions. **That module is INTERNAL: nothing renders it**, and a gate walks the built output to
  keep it that way. An origin names the original source of record and never a store the fact passed
  through, so `src/data/strava-progress.json` is not a legal value — read the rule at the top of the file
- `PATCHES`: the wall's own prose, one lede.
  Its heading is `My events`; "patch wall" survives in the URL and the metaphor, not as a
  visible title
- `src/content/design.ts`: the one authored description of this design system, and every surface that
  publishes it is a rendering of that module rather than a second copy. `tests/design-system.test.ts`
  holds each rendering to the module in BOTH directions; the smaller subset the design agent's document
  carries is DECLARED in `src/lib/design-doc.ts`, with the reason for each drop. **The system publishes
  what it DOES and what it CALLS things alongside what it looks like**, as ordinary sections rather than
  an appendix. No section may restate another: a line belongs where it was first written down.
  **EVERY SURFACE CALLS A SECTION THE SAME THING, AND THAT THING IS THE INDUSTRY'S WORD RATHER THAN THIS
  SITE'S**, because a heading is a lookup key; the prose under it still says `a mark`, `a press`, `a word`.
  The content module authors the names, never a mapping in the renderer. **A SECTION'S KEY IS NOT ITS
  HEADING and does not follow it**: the key is a public `#design-<key>` URL, so `palette` still addresses
  the section headed `Colors`. The argument is in `src/content/design.ts`

## Plans

`plans/` implements the **improve** skill pipeline from `github.com/shadcn/improve`;
`plans/README.md` is the living index and the first thing to read before writing or
executing one. The pipeline itself — the template, the file naming, the numbering rule, the
advisor/executor split — is read from upstream and never restated.

**What this repo writes down is only what upstream cannot say**, and that list lives in
`plans/README.md` rather than here.

## Memories

- Any user configurable variable belongs in one of exactly three places: a
  GitHub repository secret, a GitHub repository variable, or the repository's own
  content — `src/content/` and `src/data/`, which count as ONE home because the
  split between them is by kind rather than by who may edit it. Scripts and
  workflows hold no configuration of their own — see README.md "Configuration".
