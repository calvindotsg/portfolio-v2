/**
 * THE PLAN'S LINE FOR EACH DISTANCE GOAL, AND WHAT A ROW OF THE G1 CARD SAYS ABOUT IT.
 *
 * His pick G1 (design plan section 6.9, record 84a6861d): from 1 January 2027 the year block
 * draws one row per sport — km so far against the year's target, a tick where the plan's line
 * says he should be today, and a status under it. The line and both thresholds come from the
 * training wiki's `tools/distance_goals.py`, by way of `scripts/goal-line.mjs`, which commits
 * them as one module a year, such as `src/data/distance-2027.ts`. Nothing here restates a figure from that tool.
 *
 * THE STATUS HAS THREE WORDS AND RED IS NOT ONE OF THEM. The tool has a fourth, `red`, for a
 * year tracking outside the forecast's band; that is the orchestrator's alarm, and the card
 * never prints it (plan 6.9). Below `on_pace` the row says `behind`, however far behind.
 * Before the line reaches `early` of the target, the tool judges nothing and neither does the
 * card: the row prints its kilometres only.
 */

import {WEEKS} from "../data/weeks"
import type {Sport} from "./goal"
import {sportOf, type TrainingWeek} from "./training"

export type GoalSport = "run" | "ride" | "swim"

/** One week end: the line's cumulative km at the end of that date. */
export interface LineWeek {
    end: string
    run: number
    ride: number
    swim: number
}

export interface GoalLine {
    year: number
    targets: Readonly<Record<GoalSport, number>>
    /** The tool's on-pace threshold: at or above this share of the line, a row is on pace. */
    on_pace: number
    /** The tool's early threshold: until the line reaches this share of the target, no status. */
    early: number
    weeks: readonly LineWeek[]
}

export type GoalRowStatus = "early" | "on-pace" | "behind"

const DAY = 86_400_000

/**
 * THE LINE ON `date` (ISO `YYYY-MM-DD`), straight between the two week ends around it. The
 * tool's rates all change on a Monday, so this is exact up to the tool's own 0.1 km rounding;
 * `scripts/goal-line.mjs` checks that against every day of the year before it writes the file.
 * Zero before the year starts, the target after it ends.
 */
export function lineOn(line: GoalLine, sport: GoalSport, date: string): number {
    const day = Date.parse(date)
    let prevEnd = Date.parse(`${line.year}-01-01`) - DAY
    let prevKm = 0
    if (day <= prevEnd) return 0
    for (const week of line.weeks) {
        const end = Date.parse(week.end)
        if (day <= end) return prevKm + (week[sport] - prevKm) * (day - prevEnd) / (end - prevEnd)
        prevEnd = end
        prevKm = week[sport]
    }
    return line.targets[sport]
}

/** The tool's judgement, minus red: `early` until the line is `early` of the target. */
export function goalRowStatus(line: GoalLine, sport: GoalSport, km: number, lineKm: number): GoalRowStatus {
    if (lineKm < line.early * line.targets[sport]) return "early"
    // A tolerance, because the ratio is a float: on 21 March the ride line is 526 km and 473.4 km
    // is exactly 90% of it, yet 473.4 / 526 evaluates to 0.8999999999999999.
    return km / lineKm >= line.on_pace - 1e-9 ? "on-pace" : "behind"
}

/** One row of the G1 card, everything the drawing needs and nothing it has to work out. */
export interface GoalRow {
    sport: GoalSport
    km: number
    target: number
    lineKm: number
    status: GoalRowStatus
}

/**
 * THE KM SO FAR COME FROM THE BOT, AND ONLY ONCE THE BOT IS IN THE LINE'S YEAR. Its figures are
 * year-to-date for the year in its own stamp, so on 1 January, before the first nightly run of
 * the new year, they are still last year's closing totals. Read against the new line they would
 * report a year already done; the row reads zero until the bot's stamp reaches the line's year.
 */
export function goalRows(
    line: GoalLine,
    date: string,
    progress: {cycling_km: number, running_km: number, swimming_km: number, updated_at: string},
    order: readonly GoalSport[] = ["swim", "ride", "run"],
): GoalRow[] {
    const current = Number(progress.updated_at.slice(0, 4)) === line.year
    const soFar: Record<GoalSport, number> = current
        ? {run: progress.running_km, ride: progress.cycling_km, swim: progress.swimming_km}
        : {run: 0, ride: 0, swim: 0}
    return order.map((sport) => {
        const lineKm = lineOn(line, sport, date)
        return {sport, km: soFar[sport], target: line.targets[sport], lineKm,
            status: goalRowStatus(line, sport, soFar[sport], lineKm)}
    })
}

/**
 * A CALENDAR YEAR'S METRES FOR ONE SPORT, summed from the stored sessions by the day each started.
 *
 * BY THE CALENDAR, NOT BY THE SPINE. `seasonSpine` gives a week to the year its Monday falls in,
 * so the 2026 spine holds 1 to 3 January 2027, and a New Year's Day ride would land in "2026".
 * The line under the G1 card is last year's closing total, the figure the bot published on its
 * last night of that year, so it sums the way `tests/training.test.ts` checks the sessions
 * against the bot: by each session's own start date. That test holds the two equal only while the
 * year is the build's own: it checks the build's year, so from 1 January it moves on, and nothing
 * checks a closed year again. Only a backfill of that year's weeks could move this figure after that.
 */
export function calendarYearMetres(
    year: number,
    sport: Sport,
    weeks: ReadonlyMap<string, TrainingWeek> = WEEKS,
): number {
    let metres = 0
    for (const week of weeks.values()) {
        for (const session of week.sessions) {
            if (session.start_local.slice(0, 4) === String(year) && sportOf(session.sport_type) === sport) {
                metres += session.metres
            }
        }
    }
    return metres
}
