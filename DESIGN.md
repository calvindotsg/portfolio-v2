---
name: "How this site is drawn"
description: "The colors, the type ramp, the controls and the marks this site is built from, drawn live from the stylesheet it ships."
colors:
  primary: "{colors.light-accent}"
  neutral: "{colors.light-background}"
  light-background: "#FAFAFA"
  light-card-background: "#F5F5F5"
  light-card-border: "#E5E5E5"
  light-shadow: "#A82334"
  light-accent: "#A82334"
  light-text: "#0B0B0B"
  light-progress-fill: "#A82334"
  light-progress-track: "#E3B3B8"
  light-status-live: "#A82334"
  light-status-halo: "#A82334"
  light-brand-ink: "#A82334"
  light-sport-ride: "#A82334"
  light-sport-ride-on-ink: "#F3A3AA"
  light-sport-run: "#1F4E9C"
  light-sport-run-on-ink: "#9FC0F0"
  light-muted: "#55504F"
  light-sport-swim: "#067A87"
  light-chart-ride: "#A82334"
  light-chart-run: "#1F4E9C"
  light-chart-swim: "#067A87"
  light-track: "#E5E5E5"
  light-run-track: "#C9D6EC"
  light-swim-track: "#BDDCE1"
  light-patch-ground: "#0A0A0A"
  light-patch-ink: "#FFFFFF"
  light-patch-booked: "#0B0B0B52"
  dark-background: "#111111"
  dark-card-background: "#171717"
  dark-card-border: "#2C2C2C"
  dark-shadow: "#F3A3AA"
  dark-accent: "#F9CDD3"
  dark-text: "#FAFAFA"
  dark-progress-fill: "#F9CDD3"
  dark-progress-track: "#462F32"
  dark-status-live: "#F3A3AA"
  dark-status-halo: "#F9CDD3"
  dark-brand-ink: "#F3A3AA"
  dark-sport-ride: "#F3A3AA"
  dark-sport-ride-on-ink: "#A82334"
  dark-sport-run: "#9FC0F0"
  dark-sport-run-on-ink: "#1F4E9C"
  dark-muted: "#B5ADAE"
  dark-sport-swim: "#87F3F4"
  dark-chart-ride: "#E46A77"
  dark-chart-run: "#5E97E8"
  dark-chart-swim: "#87F3F4"
  dark-track: "#2C2C2C"
  dark-run-track: "#26344A"
  dark-swim-track: "#133B3B"
  dark-patch-ground: "#0A0A0A"
  dark-patch-ink: "#FFFFFF"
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
  control-cta:
    backgroundColor: "{colors.light-background}"
    textColor: "{colors.light-text}"
    rounded: "0.5rem"
    height: "3rem"
    width: "100%"
    padding: "0.25rem 0.75rem"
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
      One radius, worn by the cards, and one two-pixel corner that is a bib's mark rather
      than a measurement. Neither is a scale.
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
- **chart-ride**, **chart-run**, **chart-swim** on **track**, **run-track**, **swim-track**: a bar's
  filled part over its channel, one hue per sport. **sport-*** colour a sport's mark; the
  **-on-ink** variants are for a surface flooded with text colour, and nowhere else.
- **status-live** and **status-halo**: the live dot and its halo.
- **patch-ground**, **patch-ink**, **patch-booked**: the finisher patch. The same value in both
  themes, because a patch is an object, not a page surface.

Dark is not light inverted: progress-fill and progress-track trade places between the themes.
Never type a hex, even one printed here. Only the token carries both values.

An organiser's colours are data, not tokens. Each race carries its own, and they go on the patch's
mark and its 2px edge only. The flag line keeps the flag's own colours.

## Typography

The system sans stack, and a short ramp: `text-3xl` for a page's one heading, `text-xl` for a
section, `text-base` for reading, `text-sm` for captions, `text-xs` for labels. Size, weight and
space carry the order. Every size and every breakpoint is in rem, so the page grows when the reader
enlarges the text, to 200%, and nothing clips. Running text on a phone is at least 16px.

## Layout

One column on a phone; two on a wide screen where the page has two kinds of thing. The order in
the markup is the order on a phone, and a wide screen only sets the columns side by side: it never
moves markup. No block has a fixed height; the page scrolls. Space groups with a gap on a flex or
grid parent. A page that has chrome puts it in a header outside `<main>`: the way back, the
markdown twin, the theme toggle. Keep 16px clear round the theme toggle, and 16px (phone) or 20px
(computer) between a photo with its shadow and the words beside it.

## Shapes

Three corners: 0.5rem on a card, 2px on a chip and an outline bib, 3px on a finisher
patch. Control sizes are minimums: a control grows with its label.

## Motion

One moving moment per page, from the design, in view when the page opens: on the home page the
chart of the last 52 weeks draws in, here the lead patch's split bars. Nothing else moves on load; the live dot's halo,
further down, starts only once the dot is on screen, and stops after 3 pulses. Under `prefers-reduced-motion: reduce` nothing moves and every part is complete.
A press snaps: a pressed colour never eases. Hover needs a pointer (`@media (hover: hover)`), so a
phone never keeps a hover stuck on the last thing tapped. Focus is drawn on every device, apart
from hover.

## Voice & Content Strategy

A label is the name of the thing it opens, word for word at both ends. Where two states share a
look, a printed word tells them apart: an outline bib prints Booked, DNF or Cancelled. The word for
a finished race (a patch) never heads the whole set: the set is "My events". Say things in the
reader's words, not the data's. Where two sources disagree, as a chip time and a watch do, print
both, each with its own distance beside its own clock, and never divide across them.

## Components

- **Finisher patch**: the lead object. A finished race on a near-black ground (patch-ground), its
  name, its distance as the headline, the place, and a flag line in the flag's colours, with the
  organiser's colours on the mark and the 2px edge (one or two colours). Under it, the ledger, a strip of splits for a run
  or a ride, then the links. The average is a 1px dashed line
  behind the splits, and its words name the clock: average elapsed or average moving. Not earned is an outline: no
  ground, a 32% text hairline (patch-booked), and a word: Booked, DNF or Cancelled.
- **Ledger and links**: the same on a finisher patch and a DNF, in one order. The ledger has a row for each source that
  has figures, Official then Recorded: distance, time, and the word for the clock (net, gun or elapsed). The links come
  last: Results, then Strava, because a results page opens without a login. A link shows only when the race's record
  holds its address: never guess one, and print nothing in its place. The card's `data-none` names each part the record
  has no value for (official, results), so a true absence is never taken for a forgotten link. A link's accessible
  name adds the race and the date. A race recorded in parts, or over days, lists each recording under "Show each part"
  or "Show each day", with its own figures and its own Strava link. On a phone the list is one
  column, in time order. On a wide screen it is two: read down the left, then down the right. Each label says where its
  row belongs ("Day 1, part 2", "Stop after part 1"), never a bare "Stop". A finisher patch and a DNF share the form.
- **Activity logo**: the runner or rider beside a race's title. Its middle is level with the middle of the whole title,
  top to bottom, however many lines the title takes: on a finisher patch, a DNF, a booked race and the home page's list.
- **text-link**: a link inside words: an underline, and an arrow when it leads to another page.
- **chip**: a quiet labelled control for chrome: page header items, filters.
- **chip-icon**: one mark in a 44px box, for a member of a set (the social links) or a preference
  (the theme toggle). It has an accessible name.
- **Live dot**: a dot with a halo after the name of the one thing that is live (this week on the
  training page). Drawn with status-live, never with the accent token; once per view. The halo pulses 3 times, 1 second
  each, once the dot is on screen: it draws the eye once, then stays still.
- **Icons**: 19 ship and no others. Remix Icon: `arrow-left-line`, `arrow-left-right-line`,
  `arrow-left-s-line`, `arrow-right-line`, `arrow-right-s-line`, `file-pdf-2-line`, `markdown-line`,
  `moon-line`, `riding-line`, `run-line`, `search-line`, `sun-line`, `tools-line`. Brand marks:
  Instagram Profile, Strava Profile, Github Profile, Last.fm Profile, LinkedIn Profile, Telegram
  Profile, in that order where they sit together; LinkedIn Profile is Remix Icon's
  `linkedin-box-fill`, the other five are Simple Icons. A mark takes its size from the text around
  it, and is paired with a word wherever the mark alone would be a guess.

## Brand Mark

A sunrise over a bar, in brand-ink over progress-track. The bar fills as the year's two goals fill,
so the mark changes with the year. Fetch `/brand/mark.svg` rather than redrawing it; never
recolour it; never put it where a control's own mark belongs (a way back, a way home). It is the
one bar exempt from naming its scale, because a browser tab has no room; everywhere with room names
it.

## Data Visualization

A bar names its scale in words the reader meets before the bar. The filled part stands further
from the ground than the channel, in both themes. A goal is a mark across the bar, with its words at
the mark: the channel ends there, and a year past its goal runs on beyond it. A value that does not exist yet is a gap, not a zero, with its word. Print the number as
well as drawing it, and never put ink inside a bar.

## Share Cards

A square card posted beside an activity elsewhere, about a third of its drawn size in a feed. Type
is at least 20px at 1080. The brand chip goes top right, because the platform covers the top left.
The card and the text posted with it share only the session code and the publisher's name.

## Accessibility

Every target is at least 44px on both sides. Each region a reader may skip to has its landmark, and
the page's name is its one h1. Reading order equals visual order. Nothing depends on a colour
surviving forced colours, and nothing a sighted reader can act on is hidden from the accessibility
tree. A reader can double the text and nothing clips.

The design lint's settings (copy exemptions, waivers, fonts) live in `design-lint.md` in the
repository, not here: this file is for agents that draw the site, not for the lint.

## Do's and Don'ts

- Do draw the finisher patch as the house form: near-black ground in both themes, the organiser's
  colour on the mark and the edge only.
- Do link every finisher patch and every DNF to its Strava recording, and to its results page where the record has one.
- Do print the word on every outline bib: Booked, DNF or Cancelled.
- Do give every link a mark you can see: an underline, an arrow or a border.
- Do keep one moving moment per page, in view when it opens, and none under reduced motion.
- Do make every target at least 44px on both sides, and keep reading order equal to visual order.
- Don't flood a patch's ground with an organiser's colour or logo.
- Don't use accent or brand-ink for a status, or status-live for a control.
- Don't draw a goal as a full bar with no mark, or split one bar by hue alone.
- Don't print an empty-data sentence where rows belong: draw the rows blank, like the sports with data.
- Don't type a hex, add a webfont, or bring in another icon family.
- Don't let a label change between a control and the page it opens.
