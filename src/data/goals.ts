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

/** What one year asks of each sport. `progress_last_year` is null where there is nothing to compare. */
type YearGoals = Record<"running" | "cycling", {total_goal: number, progress_last_year: number | null}>

/**
 * THE TARGETS, BY YEAR. ADD THE NEW YEAR'S ENTRY BEFORE 1 JANUARY, on any day: an entry for a
 * year the bot has not reached is read by nothing, so it can land early and wait.
 *
 * `progress_last_year` is the closing total of the year before, in km to one place, rounded down.
 * Nothing prints it today, so a new entry may leave it null. Set it once the year has closed and
 * `tests/training.test.ts` holds it to that year's stored sessions. Never copy it from the bot's
 * JSON: the bot runs once a day, so whatever is ridden after its last run of the year is never in
 * there. The sessions of 31 December reach `src/data/weeks/` in the first runs of January.
 *
 * IF THE ENTRY IS LATE, nothing merges until it lands, and the nightly leaves the old year's last
 * week behind on the first Monday whose week belongs to the new one. Run the workflow by hand once
 * with `year` set to the old year, and that week is fetched again.
 */
export const YEAR_GOALS: Readonly<Record<number, YearGoals>> = {
    2026: {
        running: {total_goal: 600, progress_last_year: null},
        cycling: {total_goal: 5000, progress_last_year: 1440.8},
    },
    2027: {
        running: {total_goal: 1500, progress_last_year: null},
        cycling: {total_goal: 2500, progress_last_year: null},
    },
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
 * The calendar year every figure on this page is year-to-date against: the bot's km, the targets
 * above, and the races in `src/data/races/`.
 *
 * READ OFF THE BOT'S STAMP, NOT OFF A CLOCK. The totals and the year they belong to arrive in one
 * file, so the page moves to a new year when the kilometres do and never before. It was a constant
 * until 25 December 2026, and that could not roll over by itself: the bot's pull request failed
 * until the constant moved, and the pull request that moved it failed until the bot's landed.
 * What the constant protected still holds, because {@link goalsOf} refuses a year nobody set.
 *
 * ADD THE NEW YEAR'S RACES TOO, one module each, under `src/data/races/`, and DO NOT REMOVE LAST
 * YEAR'S: deleting a past race deletes a Finisher Patch that was earned. They cost the goal cards
 * nothing, since `eventsInYear` in projection.ts hands those only the races that START in this year.
 */
export const GOAL_YEAR: number = Number(stravaProgress.updated_at.slice(0, 4))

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
    progress_last_year: number | null
    goal_name: string
    short_name: string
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
    current_progress: stravaProgress.running_km,
    goal_name: "Running",
    short_name: "Run",
    goal_logo: "ri:run-line",
    measurable_unit: "km",
    sport: "running"
}, {
    ...targets.cycling,
    current_progress: stravaProgress.cycling_km,
    goal_name: "Cycling",
    short_name: "Ride",
    goal_logo: "ri:riding-line",
    measurable_unit: "km",
    sport: "cycling"
}] as const satisfies readonly GoalSource[]
