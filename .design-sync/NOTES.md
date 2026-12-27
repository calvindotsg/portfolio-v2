# design-sync notes

What a future sync of this repository needs to know before it starts. Read this first.

## This is a tokens-only design system, on purpose

The site's UI is Astro components. They compile to a server render and have no runtime
form, so nothing can be mounted in a design tool, and the project rule that there is no
client-side UI framework makes that permanent rather than a gap to close. The converter's
`[ZERO_MATCH] no component exports — treating as tokens-only DS` line is therefore the
expected outcome, not a failure to debug. What ships is the palette, the reset and the
control classes; the component namespace is empty by construction.

## Running it

- The entry is mandatory and is `.design-sync/ds-entry.mjs`, which exports nothing. Without
  an explicit entry the converter looks for the package inside a node_modules directory,
  where a repository never installs itself: it then reports version 0.0.0, finds no source,
  and the run is quietly wrong rather than loudly broken. The file's own header says this
  too.
- Point the converter's node-modules flag at the staged tool's own install, not this
  repository's. React, its types and playwright live there because the converter needs them
  and **this project must never acquire a React dependency**.
- **Install five packages there, not the three the skill's own command line names.** That
  line installs the bundler, the type reader and the React type definitions; the converter
  also vendors React and React DOM into the upload it publishes, and drives a headless
  browser to check renders, and the line says neither. Leaving them out gets all the way
  through configuration and then dies inside the emit stage complaining that React is not
  under the node-modules flag — which reads like a wrongly pointed flag, or a broken
  repository, rather than a short install. Add React, React DOM and playwright to the same
  isolated install. Measured on 31 August 2026: that was the whole of the first run's
  failure, and the second run was clean.
- **Install those with the workspace-ignoring flag, or the project's lockfile is polluted.**
  This was measured, not feared: a plain pnpm install inside the staged directory added it
  to the root lockfile as an importer — 102 lines pinning React, playwright and the rest into
  a tree that must never see them. CI installs from a frozen lockfile and the staged
  directory is gitignored, so it would have arrived there as a failure with no local
  symptom. The repository is not a workspace and has no member packages; pnpm inferred one
  from the nested manifest anyway. The isolated install writes its own lockfile beside
  itself, which is gitignored. The skill this came from says to use npm here, which sidesteps
  the whole thing; the flag is how it stays pnpm, per this repository's package-manager rule.
  Check that the root lockfile is untouched before committing anything.
- Ignored build scripts on esbuild are harmless here — the platform binary arrives through
  its optional dependency, and both the build and the render check were re-run clean
  afterwards to confirm it.
- The build command is recorded in `.design-sync/config.json`: the site build, then
  `.design-sync/prepare-css.mjs`.

## Why prepare-css.mjs exists

Astro content-hashes every stylesheet it emits and splits the output, so no config key can
name a file directly without rotting on the next build. The script therefore picks the
global sheet **by content** — it is the one defining the theme tokens — and copies it to a
stable path. It also prepends the token blocks in readable form, because the sync only
carries what the root stylesheet reaches by import and a separate tokens file here is
reachable by nothing: the token-glob config key globs inside a *published* tokens package,
which this repository does not have. That key was set once, silently did nothing, and was
removed.

The script exits non-zero if the CSS splitting ever changes shape. That is deliberate — a
silent fallback would ship the wrong sheet.

**It picks that sheet by EXTRACTING the tokens rather than by looking for a string, and it
learned to on 31 August 2026 by crying wolf.** The old test was whether a sheet's text
contained the opening characters of the theme selector. The design page then grew a
specimen drawing the two themes beside each other, and that page's scoped chunk uses the
very same selector as an ANCESTOR of the specimen's own class — declaring no token
whatsoever — so two sheets matched where the script permits one, and a correct build
failed. It now asks each sheet for its custom-property blocks and takes the one that
yields any, which is the same pass that emits them, so the identifier and the extractor
cannot come apart. **The looser test was not merely unlucky, it was answering a different
question**: whether the selector appears, rather than whether the tokens are declared.
Measured on that build — the old test found two sheets and the new one finds one, while
both real failures still fail: strip the declarations out of every sheet and it exits
naming none, plant a second sheet that genuinely declares tokens and it exits naming two.

## The suite had to learn about the sync

`tests/docs-drift.test.ts` walks the filesystem rather than git, so the staged converter's
own documentation was read as this repository's prose: four failures, measured, from one
document describing a Storybook workflow this site does not have. Both sync directories are
now in that file's skip list, beside the other gitignored, agent-provisioned trees. CI never
saw it, because a fresh checkout provisions neither.

## The maintenance model: two authored files, four renderings

`src/content/design.ts` holds the meaning of the system: each token's role, each kind of control, the
rules and the samples on `/design`, and what the design lint lets through. `src/content/design-doc.md`
holds the prose of the document for agents. Neither holds a value. What is drawn from them:

- `/design`, the page a person reads. Its swatches, type steps, controls and races are the real ones.
- `DESIGN.md` at the repository root, and `/design.md` on the web: the same bytes, from `renderDesignDoc()`.
- `.design-sync/conventions.md`, this directory's brief, from `renderAgentBrief()`.
- `design-lint.md`, the design lint's settings, from `renderLintSettings()`.

The last three are committed and held to their source by a file snapshot in
`tests/design-system.test.ts`. `pnpm test:update` writes them again. **Do not hand-edit them.**

### The brief has a budget

The brief is inlined into a design agent's system prompt, so it stays at or under 4,096 characters, and
a test fails above that. It measured 3,417 on 27 December 2026. Its reader holds the exported bundle and
cannot open this repository, so it names no file here. To make room, trim `renderAgentBrief()`, not the
two authored files: the page and `DESIGN.md` are drawn from those as well.

It carries every token a page wears, every kind of control, and the document's "Don't" lines. It leaves
out token values, which the bundled stylesheet already holds, and the tokens whose role ends in the words
of `NOT_WORN_YET`, because no screen of the site shows how to use them. If there is room to add one line,
add this first: give an icon-only control an accessible name.

### What was retired, and why it was not repaired

A generator script in this directory wrote four reference HTML cards — palette, type and
space, controls, icons — into a gitignored preview directory. It is deleted, and it is not
named here, because a document that keeps saying a path is a document `docs-drift` fails the
moment the path stops existing. Every value on them was
derived rather than typed, which was the right instinct, and they still had to go: they were a
third description of the same system, they were never listed in the design tool's own card
index (measured — the validator builds its manifest from the components directory alone, and
explicit registration reported success while the manifest came back empty), and the tool's
verification anchor did not cover the preview directory, so a card change was invisible to the
diff. A committed generated artifact nobody browses and no gate watches is exactly what
`public/preview.jpg` is, and that one has gone stale silently twice.

The palette itself never depended on them: the app parses the token declarations out of the
stylesheet on its own, with scopes and kinds, and picks up the control classes as themeable
selectors.

## What the repository now gates on its own

`tests/design-system.test.ts` runs in `pnpm test`. It holds the module against the built
stylesheet — every token named in both directions, every mark in the census matched to an
`i-` rule in both directions, every type step the sheet ships shown on `/design`, the classes
the document promises present, and the invariant that both
themes define the same set — and it holds the committed `conventions.md` against a fresh
rendering of the module. It exists because everything in this directory is a snapshot and
nothing here re-runs when the site changes.

Each of its original assertions was killed by its own mutation before it was kept; one was
green against its mutation on the first attempt, because it matched token names anywhere in
the document rather than in the table, and the surrounding prose named the deleted token.

The mark census gate caught a real gap the first time it ran. `ICON_IDS` in `src/lib/icons.ts`
never had to be exhaustive while its only reader was the safelist — the theme toggle writes
its sun and moon out as literal class names, so UnoCSS extracts those two by itself. The
moment a page started rendering that list as "the marks a designer may reach for", it was
sixteen of eighteen, and this document told an agent that sixteen was all there was.

Also: this run replaced a hand-kept skip list in `tests/docs-drift.test.ts` with a question put
to git. **Do not add a skip entry for a sync directory** — an ignored tree is already out of
scope, and the reason the list was the wrong mechanism is argued in place there.

## Re-sync risks

- **The project held four retired preview cards for four days, and no diff would ever
  have found them.** The generator that wrote them was deleted here on 27 August 2026, and
  that deletion never reached the project: the verification anchor records components, this
  is a system with none, so the preview directory sits outside everything the diff models
  and it reported nothing to delete. They were removed by hand on 31 August 2026, after
  reading the project's own file listing. **Read that listing every sync.** For a system
  with no components it is the only thing that can see a file the build has stopped
  producing, and an orphan nobody deletes at the moment it appears is an orphan for good.
  Leave the two files the design tool writes for itself alone — the converter does not emit
  them and the tool regenerates them on open.
- Validate printed **no warn lines at all** on the 31 August 2026 run, so there is no
  known-warn list to check a future run against, because nothing is on it. Treat any warn
  line that appears as new.
- **The stylesheet is a closed set of about 150 selectors, generated from what the SITE
  uses.** Stop using a class here and it silently leaves the design system. The suite catches
  the part of that which is nameable — the classes the conventions file promises are present, the tokens, the marks and the type steps are each held against the
  build in both directions — and catches nothing about a class the document never mentions.
  Re-run the validation pass over the fresh build every sync all the same.
- **The conventions file is GENERATED and must not be hand-edited.** It used to be written by
  hand, and this bullet used to warn that its token table and its icon counts would rot with
  nothing reddening. Both are now rendered from `src/content/design.ts` and pinned by a file
  snapshot, so an edit here is overwritten by the next `pnpm test:update` and a stale figure
  cannot be committed. Propose edits to the module; the document follows.
- The render check covers zero previews, which is correct here but means a green validate
  says nothing about how anything looks. The only visual evidence is the site itself — and
  `/design` is now the page to look at, since it draws every token, step, control and mark on
  one screen in whichever theme is selected.
- A playwright version bump needs its matching browser downloaded before validate will run.
- The CSS prep reads the emitted stylesheet directory, which is the idiom `tests/helpers/css.ts`
  exists to warn against: Astro can inline a small sheet into the page instead, and the whole
  token block has moved that way here once before. The prep wants the sheet every page shares
  rather than one page's cascade, so it cannot use that helper's approach — it fails loudly and
  names the likely cause instead. If it ever does, read that helper's header first.
- The renderings restate no value, but they do restate STRUCTURE, and that outlived the cards
  that first had the problem. `conventions.md` groups the marks into two families by class
  prefix, and `/design` draws an `-on-ink` token on a plate of `--text` by reading the suffix
  of its name. A third icon family, or a token whose name stops carrying that suffix, needs
  those two readers looked at rather than merely re-run.
- The vendored React is uploaded and unused — there is nothing here to mount it in.

## What the host answers for /design.md — measured, and nothing is owed

**`content-type: text/markdown; charset=utf-8`, with no `content-disposition`**, so the twin
displays rather than downloading. Measured 2026-08-26 against the preview deploy of PR #209, on
the immutable hash URL `d00ecf20.calvindotsg.pages.dev` taken from the deploy job's own log
rather than the `pr-N` alias, which moves. The same request confirmed the served bytes share
`DESIGN.md`'s SHA-256 — so this is one measurement of two things: the header, and that the host
publishes the artifact the suite gated.

**Why it needed measuring at all, and why the local answer did not count.** The static build
discards a route's response headers — `src/pages/llms.txt.ts` carries that measurement — so the
value a reader receives is decided by Cloudflare Pages from the `.md` extension, and nothing in
this repository can assert it. `pnpm preview` also answers `text/markdown`, and that is Astro's
preview server reading a MIME table on somebody's machine: the repository's own standing
distinction is that a local preview is not the bytes the host serves, and this is that gap one
header along. The two agreeing is a coincidence worth having and was not evidence in advance.

**So `public/_headers` is untouched, on purpose.** A rule setting a header the host already sends
correctly is a rule nobody can tell is doing anything, and this file has **no most-specific-match
rule** — every rule whose path matches applies in the order written, the first to set a name
replaces the host's value and a LATER one APPENDS to it, so a header name may appear in exactly
one rule. `tests/build-output.test.ts` holds that invariant.

**Re-measure rather than trusting this.** The value is the host's, derived from an extension, and
nothing in this tree gates it: a Pages change to that MIME table would move it with no commit
here. If it ever answers `application/octet-stream`, the twin downloads instead of displaying and
the surface is worse than not shipping it — the remedy is the `_headers` rule above, placed
deliberately and re-measured after the deploy.

    curl -sI https://<hash>.calvindotsg.pages.dev/design.md | grep -i content-type
