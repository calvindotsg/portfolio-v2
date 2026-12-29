# Races

One module per race. **Adding a race is writing a file** — no read-before-edit, no
unique-string match into a list in which three rows share the name
`Pesta Sukan Round Island Bike Adventure` and two share `OCBC Cycle Johor Bahru`.

Name it `YYYY-MM-DD-slug.ts`, export the race as the default, and the collector in
`src/data/races/index.ts` picks it up. The date in the filename is a **convenience for
whoever lists this directory** and carries no load: the collector sorts on the `date` field,
and `tests/data-contract.test.ts` holds the two in step so the filename can never become a
second, unchecked copy of the fact.

```ts
import type {RaceEvent} from "../../lib/race"

export default {date: "2026-12-06", name: "BYD Singapore International Marathon", advertised_km: 42.20, sport: "running", country: "Singapore"} satisfies RaceEvent
```

`satisfies RaceEvent` rather than an annotation, so the object keeps its literal types and a
misspelled key is still an error. `pnpm check` names the file and the missing field.

For a race that was RECORDED, start from the activities rather than from this template:

```bash
op run --env-file=.env.op -- pnpm race:add 12058884605 12058885236
```

One race, however many activities it was recorded as — which ones belong together is the
rider's call and nothing can derive it. It writes `date`, `sport`, `elapsed_time` and each
recording's `id`, `metres` and `elapsed_time`, and leaves everything else ABSENT so `pnpm check`
asks for it. That is a scaffold and never a generator: no source has a DNF, and an activity's
title is not the race's name — it is quoted in the module's comment as evidence for the ids and
nowhere else.

## Adding a race changes the page

A booked race joins the home page's next event deck, whatever its year, and gets its box on that year's training page. A
finished one joins the deck of finishes.

A race you have just run takes a `recordings` entry and an `elapsed_time`, which together make it a patch on the day.
`scripts/scaffold-race.mjs` writes both (above).

## Fields

The full argument for every one of these is on the declaration in `src/lib/race.ts`; this is
the checklist, and `tests/data-contract.test.ts` holds it against that file in both directions.

- `date` — **required.** ISO `YYYY-MM-DD`, the day the event starts. Must equal the filename's
  prefix.
- `name` — **required.** The race as the organiser calls it.
- `tour` — optional. The one event this race is a leg of, spelled the same on every leg. Each leg
  keeps its own module; the home page counts and draws the tour once.
- `sport` — **required.** Joins the race to its goal.
- `country` — **required.** A country name a reader would say out loud, never a code or a flag.
  For a virtual event this is where it was RIDDEN, not where the event is branded.
- `end_date` — optional. Multi-day events only.
- `advertised_km` — the organiser's own distance. **Required on a race with no `recordings`**,
  because nothing else could give it one, and required again beside `official`, whose ledger
  row needs a distance from the same source as its clock.
- `outcome` — optional, `"dnf"` or `"cancelled"`. The one fact about a race nothing can derive,
  so it is told rather than looked up: no device models an abandonment, and nothing in the
  data can see that the organiser called a race off. `"cancelled"` prints `Cancelled` where the box
  said `Booked`; a postponed race is not
  cancelled, so give it its new `date` instead.
- `elapsed_time` — optional, `H:MM:SS`. Elapsed, never moving. Beside a recording it is what
  makes the box a patch, whatever day it is.
- `tour_elapsed_time` — optional, `H:MM:SS`, on one leg of a tour: the first that ran, never a
  cancelled one. The whole tour's clock, first start to last stop, nights and rest days included.
  No sum of the legs gives it.
- `recordings` — the Strava activities the race was recorded as, in the order they were
  ridden. A list, because a mechanical or a dead watch splits one race across several files.
  - `id` — the activity id, as a string.
  - `metres` — that activity's distance exactly as the API's `distance` reported it. Copy the
    number; do not convert it, round it, or read it off a page. Whether an offline run catches a
    mistyped one depends on the race's year — see the note on `EVENTS` in `CLAUDE.md`, which is
    where that rule is stated rather than restated here.
  - `elapsed_time` — **required**, `H:MM:SS`. THIS ACTIVITY's clock, not the race's: the bib's
    hero runs first start to last stop, and each link prints the part it actually opens, so a
    reader who follows one is never promised the summed figure.
- `official` — optional, and only beside an `advertised_km`. What the organiser's results
  sheet says, printed beside the ride rather than reconciled with it.
  - `net_time` — optional, `H:MM:SS`. Chip time: mat to mat.
  - `gun_time` — optional, `H:MM:SS`. Gun to finish mat, so the longer of the two.
  - `url` — optional. The public results page, where one exists.
