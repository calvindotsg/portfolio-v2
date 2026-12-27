# Implementation Plans

The living index: what a new `improve` run needs before it audits anything. Read it first.
What this page said up to 27 December 2026 is in `git show 313f5fb:plans/README.md`.

## What governs this directory

`plans/` implements the **improve** skill pipeline from `github.com/shadcn/improve`.
Read it rather than this file for the pipeline itself — the plan template, the file
naming, the numbering rule, the advisor/executor split and the audit workflow all
live there and are deliberately **not** restated here. A copied convention goes stale
in silence, which is the failure `.devin/wiki.json` exists to record.

    pnpm dlx opensrc path shadcn/improve

then read `skills/improve/SKILL.md` and `skills/improve/references/plan-template.md`.
The closest in-tree exemplar of the template is [`done/015-automate-goal-progress-from-strava.md`](done/015-automate-goal-progress-from-strava.md).

What follows is only what is **local**, and therefore cannot be derived from upstream:

- **Completed plans move to [`done/`](done/README.md).** Upstream leaves them in place
  carrying a DONE status; this repo does not. The archive is exempt from the prose gates.
- **A finished run adds one table row here, and no log.** Its review, measurements and
  mutation runs go in its pull request. A rejected idea gets two lines at most, and a
  resolved item is removed. `tests/docs-drift.test.ts` holds both pages to a line limit.
  This replaces the older rule that everything is "archived permanently" (Calvin, 27
  December 2026, record fc8e2dc4).
- **This repository overrides the user-level plan lifecycle.** The global instruction
  is that plans are drafted in a home directory; here they are written into `plans/`.
- **A numbered plan is a proposal, and the suite treats that as its own document class.**
  It is exempt from the three gates that check a name against the tree that exists —
  paths, `pnpm` scripts and configured values — because a plan names the tree it intends
  to create. This file is not a proposal and is fully gated; so is everything else. The
  reason lives beside the predicate in `tests/docs-drift.test.ts`, not here.
- **A plan never waits outside `plans/`.** If a plan cannot land green because the change
  it depends on has not shipped, ship that change first — do not stage the plan somewhere
  gitignored, where it would not travel with a branch, appear in a PR, or survive a fresh
  clone. That was tried while closing this very gap and it is what the exemption above
  replaced.
- **"Your reviewer maintains `plans/README.md` — do not edit it" has ONE condition-triggered
  carve-out, and plan 021 is why.** This file is gated in full, so a plan that renames or
  deletes something this file names in backticks makes it red *as part of the change*, and
  the executor then has no green branch: obeying the instruction fails the plan's own "all
  pass" criterion. Where that happens the executor still leaves the file alone and says so;
  the **reviewer** makes the smallest edit that retargets the reference, in its own commit,
  named in the PR body. The status table and the archive stay the reviewer's alone either
  way. A plan whose steps redden this file without saying who fixes it is a plan defect,
  not an execution one.
- **A green run says nothing about a plan file.** The suite does not check a plan's names, so review
  does. Read a plan's code against `CLAUDE.md` before typing it, and measure its premises.
- **A plan states no absolute suite total.** Each one measures its own baseline, so plans that touch
  different files can run at once.

## If you are starting a new run

- **The next number is one below the last row of the execution table.** Do not
  restart at 001 and do not reuse a number; the table is the only thing that knows,
  which is why no figure is written here.
- **Do not audit the rejected findings again.** They are below.
- **Measure every number in the run's prompt before you use it.** Each past run's prompt carried a stale one.
  Every failure in one run came from a plan believing something about the repo that had stopped being true —
  not from bad code.

## Execution order & status

| Plan | Title | Priority | Effort | Depends on | Status |
|------|-------|----------|--------|------------|--------|
| 001 | Establish a regression safety net | P1 | M | — | **DONE** (`6b2cfde`) |
| 002 | Prerender the site and delete the SSR adapter | P1 | M | 001 | **DONE** (`32071fe`) |
| 003 | Delete the client runtime: Svelte and motion out, CSS in | P1 | M | 002 | **DONE** (`621dd5a`) |
| 004 | Fix the rendered-output defects, and assert each one | P1 | M | 003 | **DONE** (`ef0da28`) |
| 005 | Delete dead configuration and template cruft | P2 | S | 004 | **DONE** (`255dbca`) |
| 006 | Replace astro-icon with UnoCSS presetIcons | P2 | S | 005 | **DONE** (`ad7c5bf`) |
| 007 | Correct the documentation and shipped metadata | P3 | S | 006 | **DONE** (`759ed8f`) |
| 008 | Serve the portrait at device resolution | P2 | XS | 002, 004 | **DONE** (`b14287d`) |
| 009 | Refresh the lockfile in-range, clearing 9 of 10 audit advisories | P2 | S | — | **DONE** (`c00dd73`) |
| 010 | Harden the layout head: no-JS default theme, dead og:image fallback, social-tag assertions | P2 | S | — | **DONE** (`1f06c27`) |
| 011 | Migrate every emoji to a UnoCSS presetIcons icon | P1 | M | — | **DONE** (`7950203`) |
| 012 | Remove the no-op UnoCSS classes and lock the class↔rule pairing | P2 | S | 011 | **DONE** (`6f0e24c`) |
| 013 | Fix the entrance-stagger off-by-one and lock the ladder to the card count | P2 | S | 012 | **DONE** (`8036d3c`) |
| 014 | Assert the Now card and Career dates/company survive the render | P3 | S | 011 | **DONE** (`b7439e7`) |
| 015 | Automate goal progress from Strava | P2 | M | — | **DONE** (`a4b419b`) |
| 016 | Stop shipping rationale comments in the built HTML | P2 | S | — | **DONE** (`c3734b1`) |
| 017 | Clear the clearable brace-expansion HIGH with an in-range lockfile refresh | P2 | S | — | **DONE** (`6647c31`) |
| 018 | Let a plan live in this directory again, and record what governs it | P1 | S | — | **DONE** (`232f751`) |
| 019 | Generate the projection's derived figures instead of writing them by hand | P1 | M | 018 | **DONE** (`14d652e`) |
| 020 | Make each race its own module, so adding one is adding a file | P1 | L | 019 | **DONE** (`46119ae`) |
| 021 | Split the copy out of `constants.ts` and delete the file | P2 | L | 020 | **DONE** (`4bf156d`) |
| 022 | Separate the data contract from behaviour, and promote the Strava tooling | P2 | L | 020 | **DONE** (`a00c819`) |
| 023 | Sweep the prose references no gate catches | P2 | M | 019, 020, 021, 022 | **DONE** (`5b9c794`) |
| 024 | Refresh the lockfile in-range, taking the audit from eight highs to two unpatchable ones | P1 | S | — | **DONE** (`c2558be`) |
| 025 | Assert what forced colours PAINT a mark, not merely that some rule reaches it | P2 | S | — | **DONE** (`4b9d5ea`) |
| 026 | Close the bare-filename gate's case gap, and give a foreign name a list of its own | P2 | M | — | **DONE** (`557af8f`) |
| 027 | Retire the fork premise, and govern all three dependency surfaces | P1 | M | — | **DONE** (`8e91ec2`) |
| 028 | Close the step-guard hole, and decide the two held major bumps | P1 | M | — | **DONE** (`c941e3a`) |
| 029 | Build the gated artifact in production mode, and bound the deploy step | P1 | S | — | **DONE** (`eae05af`) |
| 030 | Make every workflow gate cover every workflow | P1 | M | 029 | **DONE** (`85d5ff3`) |
| 031 | Validate what the two script seams accept | P2 | M | — | **DONE** (`6f8fbfe`) |
| 032 | Correct the reasons, and make the vacuous gates bite | P2 | M | 030 | **DONE** (`4583bd1`) |
| 033 | The six remaining hardenings | P3 | S | 029, 030 | **DONE** (`cca3d8b`) |
| 034 | Govern the origin, not just the artifact | P1 | M | 029, 030 + zone preconditions | **DONE** (`5b90ed0`) |
| 035 | Serve /.well-known/security.txt, and link it from SECURITY.md | P2 | S | — | **DONE** (`3f1d582`) |
| 036 | Serve the design system as a page, and generate the agent's copy from it | P2 | M | — | **DONE** (`f052f68`) |
| 037 | Serve the design system as markdown, in the repo and on the web | P3 | M | 036 | **DONE** (`0f923c4`) |
| 038 | Publish the chip, put one header on every page but the home page, and give the wall a markdown twin | P2 | L | 036, 037 | **DONE** (`0e78e22`) |
| 039 | Give the home page two tiers of control, and retire the icon plate | P2 | M | 038 | **DONE** (`b1eea8a`) |
| 040 | Hold all three renderings to their one source | P1 | M | — | **DONE** (`eb09d90`) |
| 041 | Publish a token's two values, not just its role | P2 | M | 040 | **DONE** (`a0be477`) |
| 042 | Redraw `/design` as a ledger sheet | P2 | L | 041 | **DONE** (`b3e4837`) |
| 043 | Publish the three sections the system never wrote down | P2 | M | 040, 042 | **DONE** (`71142d7`) |
| 044 | Make the spec conform to the format it claims | P3 | M | 041, 043 | **DONE** (`ed35e5f`) |
| 045 | Fetch the weekly training series, and store the sessions rather than the totals | P1 | L | — | **DONE** (`30e38d9`) |
| 046 | Draw the year as one spine, with the races on it | P1 | L | 045 | **DONE** (`35a47ca`) |
| 047 | Let the goal card lead with the build, and point its one plate at the spine | P2 | M | 045, 046 | **DONE** (`b47b120`) |
| 048 | Give the site a brand mark, wear it, and publish it | P3 | M | — | **DONE** (`4a3a78e`) |
| 049 | Make the share card a real component of this design system | P3 | L | 048 | **DONE** (`8baa79a`) |

Status values: TODO | IN PROGRESS | DONE | BLOCKED (with one-line reason) | REJECTED (with one-line rationale)

## Decisions that still bind

- **The repository stores training sessions, not weekly totals.** A total is derived, and the rules it
  derives from have moved before. A stored total would go stale without a sign.
- **Nothing queries Strava at page load.** The only caller is a script in GitHub Actions that commits
  typed files. That also keeps an agent on the repository side of Strava's API Policy §5.3.
- **No Content-Security-Policy, and no other header a one-page static site does not need.** There are no
  forms, logins, cookies or user input. An audit once reported a hash-based `script-src` working here,
  and nobody has reproduced it. Rocket Loader, the old obstacle, is off (`dns/EDGE.md`). Measure it on the
  live site, with a control that fails on wrong hashes, before changing this in either direction.
- **`main` has branch protection and requires `build and test`.** This directory once declined that,
  because a pull request opened with `GITHUB_TOKEN` starts no workflow and would wait forever. The nightly
  now opens it as the `calvindotsg-release` GitHub App, whose events do run CI. See
  `.github/workflows/strava-progress.yml`.
- **One pipeline, and what gates is what builds.** The deploy jobs in `.github/workflows/ci.yml` publish
  the `build` job's artifact and never rebuild it.
- **The design agent's character budget is not raised to fit more text.** It is somebody else's context
  window; its source is beside it in `tests/design-system.test.ts`.
- **A check that cannot reach the path it names is not a check.** `lint-staged` runs only in
  `.husky/pre-commit`, so CI cannot prove an upgrade of it. Run it by hand twice: once as configured, and
  once with a task that really modifies the staged file, because no eslint rule here is fixable. This is
  the standard the dependabot-review skill uses.
- **Netlify is gone since 2026-07-30.** The host is Cloudflare Pages, and DNS is in git under `dns/`. The
  apex and `www` records are ordinary hand-managed records, not Cloudflare's own.
- **When a hostname serves something you did not intend, read the custom-domain list before the rules
  list.** `www` was attached to the Pages project, and a redirect rule only hid that.

## Findings considered and rejected

Do not raise these again without new evidence. The full arguments, with their measurements, are in
`git show 313f5fb:plans/README.md`.

### The training series (2026-08-27)

- **Weeks as bibs in the `/patches` grid** — a grid cannot show a ramp, a taper or a gap.
- **Each race as a chapter of its build** — training that leads to no race would have no home.
- **Two separate pages, cross-linked** — no figure could span both datasets without a second home for one.
- **A countdown on the goal card** — it is empty after the last race of the year.
- **Astro content collections for the weeks** — needs a root config that would claim all of `src/content/`.
- **An incremental fetch from a watermark** — it cannot see an edited or late activity; a full year is
  two requests.
- **Year totals summed from sessions** — they come from Strava's own totals; the sessions cross-check them.

### The `/design` rethink (2026-08-26)

- **A sticky side rail** — it spends a quarter of the measure on furniture and does nothing below `lg`.
- **A wall of specimen tiles** — a tile has no room for a sentence, or for a token's two values.
- **A scroll-spy on the section index** — client state, on a site that ships almost no script.
- **Letting a subtree wear the other theme** — the theme selector has readers outside the suite, and
  deriving both values at build time removed the need.
- **Reading values with `getComputedStyle`** — a further script, and nothing in the markdown twin.
- **A copy button beside each value** — needs script; the value is already selectable in one gesture.

### The control-vocabulary review (2026-08-26)

- **A plated header row** — the plate marks a primary action, and a dozen of them dilutes it.
- **A `Copy page` split button with a menu** — the largest client code here, with third-party links in it.
- **Copying as a prompt for a coding agent** — it copies what the markdown link already is.
- **A skip link in the header** — three items and ARIA landmarks already satisfy WCAG 2.4.1.
- **A breadcrumb** — the site is two levels deep.
- **Labels on the six intro-card destinations** — three lines in a 339px column.
- **A neutral border on the plate** — a card's one action and a social link would look the same.
- **A visible label on the theme toggle** — SC 2.5.3 wants it inside the accessible name, which is
  deliberately the theme its pressed state means.

### Run 6 (2026-08-08)

A residual's reason expires: derive it again before quoting it. Known, open and not worth a plan alone:

- **`main()` in `scripts/fetch-strava-progress.mjs` has no test**, so swapping ride and run passes. The
  swapped figures would show on the home page the next morning. Fix it with the next change to that file.
- **The pre-paint theme script calls `localStorage.getItem` unguarded** — a throw leaves the light theme.
- **The entrance-stagger test pins only the last rung** — by design; that is the one that regressed.
- **The Pages project also serves the site on its `pages.dev` address** — the canonical tag covers it. A
  redirect is the maintainer's decision.

### The ponytail-audit panel (2026-08-07)

- **An element-only rule escapes the grid-template collector in `tests/patch-wall.test.ts`** — no such
  rule ships, and the obvious repair reopens the hole it closes.
- **The same collector can fail a correct build** — nothing triggers it, and a false green once shipped
  an invisible mark.
- **The icon-only forced-colours gate accepts a rule that does not opt out** — refuted; another gate holds
  that pairing.
- **Wrong figures in commit messages** — nobody can review those afterwards. Do not chase them.

### Two review panels over PR #122 (2026-08-03)

- **Non-text contrast "was never measured"** — false; the suite gates four surfaces.
- **The bib's perforation is below 3:1** — it is decorative, so SC 1.4.11 exempts it.
- **A year axis on the patch wall** — 47 % more page height, and it breaks one cell per race.
- **A "new tab" notice on the six intro links** — refuted: G201 itself warns against too many notices.

### Run 4 (2026-07-29)

- **Extracting the contrast maths from three test files** — three input types, so it saves nothing.
- **`formatPatchDate` as dead code** — it is the named witness that `patchDateSegments` has not drifted.
- **A third shortcut for the Now card's corner link** — a third vocabulary for one use.
- **Splitting the shared stylesheet by route** — a large change for about 2 KB.
- **Pinning by major tag, the bot's commit-message interpolation, ignoring Strava's rotated token** — each
  is deliberate, with its reason beside the code.
- **A lifetime patch count on the wall** — settled in `src/lib/projection.ts`.
- **An override for an advisory** — build it and run it first. One `brace-expansion` override broke
  `minimatch` at run time.

### Run 3 (2026-07-22)

- **A projects section, because `llms.txt` lists more than the site shows** — the maintainer's call.
- **A browser test for the theme toggle** — too much machinery for two lines of script.

### Run 2 (2026-07-21)

- **`Person.nationality` derived from the locality** — correct today, and the divergence is speculative.
- **Deleting `METADATA.email_obfuscated`** — contact data, so the maintainer's call.
- **TypeScript 7** — not established with `@astrojs/check` and `@typescript-eslint`, and little to gain.
- **`.editorconfig`, a wider eslint glob, a Umami `preconnect`, silencing the `is:inline` hints** — taste.

### Run 1 (2026-07-21)

- **`rel="noopener noreferrer"` on new-tab links** — every current browser already does it.
- **Removing `@typescript-eslint/parser` as unused** — false. `eslint-plugin-astro` loads it at run time,
  and linting breaks without it. **Do not remove this package.**
- **"The eslint config cannot block anything"** — false; a probe exits non-zero.

## Open items owned by the maintainer

None of these is an agent's call.

- **A booked or DNF bib's outline is below the SC 1.4.11 floor.** Measured
  2026-08-03 on the shipped build: **2.13:1 in light, 2.84:1 in dark**, against 3:1.
  The border is the row's own ink at 32% alpha, composited over the wall's card.
  **It is the maintainer's call because the only remedy is a palette change**, and
  the palette is a settled decision — raising the alpha or picking a second token
  changes how every outline bib reads against every earned one beside it.
  There is a real argument that it is not a failure at all: SC 1.4.11 covers visual
  information *required* to identify a state, and neither state depends on the
  border — a booked bib prints the word `Booked` in its meta row and a DNF prints
  `DNF` where the distance would be, which is the distinction `CLAUDE.md` says is
  load-bearing. What the outline carries alone is the bib's EXTENT, not its state.
  Do not change a token to close this without asking; do not delete this entry
  because the argument above is persuasive, either. It is measured and open.
- **DIRECT-04, resolved 2026-09-10** — the About card's challenge line stayed because it was the owner's
  own voice, and went when the owner asked. A line's age is never evidence that it has expired.

## Where the evidence lives

A finished plan's evidence is in its pull request. The logs of plans 009 to 049 are in
`git show 313f5fb:plans/done/README.md`; [`done/README.md`](done/README.md) keeps the one section a skill
still reads.
