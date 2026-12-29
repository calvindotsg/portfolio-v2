/**
 * THE TWO GOALS AS AUTHORED, and the year every figure on the home page is measured
 * against. This is the configured half — a target, a name, an icon, a unit — and it is
 * where `total_goal` is edited. What the site READS is derived from it in
 * `src/lib/goal.ts`.
 *
 * `uno.config.ts` reaches this module through unconfig/jiti, by way of `src/lib/goal.ts`,
 * so the constraint written at the head of that file binds here too: no
 * `import.meta.glob`, no `astro:content`, no top-level `await`, no `.astro` import.
 */

import stravaProgress from "./strava-progress.json"
import {BUILD_DATE} from "../lib/today"

/** What one year asks of each sport. */
type YearGoals = Record<"running" | "cycling", {total_goal: number}>
    & {
        /**
         * A swim target, in a year that has one. It is not a member of `RAW_GOALS` below because
         * `Sport` is read off that list, and no race, wall page or training page is a swim.
         */
        swimming?: {total_goal: number}
    }

/**
 * THE TARGETS, BY YEAR. ADD THE NEW YEAR'S ENTRY BEFORE 1 JANUARY, on any day: an entry for a
 * year the bot has not reached is read by nothing, so it can land early and wait.
 *
 * IF THE ENTRY IS LATE, nothing merges until it lands, and the nightly leaves the old year's last
 * week behind on the first Monday whose week belongs to the new one. Run the workflow by hand once
 * with `year` set to the old year, and that week is fetched again.
 */
export const YEAR_GOALS: Readonly<Record<number, YearGoals>> = {
    2026: {
        running: {total_goal: 600},
        cycling: {total_goal: 5000},
    },
    2027: {
        running: {total_goal: 1500},
        cycling: {total_goal: 2500},
        swimming: {total_goal: 30},
    },
}

/**
 * TARGETS OF YEARS THAT CLOSED BEFORE THE BOT KEPT THEM: a ride goal and no run goal. They are apart
 * from {@link YEAR_GOALS} because that list says which years the site can count towards, and no build
 * will ever switch to one of these. Read by the training pages only.
 */
export const PAST_GOALS: Readonly<Record<number, {cycling: {total_goal: number}}>> = {
    2024: {cycling: {total_goal: 3000}},
    2025: {cycling: {total_goal: 3000}},
}

/**
 * One year's targets, or an error that names the step. A year with no targets stops the build,
 * which is on purpose: a new year's first kilometres must never be drawn against an old target.
 */
export function goalsOf(year: number, goals: Readonly<Record<number, YearGoals>> = YEAR_GOALS): YearGoals {
    if (goals[year] === undefined) {
        throw new Error(`No goals for ${year}. Strava's totals have moved into ${year}, so add a ${year} entry `
            + "to YEAR_GOALS in src/data/goals.ts and merge it to main. The next nightly run then lands by itself.")
    }
    return goals[year]
}

/**
 * WHICH YEAR THE GOALS ARE FOR, on the day `iso` with the bot's totals stamped `stamp`.
 *
 * THE DATE SWITCHES IT, as the signed home page for 1 January 2027 draws it: a build on that day
 * shows the new year at nothing, whether or not the bot has run. The totals stay with the year
 * they were counted in ({@link progressOf}), so last year's kilometres are never drawn against a
 * new target.
 *
 * A YEAR NOBODY SET IS NOT SWITCHED TO BY THE DATE ALONE. The page then keeps the stamp's year,
 * so a build for any other reason still ships. It stops when the bot's own totals reach that
 * year, because {@link goalsOf} refuses it by name.
 */
export function goalYearOn(iso: string, stamp: string, goals: Readonly<Record<number, YearGoals>> = YEAR_GOALS): number {
    const today = Number(iso.slice(0, 4))
    const counted = Number(stamp.slice(0, 4))
    return today > counted && goals[today] !== undefined ? today : counted
}

/** The bot's kilometres, or none when they were counted in a year before `year`. */
export const progressOf = (km: number, year: number, stamp: string): number =>
    (Number(stamp.slice(0, 4)) === year ? km : 0)

/**
 * The calendar year every figure on this page is year-to-date against: the bot's km, the targets
 * above, and the races in `src/data/races/`.
 *
 * ADD THE NEW YEAR'S RACES TOO, one module each, under `src/data/races/`, and DO NOT REMOVE LAST
 * YEAR'S: deleting a past race deletes a Finisher Patch that was earned.
 */
export const GOAL_YEAR: number = goalYearOn(BUILD_DATE, stravaProgress.updated_at)

const targets = goalsOf(GOAL_YEAR)

/**
 * The shape `RAW_GOALS` is checked against. It is a separate type from `Goal` in
 * `src/lib/goal.ts` so the source can be `as const satisfies` — see `Sport` there for why an
 * annotation here would silently widen `sport` to `string` and break the join.
 * `raw_progress` is absent because it is derived there, not authored.
 */
type GoalSource = {
    total_goal: number
    current_progress: number
    goal_name: string
    goal_logo: string
    measurable_unit: string
    sport: string
}

/*
 * current_progress is bot-owned — see .github/workflows/strava-progress.yml; edit the JSON,
 * not this file, to bump it manually.
 *
 * EXPORTED SO `src/lib/goal.ts` CAN READ IT TWICE: once to derive `GOALS`, and once for
 * `Sport`, which is `typeof RAW_GOALS[number]["sport"]`. That second read is why the `as
 * const satisfies` this literal carries is load-bearing rather than a style choice — the
 * note on `Sport` in `src/lib/goal.ts` has the argument.
 *
 * IT IS EXPORTED FOR THAT ONE READER AND NOTHING ELSE READS IT. `current_progress` here is
 * the bot's RAW figure; what a card shows is `GOALS`, which puts it through `clampToGoal`
 * so a goal that has been beaten renders as met rather than as 104%. Reading this module
 * directly gets the unclamped number and compiles — the module boundary is the only thing
 * saying not to, so anything new that imports it owes a reason.
 */
export const RAW_GOALS = [{
    ...targets.running,
    current_progress: progressOf(stravaProgress.running_km, GOAL_YEAR, stravaProgress.updated_at),
    goal_name: "Running",
    goal_logo: "ri:run-line",
    measurable_unit: "km",
    sport: "running"
}, {
    ...targets.cycling,
    current_progress: progressOf(stravaProgress.cycling_km, GOAL_YEAR, stravaProgress.updated_at),
    goal_name: "Cycling",
    goal_logo: "ri:riding-line",
    measurable_unit: "km",
    sport: "cycling"
}] as const satisfies readonly GoalSource[]
