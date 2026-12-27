/**
 * THE HOME PAGE'S TWO DECKS, AND WHERE EACH CARD OPENS.
 *
 * ONE FUNCTION KNOWS A RACE'S ADDRESS ({@link raceHref}): its place on its own year's training page.
 * That address holds on both sides of a new year, because this year's page is served there too.
 */
import {NEXT_EVENT} from "../content/home"
import {EVENTS} from "../data/races"
import {FLAGS, PATCH_LOOKS, type Flag, type PatchLook} from "../data/patch-looks"
import {bookedEvents, formatPatchDate, officialAccount, patchState, type NextRace} from "./projection"
import {entriesOf, entryKm, raceAnchor, recordingsOf, type Entry, type RaceEvent} from "./race"
import {BUILD_DATE} from "./today"
import type {Sport} from "./goal"

export const raceHref = (event: RaceEvent): string => `/training/${event.date.slice(0, 4)}/#${raceAnchor(event)}`

/** "in 85 days", as both the home deck and this year's training page say it. */
export const countdown = (race: NextRace): string =>
    race.underWay ? NEXT_EVENT.under_way
        : race.daysAway === 0 ? NEXT_EVENT.today
        : race.daysAway === 1 ? NEXT_EVENT.tomorrow
        : NEXT_EVENT.in_days.replace("{days}", String(race.daysAway))

export type FinishCard = {
    href: string
    name: string
    sport: Sport
    /** "6 DEC 2026 · 42.20 km · 4:54:52". */
    meta: string
    /** Said to a screen reader only: the flag line is the picture of it. */
    country: string
    look?: PatchLook
    flag?: Flag
}

/**
 * An event is finished when every leg of it is, AND SOMETHING SAYS SO: a recording or an official
 * time. `patchState` calls a booked race finished once its day has passed, and a race he skipped
 * must not head this deck the morning after.
 */
const finished = ({legs}: Entry, iso: string): boolean => legs.every((leg) =>
    patchState(leg, iso) === "finished" && (recordingsOf(leg).length > 0 || officialAccount(leg) !== undefined))

/** One event's date, over all its legs. */
const datesOf = ({legs}: Entry): string | null => {
    const last = legs[legs.length - 1]
    return formatPatchDate(legs.length === 1 ? legs[0] : {...legs[0], end_date: last.end_date ?? last.date} as RaceEvent)
}

/** EVERY BOOKED EVENT, SOONEST FIRST, a tour as one card that counts down to its first leg. */
export function nextEvents(booked: readonly NextRace[] = bookedEvents()): (NextRace & {name: string, date: string | null, km: number})[] {
    return entriesOf(booked.map((r) => r.event)).map((entry) => ({
        ...booked.find((r) => r.event === entry.legs[0])!,
        name: entry.name, date: datesOf(entry), km: entryKm(entry),
    }))
}

/**
 * EVERY FINISHED EVENT, LATEST FIRST, a tour as one card.
 *
 * THE DISTANCE IS THE ORGANISER'S WHERE THEY PUBLISHED ONE, and the recorded distance otherwise, as
 * the signed page prints it. THE TIME IS ONLY EVER THE ORGANISER'S, so a time never stands beside a
 * distance from another source (`OfficialResult` in `./race.ts`). The race's own patch has both
 * accounts: the 2026 tour of Taiwan reads 1022.00 km here and its recorded 937.31 km there.
 */
export function latestFinishes(iso: string = BUILD_DATE, events: readonly RaceEvent[] = EVENTS): FinishCard[] {
    return entriesOf(events)
        .filter((entry) => finished(entry, iso))
        .sort((a, b) => (a.legs[0].date < b.legs[0].date ? 1 : a.legs[0].date > b.legs[0].date ? -1 : a.name < b.name ? -1 : 1))
        .map((entry) => {
            const [first] = entry.legs
            const alone = entry.legs.length === 1
            const official = alone ? officialAccount(first) : undefined
            const km = (alone ? first.advertised_km : undefined) ?? entryKm(entry)
            return {
                href: raceHref(first),
                name: entry.name,
                sport: first.sport,
                meta: [datesOf(entry), `${km.toFixed(2)} km`, official?.time].filter(Boolean).join(" · "),
                country: first.country,
                look: PATCH_LOOKS[raceAnchor(first)],
                flag: FLAGS[first.country],
            }
        })
}

/** Every event ever entered, whatever became of it, a tour once. */
export const eventCount = (events: readonly RaceEvent[] = EVENTS): number => entriesOf(events).length
