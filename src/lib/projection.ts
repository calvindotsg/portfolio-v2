/**
 * WHAT A RACE IS ON A GIVEN DAY, and the dates the site prints. Everything here is derived at build time from the race
 * data and a day, and nothing forecasts.
 *
 * THE SITE'S CLOCK. Two dates, and they answer different questions.
 *
 *   `UPDATED_AT` is the Strava bot's stamp: the day the kilometres last moved. It stays frozen when nothing moves, and it
 *   is what the dateline prints.
 *
 *   `BUILD_DATE` (`./today.ts`) is the day it is, in Singapore. Every calendar question takes it: whether a race is
 *   still to come, and how far off it is. On the stamp a race would stay "booked" for as long as the owner rested.
 *
 * `tests/clock-split.test.ts` holds the split, by mocking the bot's JSON so the two days differ.
 */
import stravaProgress from "../data/strava-progress.json"
import {PATCHES} from "../content/races"
import {MONTHS_LONG, MS_PER_DAY} from "./dates"
import {type RaceEvent, recordingsOf} from "./race"
import {BUILD_DATE} from "./today"

export const UPDATED_AT: string = stravaProgress.updated_at

/** An ISO `yyyy-mm-dd` day as milliseconds, or `NaN` for anything else, a day that does not exist included. */
export function parseIsoDate(iso: string): number {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return NaN
    const ms = Date.parse(`${iso}T00:00:00Z`)
    if (Number.isNaN(ms)) return NaN
    // `Date.parse` rolls 30 February over to March, so the round trip is the check
    return new Date(ms).toISOString().slice(0, 10) === iso ? ms : NaN
}

/**
 * A recording and a time together mean the race was run, whatever the day: this is the only way a race can be finished
 * on the day it happens. See the note above `EVENTS` in `src/data/races/index.ts` before adding either.
 */
const hasRecording = (event: RaceEvent): boolean =>
    event.elapsed_time !== undefined && recordingsOf(event).length > 0

/** "28 September 2026", or null when the day cannot be read. */
export function formatDateline(iso: string = UPDATED_AT): string | null {
    if (Number.isNaN(parseIsoDate(iso))) return null
    const [y, m, d] = iso.split("-")
    return `${Number(d)} ${MONTHS_LONG[Number(m) - 1]} ${y}`
}

export type PatchState = "finished" | "booked" | "dnf" | "cancelled"

const eventEnd = (event: RaceEvent): string => event.end_date ?? event.date

/**
 * Whether a race is earned, derived every build and never stored: a stored `done` flag goes stale the day after a race
 * and nobody sees it. `outcome` is the exception, because no build can see an abandonment or a cancelled day.
 *
 * A day that cannot be read leaves the race booked: an unearned patch is the safe claim.
 */
export function patchState(event: RaceEvent, iso: string = BUILD_DATE): PatchState {
    if (event.outcome === "dnf") return "dnf"
    if (event.outcome === "cancelled") return "cancelled"
    if (hasRecording(event)) return "finished"
    const today = parseIsoDate(iso)
    const end = parseIsoDate(eventEnd(event))
    if (Number.isNaN(today) || Number.isNaN(end)) return "booked"
    return today > end ? "finished" : "booked"
}

export type OfficialAccount = {
    /** The organiser's clock for the finish. */
    time: string
    /** Which clock that is, in words: the net one, or the gun's. */
    clock: string
}

/** The organiser's own time for a race, the net clock before the gun's, or nothing where none is published. */
export function officialAccount(event: RaceEvent): OfficialAccount | undefined {
    const official = event.official
    if (official === undefined) return undefined
    const time = official.net_time ?? official.gun_time
    if (time === undefined) return undefined
    return {time, clock: official.net_time === undefined ? PATCHES.gun_clock : PATCHES.net_clock}
}

export type NextRace = {
    event: RaceEvent
    /** Days from the build day to the START day. Negative while a multi-day race runs. */
    daysAway: number
    /** True when the race has begun and has not finished. */
    underWay: boolean
}

/** How far a race's start is from `iso`. Null when either date cannot be read. */
export function countFrom(event: RaceEvent, iso: string = BUILD_DATE): NextRace | null {
    const daysAway = Math.round((parseIsoDate(event.date) - parseIsoDate(iso)) / MS_PER_DAY)
    return Number.isNaN(daysAway) ? null : {event, daysAway, underWay: daysAway < 0}
}
