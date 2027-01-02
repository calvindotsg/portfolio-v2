/**
 * THE RACING COPY: the words for a race's state and its accounts, and the arrow that leads to them. The races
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
    /** The result and what it is short for: the first line of the box of a race not finished. */
    dnf_line: string
    /** What {@link dnf_result} is short for, where there is room or a listener: `llms.txt` and the twins. */
    dnf_name: string
    /** What a finished race says, on its patch and in the twins: what it means, never what it stands on. */
    finished_name: string
    /**
     * WHOSE ACCOUNT A ROW IS. Clock names (`NET`, `GUN`, `ELAPSED`) were drawn and fail on the distance: a
     * row reading `GUN 42.00 2:19:11` says a gun measured 42 kilometres. The source makes every cell of a
     * row true of one thing, so a reader who divides a row gets a speed that source would recognise.
     */
    official_row: string
    /** The distance the organiser published for an event that has no official time. */
    event_row: string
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
    dnf_line: "DNF, did not finish",
    dnf_name: "Did not finish",
    finished_name: "Finished",
    official_row: "Official",
    event_row: "Event",
    recorded_row: "Recorded",
    net_clock: "net",
    gun_clock: "gun",
}

/**
 * The arrow on the site's ways on. Safelisted in `uno.config.ts` like every other icon, and mirrored by the arrow back
 * in the page header.
 */
export const NEXT_RACE: {icon: string} = {icon: "ri:arrow-right-line"}
