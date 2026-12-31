---
name: "How this site is drawn"
description: "The colors, the type ramp, the controls and the marks this site is built from, drawn live from the stylesheet it ships."
colors:
  primary: "{colors.light-accent}"
  neutral: "{colors.light-background}"
  light-background: "#FAFAFA"
  light-card-background: "#F5F5F5"
  light-card-border: "#E5E5E5"
  light-accent: "#A82334"
  light-text: "#0B0B0B"
  light-progress-track: "#E3B3B8"
  light-status-live: "#0B0B0B"
  light-status-halo: "#0B0B0B"
  light-brand-ink: "#A82334"
  light-sport-ride: "#A82334"
  light-sport-run: "#1F4E9C"
  light-muted: "#55504F"
  light-chart-ride: "#A82334"
  light-chart-run: "#1F4E9C"
  light-chart-swim: "#067A87"
  light-track: "#E5E5E5"
  light-patch-ground: "#0A0A0A"
  light-patch-ink: "#FFFFFF"
  light-patch-ride: "#E46A77"
  light-patch-run: "#5E97E8"
  light-patch-booked: "#0B0B0B52"
  dark-background: "#111111"
  dark-card-background: "#171717"
  dark-card-border: "#2C2C2C"
  dark-accent: "#F9CDD3"
  dark-text: "#FAFAFA"
  dark-progress-track: "#462F32"
  dark-status-live: "#FAFAFA"
  dark-status-halo: "#FAFAFA"
  dark-brand-ink: "#F3A3AA"
  dark-sport-ride: "#F3A3AA"
  dark-sport-run: "#9FC0F0"
  dark-muted: "#B5ADAE"
  dark-chart-ride: "#E46A77"
  dark-chart-run: "#5E97E8"
  dark-chart-swim: "#87F3F4"
  dark-track: "#2C2C2C"
  dark-patch-ground: "#0A0A0A"
  dark-patch-ink: "#FFFFFF"
  dark-patch-ride: "#E46A77"
  dark-patch-run: "#5E97E8"
  dark-patch-booked: "#FAFAFA52"
components:
  finisher-patch:
    backgroundColor: "{colors.light-patch-ground}"
    textColor: "{colors.light-patch-ink}"
    rounded: "3px"
    padding: "1rem"
  bib-booked:
    textColor: "{colors.light-text}"
    backgroundColor: "{colors.light-background}"
    rounded: "2px"
  text-link:
    textColor: "{colors.light-text}"
  chip:
    backgroundColor: "{colors.light-background}"
    textColor: "{colors.light-text}"
    rounded: "2px"
    height: "2.75rem"
    width: "2.75rem"
    padding: "0.3rem 0.7rem"
  chip-icon:
    backgroundColor: "{colors.light-background}"
    textColor: "{colors.light-text}"
    rounded: "2px"
    height: "2.75rem"
    width: "2.75rem"
  brand-mark:
    height: "120px"
    width: "120px"
    textColor: "{colors.light-brand-ink}"
    backgroundColor: "{colors.light-progress-track}"
  share-card:
    height: "1080px"
    width: "1080px"
    padding: "50px"
    backgroundColor: "{colors.light-background}"
    textColor: "{colors.light-text}"
omitted:
  - section: typography
    reason: >-
      There is no webfont and no display face: the ramp is a handful of steps over the
      system sans stack, and each step is drawn at its own size on the page this renders
      from rather than restated as a measurement.
  - section: spacing
    reason: >-
      There is no authored spacing scale. Space comes from the utility engine's own steps
      and from gaps on flex and grid parents, so a scale written down here would be an
      invention rather than a record.
  - section: rounded
    reason: >-
      Three corners, each for one kind of thing: a card, a chip or outline, a finisher
      patch. They are not a scale.
---

# How this site is drawn

## Overview

A race bib and finisher patch pinned to a training log. That is the whole look: a quiet page in a
system sans face, a few colours that each have one job, and one loud object, the finisher patch,
which is earned by finishing a race. Everything else stays out of its way.

The site is a personal training log and portfolio. It reads the same in a light theme and a dark
one, and both are first-class: design every part in both. It has no webfont, no display face and
no decoration that carries meaning on its own. Motion is rare: one moving moment per page, in view
when the page opens, and none for a reader who asked for less motion.

Tokens below carry each colour twice, as `light-*` and `dark-*`, because this format has no
themes. In CSS each pair is one custom property (`var(--accent)`), and `<html data-theme>`
picks the value. Set that attribute, or nothing is styled. The same values, one
for each theme, are at `/design_tokens.json`.

## Colors

Reach for the token whose job matches what you are drawing, never the one whose colour you like.

- **accent**: what you can press. A focus ring, a hover. Never decoration, never a status.
- **text** on **background**: words on the page ground. **muted** for meta lines such as dates.
- **card-background** and **card-border**: a card and its hairline.
- **brand-ink** over **progress-track**: the brand mark only. In light, brand-ink equals accent; in
  dark they differ, so never use brand-ink for something pressable.
- **chart-ride**, **chart-run**, **chart-swim** on **track**: a bar's filled part over its channel,
  one hue per sport and one grey channel for all. **sport-*** colour a sport's mark.
- **status-live** and **status-halo**: the live dot and its halo, in the text ink. Red would say ride.
- **patch-ground**, **patch-ink**, **patch-ride**, **patch-run**: the finisher patch. The same value in both themes,
  because a patch is an object, not a page surface. **patch-booked** is the hairline of an event not earned, one value
  for each theme.

Dark is not light inverted.
Never type a hex, even one printed here. Only the token carries both values.

One colour has one meaning: red is a ride, blue is a run, teal is a swim, on every page and every part.
Nothing else wears them, but for the brand mark. An organiser's colours are not drawn: a blue edge round
a ride would say run. The flag line keeps the flag's own colours.

## Typography

The system sans stack, and a short ramp: `text-3xl` for a page's one heading, `text-xl` for a
section, `text-base` for reading, `text-sm` for captions, `text-xs` for labels. Size, weight and
space carry the order. Every size and every breakpoint is in rem, so the page grows when the reader
enlarges the text, to 200%, and nothing clips. Running text on a phone is at least 16px.

Every section heading is one style on every page: `text-xl`, bold, in the text ink. It is never smaller
or paler than the lines under it. It stands 0.75rem over its first line, and at least 2rem under the
section before it (1.5rem on the home page on a phone). On the home page, the first line under a
heading is the name of the first thing, at `text-base` bold. A row's own label, such as a month, is
`text-base` bold too.

Rank by what the words say. Before a page is drawn, write what its reader came for and which words
answer it: those words are the largest and the darkest, and stand first. On the training page they are
the year's totals (`text-3xl`), so a race's distance is never larger. A status, a count of cards and a
code (404) are small. A year still ahead leads with its goals. From 1 January it leads with what is done,
and a zero is then the answer.

## Fonts

- `-apple-system`: every word on every page, headings included. It is the first face of the system sans stack; other
  systems take their own, such as Segoe UI or Roboto.
- `PingFang TC`: the Chinese characters in a race's title, after `-apple-system`. Other systems take Noto Sans TC or
  Microsoft JhengHei.

## Layout

One column on a phone; two on a wide screen where the page has two kinds of thing. The order in
the markup is the order on a phone, and a wide screen only sets the columns side by side: it never
moves markup. No block has a fixed height; the page scrolls. Space groups with a gap on a flex or
grid parent. A page that has chrome puts it in a header outside `<main>`: the way back, the
markdown twin, the theme toggle. Keep 16px clear round the theme toggle, and 16px (phone) or 20px
(computer) between a photo and the words beside it.

Totals always show. On a phone, one sport shows at a time, with its race patches. Detail that few readers need waits behind one press: a month's weeks, past years, each day of an event. The closed row says what it holds.

## Shapes

Three corners: 0.5rem on a card, 2px on a chip and an outline bib, 3px on a finisher
patch. Control sizes are minimums: a control grows with its label.

## Motion

One moving moment per page, from the design, in view when the page opens: on the home page the
chart of the last 52 weeks draws in, here the lead patch's split bars. Nothing else moves on load; the live dot's halo,
further down, starts only once the dot is on screen, and stops after 3 pulses. Under `prefers-reduced-motion: reduce` nothing moves and every part is complete.
A press snaps: a pressed colour never eases. A row, a sport button or a card shows its own ink at
12% over its ground while it is held, and a card that leaves the page keeps it until the page goes. Hover needs a pointer (`@media (hover: hover)`), so a
phone never keeps a hover stuck on the last thing tapped. Focus is drawn on every device, apart
from hover.

## Voice & Content Strategy

A label says what the reader gets when they press it. A sport is Ride, Run or Swim,
in that order, on every page. A date is 21 Mar 2027, never in capitals; a run of days is 10 to 12 Jul 2026. A list item on a page is at most 18 words. Where two states share a
look, a printed word tells them apart: an outline bib prints Booked, DNF or Cancelled. The word for
a finished race (a patch) never heads the whole set: the set is "My training". Say things in the
reader's words, not the data's. Words never name the thing they stand on: a patch prints Finished, which is
what it means, not "Finisher patch"; an image's text says what it shows, not that it is an image. Where two sources disagree, as a chip time and a watch do, print
both, each with its own distance beside its own clock, and never divide across them.

## Components

- **Finisher patch**: the lead object. A finished race on a near-black ground (patch-ground), its
  name (`text-xl`), its distance (`text-3xl`), the place, a flag line in the flag's colours, the word Finished and the date, the ledger, a strip
  of splits for a run or a ride, then the links. On a wide screen the strip stands on the right. The mark wears its
  sport's colour. The average is a 1px dashed line
  behind the splits, and its words name the clock: average elapsed or average moving. Not earned is an outline: no
  ground, a 32% text hairline (patch-booked), and a word: Booked, DNF or Cancelled.
- **Ledger and links**: the same on a finisher patch and a DNF, in one order. The ledger has a row for each source that
  has figures, Official then Recorded: distance, time, and the word for the clock (net, gun or elapsed). The links come
  last: Results, then Strava, because a results page opens without a login. A link shows only when the race's record
  holds its address: never guess one, and print nothing in its place. The card's `data-none` names each part the record
  has no value for (official, results), so a true absence is never taken for a forgotten link. A link's accessible
  name adds the race and the date. A race recorded in parts, or over days, lists each recording under "Show each part"
  or "Show each day", with its own figures and its own Strava link. On a phone the list is one
  column, in time order. On a wide screen a DNF's is two, read down the left, then down the right; a
  finisher patch keeps one, beside its strip. Each label says where its row belongs ("Day 1, part 2", "Stop after
  part 1"), never a bare "Stop".
- **Activity logo**: the runner or rider beside a race's title. Its middle is level with the middle of the whole title,
  top to bottom, however many lines the title takes: on a finisher patch, a DNF, a booked race and the home page's list.
- **text-link**: a link inside words: an underline, and an arrow when it leads to another page.
- **chip**: a quiet labelled control for chrome: page header items, filters.
- **chip-icon**: one mark in a 44px box, for a member of a set (the social links) or a preference
  (the theme toggle). It has an accessible name.
- **Arrows for a row of cards or weeks**: for cards, two chip-icons with the place between them ("1 of 4"); for weeks,
  a chip with its word, back on the left and on at the right. A button that
  can do nothing is not drawn, and the keyboard goes to the other one.
- **A chart you slide**: the last 52 weeks, and the splits on a finisher patch. A rail and a dot under the bars say it
  can be slid. Hover: a mouse or pen reads the nearest bar, anywhere from the top of the reading area to the foot of
  the rail, and picks nothing. Slide: a press on a bar or the rail picks it and follows the pointer; a mouse click
  elsewhere in the area picks the bar being read; a finger that starts downward scrolls the page. Tap: a finger picks
  the bar under it, and no focus ring is left. Keys: the arrows step one bar, Home and End go to the first and last.
  Esc: on the splits, puts the caption back; the 52 weeks always have one week picked, and Esc does nothing there.
- **A row of cards**: one card in view. Hover: only the card's name is underlined. Slide: a swipe, a trackpad or a
  sideways wheel moves the row, and it stops on a card; one swipe moves one card. Tap: a button moves one card; a card
  opens its page. Keys: the arrows scroll the focused row, Enter or Space presses a button. Esc: nothing. The place
  ("1 of 4") is read aloud when it changes.
- **State words**: Finished, Booked, Cancelled and DNF look the same: `text-sm`, 600, text ink, never in capitals.
- **A row that opens**: one mark, a chevron that turns down. The row stays where it was pressed, unless the page ends
  first. Print shows what is closed.
- **One job, one part**: when two pages draw the same thing for the same job, they share one part, and sharing it
  changes no pixel. Look for a part that is here before you make a new one. Things that look alike but change for
  different reasons stay apart.
- **A row still ahead**: a month or week with nothing in it yet prints Ahead once, not once for each sport. A sport with
  a goal has its column.
- **Live dot**: a dot with a halo after the name of the one thing that is live (this week on the
  training page). Drawn with status-live, never with the accent token; once per view. The halo pulses 3 times, 1 second
  each, once the dot is on screen: it draws the eye once, then stays still.
- **Icons**: 19 ship and no others. Remix Icon: `arrow-left-line`, `arrow-left-right-line`,
  `arrow-left-s-line`, `arrow-right-line`, `arrow-right-s-line`, `file-pdf-2-line`, `markdown-line`,
  `moon-line`, `riding-line`, `run-line`, `search-line`, `sun-line`, `tools-line`. Brand marks:
  Instagram, Strava, GitHub, Last.fm, LinkedIn, Telegram, in that order where they sit together;
  LinkedIn is Remix Icon's `linkedin-box-fill`, the other five are Simple Icons. A mark takes its
  size from the text around it, and is paired with a word wherever the mark alone would be a guess.

## Controls

Every kind of control the site draws. Use one of these before you add a kind.

- **button**: the theme toggle, and the two arrows of a row of cards. Each is a chip-icon.
- **radio**: one choice of a set: a sport on the training page on a phone, or a week in the home page's chart. The input
  is hidden from sight; its label or its bar is what a reader sees and presses.
- **slider**: the splits of an event, which take a slide or the arrow keys.
- **summary**: a row that opens: a month, past years, the parts or days of an event, and the closed lists on `/design`.

A link only leads somewhere. It never does a button's job.

## Brand Mark

A sunrise over a bar, in brand-ink over progress-track. The bar fills as the year's two goals fill,
so the mark changes with the year. Fetch `/brand/mark.svg` rather than redrawing it; never
recolour it; never put it where a control's own mark belongs (a way back, a way home). It is the
one bar exempt from naming its scale, because a browser tab has no room; everywhere with room names
it.

## Data Visualization

A bar names its scale in words the reader meets before the bar, or on the bar that sets the
scale. The filled part stands further
from the ground than the channel, in both themes. A goal is a mark across the bar, with its words at
the mark: the channel ends there, and a year past its goal runs on beyond it. A value that does not exist yet is a gap, not a zero, with its word. Print the number as
well as drawing it, and never put ink inside a bar.

## Share Cards

A square card posted beside an activity elsewhere, about a third of its drawn size in a feed. Type
is at least 20px at 1080. The brand chip goes top right, because the platform covers the top left.
The card and the text posted with it share only the session code and the publisher's name.

Its parts, from the top:

- the brand chip;
- the quote, and under it who said it;
- the day's cap, `My plan:` and the figure, only on a day the week's plan holds one;
- the body map;
- at the foot, the key, the line that says what the shading came from, the session code and the
  counter of the block, such as `5/5`.

## Accessibility

Every boxed control is at least 44px on both sides. Each region a reader may skip to has its landmark, and
the page's name is its one h1. Reading order equals visual order. Nothing depends on a colour
surviving forced colours, and nothing a sighted reader can act on is hidden from the accessibility
tree. A reader can double the text and nothing clips. A page brought back by Back shows the theme chosen since, the
browser is told the theme (`color-scheme`), and with script off no button that needs it is drawn.

The design lint's settings (copy exemptions, waivers) live in `design-lint.md` in the repository, not
here. The checks read two sections of this file, Fonts and Controls, and report a heading's face or a
kind of control that is not listed there.

## Do's and Don'ts

- Do draw the finisher patch as the house form: near-black ground in both themes, and colour on the mark
  only, to say its sport.
- Do link every finisher patch and every DNF to its Strava recording, and to its results page where the record has one.
- Do print the state on every event, first on its line: Finished, Booked, DNF or Cancelled. A heading may say it for all
  its cards, as Latest finish does. Only a finished event says Finished.
- Do give every link a mark you can see: an underline, an arrow or a border.
- Do keep one moving moment per page, in view when it opens, and none under reduced motion.
- Do make every boxed control at least 44px on both sides, and keep reading order equal to visual order.
- Don't flood a patch's ground with an organiser's colour or logo.
- Don't use a sport's colour for anything but that sport.
- Don't draw a bar, a column or a box that holds nothing: say it in words once.
- Don't use accent or brand-ink for a status, or status-live for a control.
- Don't draw a goal as a full bar with no mark, or split one bar by hue alone.
- Don't drop the empty months of a sport that has others: each keeps its row and prints a dash. A sport with none all
  year has no column.
- Don't print a part's own name on it: no "Finisher patch" on a patch, no "Profile" on a link to one.
- Don't type a hex, add a webfont, or bring in another icon family.
- Don't let a link promise what its page does not show. It need not repeat the heading: say what the reader gets.
- Don't cut a bar's scale: every bar starts at zero, so half as tall is half as much. Pace is drawn as speed.
