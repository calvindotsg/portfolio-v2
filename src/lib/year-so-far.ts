/**
 * "{YEAR} SO FAR", AS ROWS TO DRAW: ride, run and swim, each against its goal.
 *
 * Pure, so a test can ask for either side of midnight on 1 January: the year, the goals and the
 * kilometres are arguments, and only the defaults read this build.
 *
 * ALL THE BARS SHARE ONE SCALE, the share of the year's goal, and it stretches only when a sport is
 * past its goal. The furthest sport then ends at the right edge, and every goal's tick stands at the
 * same place inside it. In a year with nothing past its goal the tick is the right edge.
 */
import {YEAR_SO_FAR} from "../content/home"
import {TRAINING} from "../content/training"
import {GOAL_YEAR, goalsOf} from "../data/goals"
import {WEEKS} from "../data/weeks"
import {tenthsOf, tenthsText} from "./distance"
import {goalForSport} from "./goal"
import type {TrainingWeek} from "./training"

export type YearRow = {
    sport: "cycling" | "running" | "swimming"
    name: string
    /** Absent in a year with no goal for this sport. */
    goal?: {
        done: string
        target: string
        unit: string
        /** The bar's filled share of the row, in percent to one place. */
        fill: string
        /** Where the goal stands on the row, in percent to one place. */
        at: string
        /** What is left, or how far past, in words. */
        line: string
    }
}

/** A whole number of kilometres prints with no decimal: "2,500 km to go". */
const short = (tenths: number): string => tenths % 10 === 0 ? (tenths / 10).toLocaleString("en-US") : tenthsText(tenths)

/** How far a total stands from its goal, in words; `open` is the line for a goal not reached. */
export function goalLine(done: number, goal: number, words: {open: string, past: string, met: string}, unit: string): string {
    const left = goal * 10 - done
    return (left < 0 ? words.past : left === 0 ? words.met : words.open)
        .replace("{km}", short(Math.abs(left))).replace("{goal}", goal.toLocaleString("en-US")).replaceAll("{unit}", unit)
}

/**
 * How much of its row a goal bar fills, in percent to one place. ANY TOTAL OVER NOTHING FILLS SOME OF IT: the first
 * kilometre of a year rounds to 0.0 of its goal, and "0.0" is the one fill `GoalBar.astro` draws no bar for.
 */
export const goalFill = (share: number, total: number): string => (total > 0 ? Math.max(0.1, share * 100) : 0).toFixed(1)

/** What was swum in a calendar year, from the stored sessions: Strava's `Swim`, by its local day. */
export function swumKm(year: number, weeks: ReadonlyMap<string, TrainingWeek> = WEEKS): number {
    let metres = 0
    for (const week of weeks.values()) {
        for (const s of week.sessions) {
            if (s.sport_type === "Swim" && s.start_local.startsWith(`${year}-`)) metres += s.metres
        }
    }
    return metres / 1000
}

export type YearFigures = {
    year: number
    goals: {cycling: number, running: number, swimming?: number}
    km: {cycling: number, running: number, swimming: number}
}

const thisYear = (): YearFigures => {
    const {cycling, running, swimming} = goalsOf(GOAL_YEAR)
    return {
        year: GOAL_YEAR,
        goals: {cycling: cycling.total_goal, running: running.total_goal, swimming: swimming?.total_goal},
        km: {cycling: goalForSport("cycling").raw_progress, running: goalForSport("running").raw_progress, swimming: swumKm(GOAL_YEAR)},
    }
}

export function yearRows({goals, km}: YearFigures = thisYear()): YearRow[] {
    const sports = [
        {sport: "cycling", name: TRAINING.lanes.ride, goal: goals.cycling, km: km.cycling},
        {sport: "running", name: TRAINING.lanes.run, goal: goals.running, km: km.running},
        {sport: "swimming", name: TRAINING.lanes.swim, goal: goals.swimming, km: km.swimming},
    ] as const
    const scale = Math.max(1, ...sports.map((s) => s.goal === undefined ? 0 : s.km / s.goal))
    return sports.map(({sport, name, goal, km: done}) => {
        if (goal === undefined) return {sport, name}
        const target = goal.toLocaleString("en-US")
        const unit = TRAINING.unit
        return {
            sport, name,
            goal: {
                done: tenthsText(tenthsOf(done)), target, unit,
                fill: goalFill(done / goal / scale, done),
                at: (100 / scale).toFixed(1),
                line: goalLine(tenthsOf(done), goal, {open: YEAR_SO_FAR.to_goal, past: YEAR_SO_FAR.past_goal, met: YEAR_SO_FAR.met_goal}, unit),
            },
        }
    })
}
