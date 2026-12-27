# calvin.sg — building with this system

**Colors, controls and marks** — the source is Astro, so there is nothing to mount.
The token table and the class list are complete; every other list is a guardrail.

## Set data-theme, or nothing is styled

Every token is defined only under the two theme blocks, with no bare :root fallback, so every color in a page without the attribute is invalid. Both themes are equal citizens and every design has to work in each; light is what the site serves by default. Put it on the root element:

    <html data-theme="light">
    <html data-theme="dark">

## Colors

| Token | Role |
|---|---|
| `--background` | the page ground |
| `--card-background` | a card's plate, one step off the ground |
| `--card-border` | that plate's edge |
| `--shadow` | the offset plate cast by the portrait |
| `--accent` | what you can press: a focus ring, a hover |
| `--text` | body ink |
| `--progress-track` | the unmarked remainder of that bar |
| `--status-live` | the live indicator's dot |
| `--status-halo` | that dot's decorative pulsing halo |
| `--brand-ink` | a brand-colored glyph standing in for a word in prose |
| `--sport-ride` | the cycling mark where it sits on a card |
| `--sport-run` | the running mark on a card |
| `--muted` | secondary text: dates, captions, legends |
| `--chart-ride` | a ride bar or dot in a chart |
| `--chart-run` | a run bar or dot in a chart |
| `--chart-swim` | a swim bar or dot in a chart, the same aqua as the figure |
| `--track` | the empty channel a chart bar is drawn in |
| `--patch-ground` | a finisher patch's own ground, the same in both themes |
| `--patch-ink` | the words on a finisher patch |
| `--patch-booked` | the hairline round a race that is not earned |

## The stylesheet is a closed set

**No utility engine runs here.** These classes came from the source site's markup and
shipped as static CSS, so one that site never used does not exist: the stylesheet is the
only authority on what a class does, and it restates both themes' tokens above its rules.

Guaranteed present: `text-link`, `chip`, `chip-icon`, `sr-only`,
`break-anywhere`, the mark classes, and a reset over a system sans stack.

## Controls

- **`text-link`** — A link that is a run of words inside a sentence or a column of figures. A company name under Work.
- **`chip`** — The quiet surface, holding a label that names it in a word. For getting somewhere and for setting a preference. Its label comes from data, so its box is floored rather than pinned. Every item in a page header.
- **`chip-icon`** — That same quiet surface holding one mark, for a member of a set where the marks are the vocabulary, and for a preference. Its content is a glyph the design picked the size of, so its box is pinned. The links under the name, and the theme toggle.

## Iconography

19 marks ship and no others, each a `.i-` class sized with `font-size`.

The brand mark is a file: fetch `/brand/mark.svg`, never redraw it.

## Don't

- Flood a patch's ground with an organiser's colour or logo.
- Use accent or brand-ink for a status, or status-live for a control.
- Draw a goal as a full bar with no mark, or split one bar by hue alone.
- Print an empty-data sentence where rows belong: draw the rows blank, like the sports with data.
- Type a hex, add a webfont, or bring in another icon family.
- Let a label change between a control and the page it opens.
