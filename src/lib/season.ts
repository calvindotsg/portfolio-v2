import {EVENTS} from "../data/races"
import {WEEKS} from "../data/weeks"
import {type Sport} from "./goal"
import {patchState, type PatchState} from "./projection"
import {type RaceEvent} from "./race"
import {BUILD_DATE} from "./today"
import {isoWeekKey, isoWeekMonday, sportOf, type TrainingWeek, type WeekTotals, weekTotals} from "./training"

/**
 * THE LAST WEEKS UP TO TODAY, WITH THE RACES ON THEM: what the home page's 52-week chart draws. A whole
 * calendar year, month by month, is `./training-year.ts`.
 *
 * A RACE IS A SUBSET OF ITS WEEK, NEVER AN ADDITION. It is a Strava activity, so its kilometres are
 * already inside a session, and nothing here adds a race's distance to anything.
 *
 * `BUILD_DATE`, NEVER `UPDATED_AT`: which week is now is a calendar question, and the bot's stamp
 * stands still while he rests.
 *
 * NOTHING `uno.config.ts` IMPORTS MAY IMPORT THIS MODULE. It pulls in two `import.meta.glob`
 * collectors, which do not exist where that config is loaded. See the foot of
 * `src/data/races/index.ts`.
 */

const MS_PER_DAY = 86_400_000

/** `YYYY-MM-DD` plus `days`, as `YYYY-MM-DD`. UTC throughout, so no zone can shift a day. */
const addDays = (iso: string, days: number): string =>
    new Date(Date.parse(`${iso}T00:00:00Z`) + days * MS_PER_DAY).toISOString().slice(0, 10)

/** One race, sitting on the week it was ridden in. */
export type WeekRace = {
    kind: "race"
    event: RaceEvent
    /** {@link patchState}'s answer, asked rather than re-derived. */
    state: PatchState
}

/** A week's sessions narrowed to one sport, or left whole where the page has no sport. */
const scopeWeek = (week: TrainingWeek, sport?: Sport): TrainingWeek =>
    sport === undefined ? week : {sessions: week.sessions.filter((s) => sportOf(s.sport_type) === sport)}

/**
 * Races inside one week: by date, then by name. The wall's own tiebreak, for the wall's reason:
 * a tie resolved by fixture position makes the printed order a property of how `EVENTS` was
 * typed. So the printed order is a rule.
 */
const byDateThenName = (a: RaceEvent, b: RaceEvent): number =>
    a.date !== b.date ? (a.date < b.date ? -1 : 1)
        : a.name < b.name ? -1 : a.name > b.name ? 1 : 0

/** An empty week, so a year the fetcher has not reached still draws its own shape. */
const NO_WEEK: TrainingWeek = {sessions: []}

/** One week of the recent run, already scoped to one sport. Figures only — see {@link recentWeeks}. */
export type RecentWeek = {
    /** The ISO week key, which is the module filename in `src/data/weeks/`. */
    key: string
    /** That week's Monday, `YYYY-MM-DD`. */
    monday: string
    /** That week's Sunday. Derived, never stored — a week is seven days by definition. */
    sunday: string
    /** True for the week the build falls in. Exactly one week in the run has it. */
    current: boolean
    totals: WeekTotals
}

/**
 * THE LAST `count` WEEKS UP TO AND INCLUDING THE ONE THE BUILD IS IN, OLDEST FIRST.
 *
 * IT WALKS MONDAYS RATHER THAN WEEK KEYS, so a year boundary is a non-event. A key is a week-YEAR and
 * does not count down past `W01`; seven days before a Monday is always the previous week's Monday.
 *
 * A WEEK WITH NO MODULE IS AN EMPTY WEEK, never an error: the fetcher reaches what it has reached.
 */
export function recentWeeks(
    sport: Sport,
    count: number,
    iso: string = BUILD_DATE,
    weeks: ReadonlyMap<string, TrainingWeek> = WEEKS,
): RecentWeek[] {
    const thisMonday = isoWeekMonday(isoWeekKey(iso))
    const run: RecentWeek[] = []
    for (let back = count - 1; back >= 0; back--) {
        const monday = addDays(thisMonday, -7 * back)
        const key = isoWeekKey(monday)
        run.push({
            key,
            monday,
            sunday: addDays(monday, 6),
            current: back === 0,
            totals: weekTotals(scopeWeek(weeks.get(key) ?? NO_WEEK, sport)),
        })
    }
    return run
}

/** One week of the home page's year chart: both sports at once, and the races ridden in it. */
export type ScrubWeek = {
    key: string
    /** The ISO week number, the `NN` of `YYYY-WNN`. */
    number: number
    monday: string
    sunday: string
    /** True for the week the build falls in. Exactly one week in the run has it. */
    current: boolean
    ride_metres: number
    run_metres: number
    /** Every race whose date falls in this week, by date then name, each with the wall's state. */
    races: WeekRace[]
}

/**
 * THE LAST `count` WEEKS FOR THE HOME PAGE'S CHART, BOTH SPORTS IN ONE WEEK, OLDEST FIRST.
 *
 * It asks {@link recentWeeks} once for each sport and zips the two, so there is one walk of the weeks.
 * A race sits on the week its start date falls in and its state is {@link patchState}'s, so the
 * chart's mark and the race's own patch never disagree. Races of every sport are kept.
 */
export function scrubWeeks(
    count: number,
    iso: string = BUILD_DATE,
    events: readonly RaceEvent[] = EVENTS,
    weeks: ReadonlyMap<string, TrainingWeek> = WEEKS,
): ScrubWeek[] {
    const ride = recentWeeks("cycling", count, iso, weeks)
    const run = recentWeeks("running", count, iso, weeks)
    const byWeek = new Map<string, RaceEvent[]>()
    for (const event of events) {
        const key = isoWeekKey(event.date)
        const bucket = byWeek.get(key)
        if (bucket) bucket.push(event)
        else byWeek.set(key, [event])
    }
    return ride.map((week, i) => ({
        key: week.key,
        number: Number(week.key.slice(week.key.indexOf("W") + 1)),
        monday: week.monday,
        sunday: week.sunday,
        current: week.current,
        ride_metres: week.totals.metres,
        run_metres: run[i].totals.metres,
        races: (byWeek.get(week.key) ?? []).slice().sort(byDateThenName).map((event) => ({kind: "race" as const, event, state: patchState(event, iso)})),
    }))
}

/**
 * THE WEEK THE CHART OPENS ON: THE LATEST ONE WITH ANY RIDE OR RUN, never simply this week.
 * On a Monday this week is empty and its readout would say "Nothing yet this week", which
 * shows the reader nothing (plan section 10.3, cue 1). A run with no training at all opens on
 * this week, the last one, because there is no better week to show.
 */
export const scrubOpening = (weeks: readonly ScrubWeek[]): number => {
    for (let i = weeks.length - 1; i >= 0; i--) {
        if (weeks[i].ride_metres + weeks[i].run_metres > 0) return i
    }
    return weeks.length - 1
}

/**
 * "AUG", THE SAME THREE UPPERCASE LETTERS A BIB'S DATE LINE PRINTS.
 *
 * THIS IS A SECOND COPY OF A LIST `./projection.ts` ALSO HOLDS, AND IT IS DECLARED RATHER THAN
 * HIDDEN. That module's `MONTHS_SHORT` is private and plan 046 puts the module out of scope, so
 * the choice was between duplicating twelve names and inventing a second date vocabulary for
 * this page. Twelve names is the cheaper of the two: the months of the Gregorian calendar are
 * not a decision this site makes, so this list cannot DRIFT from the other one the way two
 * derived figures can — it can only be wrong, and wrong is visible on the first row. A second
 * date idiom on a second page would be a real divergence, and `CLAUDE.md` records at length
 * what one object drawn two ways costs.
 *
 * WHAT IS OWED: fold both into one exported list the first time `./projection.ts` is in scope.
 */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/** "May". */
const monthWord = (iso: string): string => MONTHS[Number(iso.slice(5, 7)) - 1]

/**
 * A WEEK AS ITS TWO ENDS, "4 to 10 May" or "29 Dec to 4 Jan", for the home chart's readout.
 * The month is printed once when
 * both ends share it. `{from}` and `{to}` fill `YEAR_SCRUB.dates`.
 */
export const weekSpan = (monday: string, sunday: string, template: string): string => {
    const sameMonth = monday.slice(0, 7) === sunday.slice(0, 7)
    const from = sameMonth ? String(Number(monday.slice(8))) : `${Number(monday.slice(8))} ${monthWord(monday)}`
    return template.replace("{from}", from).replace("{to}", `${Number(sunday.slice(8))} ${monthWord(sunday)}`)
}

/** "Dec 2025": where a run of weeks begins, for the home chart's axis. */
export const monthYear = (iso: string): string => `${monthWord(iso)} ${iso.slice(0, 4)}`
