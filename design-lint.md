# Design lint settings

Generated from `src/content/design.ts`. The design lint row of `./gate` reads this file.

## Copy exemptions

Words Calvin wrote himself, which the design lint's copy rule lets through. Each exempts only
its own words, and each names the record or commit that shows he wrote it.

- "Cycling? Count me in! A long run? Anytime!" — the homepage quote, his own words: record 8846e15c wrote it, record 8fdadc07 picked today's cut and record 9771183b cut it to this line for the rebuild.

## Waivers

Lint rules switched off for the whole site, each with every place it fires today and why.

- S06: a literal color outside the theme block is right in four places today. Print draws black on white because paper is white in either theme (commit 17c1232). A mask reads only alpha (commit 72f4b1e). `/design` prints the value of each token as read from the layout (commit b3e4837). The utility engine's reset ships its own. The finisher patch art adds a fifth: organiser colors, flag lines and a black base, on his records 12451811, 04c4ea22 and c5104b1b.
- S16: every color token sits under a data-theme block on purpose, since the inline head script sets data-theme before first paint (commit dc2790c).
