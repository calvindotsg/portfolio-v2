/**
 * THE HOME PAGE'S TWO DECKS, AND WHERE EACH CARD OPENS.
 *
 * ONE FUNCTION KNOWS A RACE'S ADDRESS ({@link raceHref}): its place on its own year's training page.
 * That address holds on both sides of a new year, because this year's page is served there too.
 */
import {kmText} from "./distance"
import {NEXT_EVENT} from "../content/home"
import {EVENTS} from "../data/races"
import {FLAGS, PATCH_LOOKS, type Flag, type HomeCuts} from "../data/patch-looks"
import {countFrom, officialAccount, patchState, type NextRace} from "./projection"
import {entriesOf, entryKm, raceAnchor, recordingsOf, stillOn, type Entry, type RaceEvent} from "./race"
import {BUILD_DATE} from "./today"
import type {Sport} from "./goal"
import {eventDates} from "./training-year"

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
    /** "42.20 km". */
    distance: string
    /** The organiser's own, where there is one. */
    time?: string
    date: string
    country: string
    flag?: Flag
    home?: HomeCuts
}

/**
 * An event is finished when every leg that ran is, AND SOMETHING SAYS SO: a recording or an official
 * time. `patchState` calls a booked race finished once its day has passed, and a race he skipped
 * must not head this deck the morning after.
 */
const finished = ({legs}: Entry, iso: string): boolean => legs.every((leg) =>
    patchState(leg, iso) === "finished" && (recordingsOf(leg).length > 0 || officialAccount(leg) !== undefined))

/** The last day of an event's last leg. */
const endOf = ({legs}: Entry): string => {
    const last = legs[legs.length - 1]
    return last.end_date ?? last.date
}

/**
 * `event` is the first leg, whose box on the training page is the whole event's: IT IS FOR THE ADDRESS ONLY,
 * because it may be cancelled. `entry` is what is still on, and every word a card prints comes from there.
 */
export type NextEvent = NextRace & {entry: Entry, name: string, sport: Sport, country: string, date: string, km: number}

/**
 * EVERY EVENT WITH A LEG STILL BOOKED, SOONEST FIRST, a tour as one card that counts down to its first leg.
 *
 * THE WHOLE TOUR IS GROUPED, not only the legs still to come: once its first leg is ridden the card
 * keeps the tour's dates, distance and address, and says it is under way. A cancelled leg counts in none
 * of the figures, and the card still opens the one box its training page draws (`stillOn` in `./race.ts`).
 */
export function nextEvents(iso: string = BUILD_DATE, events: readonly RaceEvent[] = EVENTS): NextEvent[] {
    return entriesOf(events).filter(({legs}) => legs.some((leg) => patchState(leg, iso) === "booked")).flatMap((whole) => {
        const entry = stillOn(whole)
        const [{sport, country}] = entry.legs
        const start = countFrom(entry.legs[0], iso)
        return start ? [{...start, event: whole.legs[0], entry, name: entry.name, sport, country, date: eventDates(entry), km: entryKm(entry)}] : []
    }).sort((a, b) => a.daysAway - b.daysAway || (a.name < b.name ? -1 : 1))
}

/**
 * EVERY FINISHED EVENT, THE LAST TO END FIRST, a tour as one card.
 *
 * THE DISTANCE IS THE EVENT'S OWN, as its finisher patch says it (`PATCH_LOOKS`) or as the organiser
 * published it, and the recorded distance otherwise. THE TIME IS ONLY EVER THE ORGANISER'S, so a time
 * never stands beside a distance from another source (`OfficialResult` in `./race.ts`). The race's own
 * patch has both accounts: the 2026 tour of Taiwan reads 1,022 km here and its recorded 937.31 km there.
 */
export function latestFinishes(iso: string = BUILD_DATE, events: readonly RaceEvent[] = EVENTS): FinishCard[] {
    return entriesOf(events)
        .map((whole) => ({whole, href: raceHref(whole.legs[0]), entry: stillOn(whole)}))
        .filter(({entry}) => finished(entry, iso))
        .sort(({entry: a}, {entry: b}) => (endOf(a) < endOf(b) ? 1 : endOf(a) > endOf(b) ? -1 : a.name < b.name ? -1 : 1))
        .map(({whole, href, entry}) => {
            const [first] = entry.legs
            const alone = entry.legs.length === 1
            const official = alone ? officialAccount(first) : undefined
            const km = (alone ? first.advertised_km : undefined) ?? entryKm(entry)
            const look = PATCH_LOOKS[raceAnchor(whole.legs[0])]
            return {
                href,
                name: look?.title ?? entry.name,
                sport: first.sport,
                distance: look?.distance ?? kmText(km),
                time: official?.time,
                date: eventDates(entry),
                country: first.country,
                flag: FLAGS[first.country],
                home: look?.home,
            }
        })
}

/** Every event ever entered, whatever became of it, a tour once. */
export const eventCount = (events: readonly RaceEvent[] = EVENTS): number => entriesOf(events).length
