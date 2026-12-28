# calvin.sg — building with this system

**Colors, controls and marks** — the source is Astro, so there is nothing to mount.
The token table and the class list are complete; every other list is a guardrail.

## Set data-theme, or nothing is styled

Every token is defined only under the two theme blocks, with no bare :root fallback, so every color in a page without the attribute is invalid. Both themes are equal citizens and every design has to work in each; light is what the site serves by default. Put it on the root element:

    <html data-theme="light">
    <html data-theme="dark">

## Colours

| Token | Role |
|---|---|
| `--background` | the page ground |
| `--card-background` | a card's plate, one step off the ground |
| `--card-border` | that plate's edge |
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
| `--patch-ride` | the rider mark on a finisher patch, the same in both themes |
| `--patch-run` | the runner mark on a finisher patch, the same in both themes |
| `--patch-booked` | the hairline round a race that is not earned |

## The stylesheet is a closed set

**No utility engine runs here.** These classes came from the source site's markup and
shipped as static CSS, so one that site never used does not exist: the stylesheet is the
only authority on what a class does, and it restates both themes' tokens above its rules.

Guaranteed present: `text-link`, `chip`, `chip-icon`, `sr-only`,
`break-anywhere`, the mark classes, and a reset over a system sans stack.

## Controls

- **`text-link`** — A link that is a run of words, such as a company name under Work.
- **`chip`** — A label in a quiet box that grows with it, such as Home in a page header.
- **`chip-icon`** — One mark in a box of 44 px: the theme toggle, and the arrows on a row of cards.

## Iconography

19 marks ship and no others, each a `.i-` class sized with `font-size`.

The brand mark is a file: fetch `/brand/mark.svg`, never redraw it.

## Don't

- Flood a patch's ground with an organiser's colour or logo.
- Use a sport's colour for anything but that sport.
- Draw a bar, a column or a box that holds nothing: say it in words once.
- Use accent or brand-ink for a status, or status-live for a control.
- Draw a goal as a full bar with no mark, or split one bar by hue alone.
- Drop the empty months of a sport that has others: each keeps its row and prints a dash. A sport with none all year has no column.
- Print a part's own name on it: no "Finisher patch" on a patch, no "Profile" on a link to one.
- Type a hex, add a webfont, or bring in another icon family.
- Let a link promise what its page does not show. It need not repeat the heading: say what the reader gets.
- Cut a bar's scale: every bar starts at zero, so half as tall is half as much. Pace is drawn as speed.
