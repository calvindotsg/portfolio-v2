/**
 * THE RACING COPY: the words for a race's state and its accounts, and the next-race lines. The races
 * themselves are one module each under `src/data/races/`, and nothing here lists one.
 *
 * `uno.config.ts` READS THIS MODULE THROUGH unconfig/jiti RATHER THAN VITE, and that is a
 * standing constraint on what may ever be written here: no `import.meta.glob`, no
 * `astro:content`, no top-level `await`, and no `.astro` import — directly or through
 * anything this file pulls in. jiti has no `import.meta.glob`, so one reaching this graph
 * kills `astro build` and vitest itself, four lines of `glob is not a function` with no test
 * executed. The collector over `src/data/races/` is the module that constraint is really
 * about; the rule and the failure are written out above `EVENTS` in `src/data/races/index.ts`.
 */

// TYPE-ONLY, AND ONLY SO THE `{@link}`s BELOW RESOLVE. The race shapes live in
// `src/lib/race.ts` and took nothing with them but their names, which left a dozen references
// in the prose here pointing at identifiers no editor could follow — a link that does not
// resolve is worse than a backticked name, because it looks navigable. `import type` is erased
// before anything runs, so this adds no edge to the graph `uno.config.ts` drags through jiti and
// no byte to `dist/`; the rule it must not break is the one above `EVENTS` in
// `src/data/races/index.ts`, which is about re-exporting the COLLECTOR and is untouched by
// naming a type.
import type {OfficialResult, RaceEvent} from "../lib/race"
import type {NEW_TAB_NOTICE} from "./site"
import type {Goal, goalForSport} from "../lib/goal"

/**
 * THE WORDS FOR A RACE'S STATE AND ITS ACCOUNTS, read by the training pages, their markdown twins, the
 * home page's chart and `llms.txt`.
 *
 * There is no list of races here (that is `src/data/races/`) and no "finished" or "booked" flag: whether
 * a race has been earned is derived from the calendar every build (`patchState` in projection.ts),
 * because a stored flag goes stale in the one direction nobody notices. {@link RaceEvent.outcome} is the
 * one stored fact about a result, and the calendar never re-derives it.
 *
 * A state is always printed in words, because SC 1.4.1 does not accept a treatment as the only carrier
 * of information.
 */
export const PATCHES: {
    booked_label: string
    /**
     * A result, not a tag: a results sheet prints `DNF` in the column a finishing place would have gone in,
     * and this stands where the "Booked" of a race to come would.
     */
    dnf_result: string
    /** The organiser called the race off, so that edition has no result of any kind. */
    cancelled_label: string
    /** What {@link dnf_result} is short for, where there is room or a listener: `llms.txt` and the twins. */
    dnf_name: string
    /** What a finished race is called where nothing can be drawn. */
    finished_name: string
    /**
     * WHOSE ACCOUNT A ROW IS. Clock names (`NET`, `GUN`, `ELAPSED`) were drawn and fail on the distance: a
     * row reading `GUN 42.00 2:19:11` says a gun measured 42 kilometres. The source makes every cell of a
     * row true of one thing, so a reader who divides a row gets a speed that source would recognise.
     */
    official_row: string
    /** See {@link official_row}. The rider's own account: the metres and the watch. No sport's verb. */
    recorded_row: string
    /** The word for a chip time. See {@link OfficialResult.net_time}. */
    net_clock: string
    /** The word for a gun time. See {@link OfficialResult.gun_time}. */
    gun_clock: string
} = {
    booked_label: "Booked",
    dnf_result: "DNF",
    cancelled_label: "Cancelled",
    dnf_name: "Did not finish",
    finished_name: "Finisher Patch",
    official_row: "Official",
    recorded_row: "Recorded",
    net_clock: "net",
    gun_clock: "gun",
}

/**
 * THE GOAL CARD'S LINE ABOUT ITS SPORT'S NEXT RACE, PLUS THE CONTROL BENEATH IT, and
 * every string here is budgeted against **182px** — the goal card's row content width at
 * 1024px wide, which is the narrowest the lg layout produces. It was 158px until this
 * revision: the figures column sat inside a wrapper with 12px of side padding, and that
 * wrapper went with the pill, so the row is the card's own content box now. Measured on the
 * built page: 182 at 1024, 201 at 1100, 214 from 1152 up; below lg the row is 254px or wider,
 * so 182 really is the floor.
 *
 * THE COUNTDOWN AND THE WAY OUT ARE TWO OBJECTS NOW, and that split is the point rather
 * than a layout detail. One element was reporting a figure AND navigating; each of these
 * does one job. The countdown is the card's fourth figure and is not interactive at all;
 * {@link control} is a quiet link that names where it goes.
 *
 * IT COUNTS IN WEEKS FROM A FORTNIGHT OUT. Two reasons, and the second is the load-bearing
 * one. A training block is written in weeks, and the line directly above this one already
 * reads "N km/wk to go", so the card speaks one unit throughout. And the exact date is on
 * the bib, one click away on the wall this card links to — so the card answers "how long
 * have I got" and the bib answers "which day", which are different questions about the
 * same race. See {@link nextRaceLine} for where the fortnight boundary is and why.
 *
 * `{days}`, `{weeks}`, `{count}` and `{sport}` are substituted. There is a separate
 * singular for one patch because "1 patches earned" is the kind of thing that ships and
 * stays; there is deliberately NO singular week, because the ladder hands days to
 * anything under a fortnight and so the smallest week count this can print is two.
 *
 * `earned` IS NOT A FALLBACK, it is the other half of the year. Nothing is booked for a
 * sport every January before its first race and again from the morning after its last,
 * and on those days the honest thing for this line to offer is what has been earned. The
 * link out no longer depends on it either way, which is what makes `none` free to say the
 * plain true thing rather than repeat the control's words.
 */
export const NEXT_RACE: {
    today: string
    tomorrow: string
    in_days: string
    in_weeks: string
    under_way: string
    earned: string
    earned_one: string
    none: string
    /**
     * The control's affordance, and it is not decoration. It is the one thing on the button
     * the words do not already say: the label names the destination, and this says that
     * pressing leaves the card to reach it. A shape rather than a colour, because SC 1.4.1
     * does not accept colour as a sole carrier and a phone cannot produce the hover state.
     * Safelisted in uno.config.ts like every other icon.
     *
     * IT IS A FULL ARROW NOW, not the `-s-` chevron, and the reason is the box around it. A
     * chevron at 13px was sized to sit inside a run of 12px words without shouting; the mark
     * is now alone at the far edge of a 48px control, where a chevron reads as a leftover
     * rather than as the button's one mark. It also lands the pair on the wall's own
     * vocabulary — {@link PAGE_HEADER.home_icon} is `ri:arrow-left-line`, and the two are
     * meant to be mirrored, one going out and one coming back.
     *
     * A SEMANTIC GLYPH WAS TRIED HERE AND REJECTED, which is worth recording because it is
     * the obvious idea. `ri:calendar-event-line` leading the label was built and rendered:
     * it restates the word "events" standing beside it, and a mark that repeats its own
     * label is the decoration this button has no room for. A medal was rejected earlier and
     * harder — the wall shows booked outlines beside earned patches, so a medal names half
     * of what is there, which is the same defect the control-and-heading gate in
     * tests/build-output.test.ts exists to catch.
     */
    icon: string
} = {
    today: "Next race is today",
    tomorrow: "Next race is tomorrow",
    in_days: "Next race in {days} days",
    in_weeks: "Next race in {weeks} weeks",
    under_way: "Race under way now",
    earned: "{count} patches earned",
    earned_one: "1 patch earned",
    none: "No races booked",
    icon: "ri:arrow-right-line",
}
