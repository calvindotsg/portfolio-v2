/**
 * ONE CALENDAR YEAR OF TRAINING, AS THE THINGS ITS PAGE DRAWS: the totals against their goals, the
 * years before it, every month and week, and the events on the months they happened in.
 *
 * Pure: the year, the day and the data are arguments, so a test can stand on either side of midnight
 * on 1 January. `../components/TrainingYear.astro` draws it and `./training-doc.ts` writes it.
 *
 * EVERY SUM IS BY A SESSION'S OWN DAY, never by the week file it is stored in. The last week of 2026
 * ends on 3 January 2027, so a week that crosses two months or two years is drawn in both, each half
 * holding its own days. The twelve months then add up to the year.
 *
 * "THIS YEAR" IS {@link GOAL_YEAR}, the home page's year, so the two pages change over in one build.
 */
import {TRAINING} from "../content/training"
import {PATCHES} from "../content/races"
import {EVENTS} from "../data/races"
import {GOAL_YEAR, PAST_GOALS, YEAR_GOALS} from "../data/goals"
import {WEEKS} from "../data/weeks"
import {patchState, type PatchState} from "./projection"
import {entriesOf, kmFromMetres, raceKm, recordingsOf, stillOn, type Entry, type RaceEvent} from "./race"
import {PATCH_LOOKS} from "../data/patch-looks"
import {goalLine, tenthsText} from "./year-so-far"
import {BUILD_DATE} from "./today"
import {isoWeekKey, sportOf, type TrainingWeek} from "./training"

/** The order the page prints them in. The chart's word for each sport is the class its bar wears. */
export const LANES = ["ride", "run", "swim"] as const
export type Lane = (typeof LANES)[number]

type Session = {day: string, lane: Lane, metres: number, id: string}

const laneOf = (sportType: string): Lane | null => {
    if (sportType === "Swim") return "swim"
    const sport = sportOf(sportType)
    return sport === "cycling" ? "ride" : sport === "running" ? "run" : null
}

const sessionsOf = (weeks: ReadonlyMap<string, TrainingWeek>): Session[] =>
    [...weeks.values()]
        .flatMap((week) => week.sessions)
        .flatMap((s) => {
            const lane = laneOf(s.sport_type)
            return lane === null ? [] : [{day: s.start_local.slice(0, 10), lane, metres: s.metres, id: s.id}]
        })
        .sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0))

/** Metres to tenths of a kilometre, rounded down as every distance on this site is. */
const tenths = (metres: number): number => Math.floor(kmFromMetres(Math.round(metres * 1e6) / 1e6) * 10 + 1e-9)

const between = (sessions: readonly Session[], lane: Lane, from: string, to: string): Session[] =>
    sessions.filter((s) => s.lane === lane && s.day >= from && s.day <= to)
const metresIn = (sessions: readonly Session[], lane: Lane, from: string, to: string): number =>
    between(sessions, lane, from, to).reduce((sum, s) => sum + s.metres, 0)

const goalOf = (lane: Lane, year: number): number | undefined => {
    const now = YEAR_GOALS[year]
    if (lane === "swim") return now?.swimming?.total_goal
    if (lane === "run") return now?.running.total_goal
    return (now ?? PAST_GOALS[year])?.cycling.total_goal
}

const eventYear = (event: RaceEvent): number => Number(event.date.slice(0, 4))

/** Every year with a page: from the first event he entered to the last one booked. */
export const TRAINING_YEARS: readonly number[] = (() => {
    const years = [GOAL_YEAR, ...EVENTS.map(eventYear)]
    const first = Math.min(...years)
    return Array.from({length: Math.max(...years) - first + 1}, (_, i) => first + i)
})()

// ── the year's totals ────────────────────────────────────────────────────────────────────────

export type GoalBar = {
    /** Shares of the row in percent, to one place: what is done, and where the goal stands. */
    fill: string
    at: string
    line: string
}

export type PastYears = {
    sentence: string
    /** Oldest style last: the drawing puts this year's own line on top. */
    lines: {rank: number, points: string}[]
    goalY?: string
    labels: {kind: string, text: string, bottom: string}[]
    rows: {when: string, words: string}[]
}

/** `goal`, in a year still to come: the figure that year has. A value that does not exist yet is not a zero. */
export type YearTotal = {lane: Lane, name: string, km?: string, goal?: string, bar?: GoalBar, past?: PastYears}

const pct = (share: number): string => (share * 100).toFixed(1)
const km = (t: number): string => `${tenthsText(t)} ${TRAINING.unit}`
const dayOfYear = (day: string): number =>
    Math.round((Date.parse(day) - Date.parse(`${day.slice(0, 4)}-01-01`)) / 86_400_000)
const daysIn = (year: number): number => dayOfYear(`${year}-12-31`) + 1

/** Two labels closer than a line of text are moved apart, the lower one first, inside the chart. */
const LABEL_GAP = 11.5
function spread<T extends {at: number}>(labels: readonly T[]): T[] {
    const out = labels.map((l) => ({...l})).sort((a, b) => a.at - b.at)
    for (let i = 1; i < out.length; i++) out[i].at = Math.max(out[i].at, out[i - 1].at + LABEL_GAP)
    for (let i = out.length - 1, top = 100; i >= 0; i--) {
        out[i].at = Math.min(out[i].at, Math.max(top, labels.length > 1 ? 0 : out[i].at))
        top = out[i].at - LABEL_GAP
    }
    return out
}

type Data = {sessions: readonly Session[], iso: string}

/** One year's running total as steps across a 1000 by 300 box: flat, then up on each day trained. */
function steps(lane: Lane, year: number, top: number, {sessions, iso}: Data): {points: string, share: number} {
    const mine = between(sessions, lane, `${year}-01-01`, `${year}-12-31`)
    const end = mine.length === 0 ? 0 : year === Number(iso.slice(0, 4)) ? dayOfYear(iso) : daysIn(year) - 1
    const days = daysIn(year)
    const at = (day: number, total: number) => `${(day / days * 1000).toFixed(0)},${(300 - total / top * 300).toFixed(1)}`
    let total = 0
    const points = [at(0, 0)]
    for (const day of new Set(mine.map((s) => s.day))) {
        points.push(at(dayOfYear(day), total))
        total += mine.reduce((sum, s) => sum + (s.day === day ? s.metres / 1000 : 0), 0)
        points.push(at(dayOfYear(day), total))
    }
    points.push(at(end + 1, total))
    return {points: points.join(" "), share: total / top}
}

function pastYears(lane: Lane, year: number, first: number, closed: boolean, data: Data): PastYears | undefined {
    const total = (y: number) => tenths(metresIn(data.sessions, lane, `${y}-01-01`, `${y}-12-31`))
    const now = total(year)
    const goal = goalOf(lane, year)
    const earlier = Array.from({length: Math.max(0, year - first)}, (_, i) => year - 1 - i)
    if ((now === 0 && goal === undefined) || !earlier.some((y) => total(y) > 0)) return undefined

    const last = year - 1
    const before = total(last)
    const underWay = !closed && now > 0
    // 29 February has no twin the year before, so a leap day is held against the 28th
    const sameDay = `${last}${data.iso.slice(4) === "-02-29" ? "-02-28" : data.iso.slice(4)}`
    const byNow = tenths(metresIn(data.sessions, lane, `${last}-01-01`, sameDay))
    const say = (words: string, t: number) => words.replace("{km}", km(t)).replace("{year}", String(last))
    const sentence = before === 0 ? say(TRAINING.past_none, 0)
        : now === 0 ? say(last < Number(data.iso.slice(0, 4)) ? TRAINING.past_ended : TRAINING.past_stands, before)
        : closed ? say(now >= before ? TRAINING.past_more : TRAINING.past_less, Math.abs(now - before))
        : say(now >= byNow ? TRAINING.past_ahead : TRAINING.past_behind, Math.abs(now - byNow))

    const drawn = [year, ...[year - 1, year - 2].filter((y) => y >= first && total(y) > 0)]
    const top = Math.max(goal ?? 0, ...drawn.map((y) => total(y) / 10)) * 1.02
    const lines = drawn.map((y, rank) => ({rank, year: y, ...steps(lane, y, top, data)}))
    return {
        sentence,
        lines: lines.map(({rank, points}) => ({rank, points})),
        goalY: goal === undefined ? undefined : (300 - goal / top * 300).toFixed(1),
        labels: spread([
            ...lines.map((l) => ({kind: `k${l.rank}`, text: String(l.year), at: l.share * 100})),
            ...(goal === undefined ? [] : [{kind: "kg", text: TRAINING.goal_label, at: goal / top * 100}]),
        ]).map(({kind, text, at}) => ({kind, text, bottom: at.toFixed(1)})),
        rows: [
            ...(underWay && before > 0 ? [{
                when: TRAINING.past_by.replace("{year}", String(last)).replace("{day}", dayWords(sameDay)),
                words: km(byNow),
            }] : []),
            ...earlier.map((y) => {
                const t = total(y)
                const target = goalOf(lane, y)
                return {
                    when: String(y),
                    words: t === 0 ? TRAINING.none
                        : target === undefined ? km(t)
                        : TRAINING.past_of.replace("{km}", tenthsText(t)).replace("{goal}", `${target.toLocaleString("en-US")} ${TRAINING.unit}`),
                }
            }),
        ],
    }
}

// ── months and weeks ─────────────────────────────────────────────────────────────────────────

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
/** "27 Dec". */
const dayWords = (day: string): string => `${Number(day.slice(8))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`
/** "21 to 27 Dec", "27 Jul to 2 Aug", or one day by itself. */
export const spanWords = (from: string, to: string): string =>
    from === to ? dayWords(from)
        : TRAINING.span.replace("{from}", from.slice(0, 7) === to.slice(0, 7) ? String(Number(from.slice(8))) : dayWords(from))
            .replace("{to}", dayWords(to))
/** "19 to 23 Apr 2027". */
export const eventDates = ({legs}: Entry): string => {
    const last = legs[legs.length - 1]
    const to = last.end_date ?? last.date
    return `${legs[0].date.slice(0, 4) === to.slice(0, 4) ? spanWords(legs[0].date, to)
        : `${dayWords(legs[0].date)} ${legs[0].date.slice(0, 4)} to ${dayWords(to)}`} ${to.slice(0, 4)}`
}
const plusDays = (day: string, n: number): string =>
    new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
/** Monday is 0. */
const weekday = (day: string): number => (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7

export type Cell = {lane: Lane, name: string, /** Absent where nothing was done. */ km?: string, eventKm?: string,
    /** Percent of the scale, and the event's percent of the bar. */ width: string, eventWidth?: string, most: boolean}
export type WeekPart = {
    label: string
    /** The dates, apart from the week's name where that names another year. */
    dates?: string
    tags: {lane: Lane, text: string}[]
    ahead: boolean
    current: boolean
    id?: string
    cells: Cell[]
}
/** `entry` is the event with every leg; `drawn` is what its box tells, without the cancelled ones (`stillOn` in `./race.ts`). */
export type EventBox = {entry: Entry, drawn: Entry, state: PatchState, /** Booked still, and its first day is past. */ underWay: boolean, lane: Lane, id: string}
export type Month = {name: string, id: string, ahead: boolean, open: boolean, cells: Cell[], weeks: WeekPart[], events: EventBox[]}

/** A tour is booked while any leg of it is, finished when every leg that ran is, and otherwise its first exception. */
export const entryState = (entry: Entry, iso: string): PatchState => {
    const states = stillOn(entry).legs.map((leg) => patchState(leg, iso))
    return states.find((s) => s === "booked") ?? states.find((s) => s !== "finished") ?? "finished"
}
const entryLane = ({legs}: Pick<Entry, "legs">): Lane => (legs[0].sport === "cycling" ? "ride" : "run")

/** One entry as a box to draw. */
export const eventBox = (entry: Entry, iso: string = BUILD_DATE): EventBox => {
    const drawn = stillOn(entry)
    const state = entryState(entry, iso)
    return {entry, drawn, state, underWay: state === "booked" && drawn.legs[0].date < iso, lane: entryLane(drawn), id: entry.id}
}

const weekLabel = (from: string, to: string, year: number): Pick<WeekPart, "label" | "dates"> => {
    const [weekYear, week] = isoWeekKey(from).split("-")
    return Number(weekYear) === year ? {label: `${week} · ${spanWords(from, to)}`}
        : {label: TRAINING.week_of.replace("{week}", week).replace("{year}", weekYear), dates: spanWords(from, to)}
}

const listed = (words: readonly string[]): string =>
    words.length < 2 ? words.join() : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`

/**
 * ONE SENTENCE ABOUT A YEAR'S PAGE, for its description: its two longest events, in the order they come,
 * and the sports he did or has a goal for. An event's own year is dropped from its name, and an event
 * whose name still holds a digit is passed over, so nothing in the sentence goes stale in a kept preview.
 */
export function describeYear(year: number, now = false, {events = EVENTS, weeks = WEEKS}: Pick<Inputs, "events" | "weeks"> = {}): string {
    const sessions = sessionsOf(weeks)
    const did = LANES.filter((lane) => metresIn(sessions, lane, `${year}-01-01`, `${year}-12-31`) > 0 || goalOf(lane, year) !== undefined)
    // a year with nothing recorded and no goal yet names the sports of its races, and an empty one none
    const entries = entriesOf(events)
    const legs = entries.flatMap((entry) => stillOn(entry).legs).filter((leg) => eventYear(leg) === year)
    const raced = LANES.filter((lane) => legs.some((leg) => entryLane({legs: [leg]}) === lane))
    const sports = listed((did.length > 0 ? did : raced).map((lane) => TRAINING.sports[lane])) || TRAINING.sports_none
    if (now) return TRAINING.description_now.replace("{sports}", sports)
    const far = (entry: Entry) => entry.legs.reduce((sum, leg) => sum + raceKm(leg), 0)
    const races = entries
        .filter((entry) => eventYear(entry.legs[0]) === year)
        .map(stillOn)
        .map((entry) => ({entry, name: entry.name.replace(` ${year}`, "")}))
        .filter(({name}) => !/\d/.test(name))
        .sort((a, b) => far(b.entry) - far(a.entry))
        .slice(0, 2)
        .sort((a, b) => (a.entry.legs[0].date < b.entry.legs[0].date ? -1 : 1))
        .map(({name}) => name)
    return (races.length === 0 ? TRAINING.description_no_race : TRAINING.description)
        .replace("{races}", listed(races)).replace("{sports}", sports)
}

export type TrainingYear = {
    year: number
    /** This year, the one `/training/` itself shows. */
    current: boolean
    nav: {year: number, href: string, note?: string, here: boolean}[]
    totals: YearTotal[]
    /** "2026 so far", "2027 goals" or "2025 in all". */
    totalsHeading: string
    thisWeek?: {href: string, week: string, words: string}
    /** The sport a phone opens on: the one with the most events. */
    opens: Lane
    /**
     * The sports this page draws a column for. `spare` is one with nothing done and no goal: a phone's button
     * still opens it and a wide screen leaves it out. In a year with one sport there is only that one.
     */
    lanes: {lane: Lane, name: string, full?: string, events: string, spare: boolean}[]
    /** Every month is still ahead, so the columns have nothing to head. */
    empty: boolean
    key?: {scale: string, each?: string}
    striped: boolean
    months: Month[]
}

type Inputs = {
    iso?: string
    current?: number
    years?: readonly number[]
    weeks?: ReadonlyMap<string, TrainingWeek>
    events?: readonly RaceEvent[]
}

export function trainingYear(year: number, {
    iso = BUILD_DATE, current = GOAL_YEAR, years = TRAINING_YEARS, weeks = WEEKS, events = EVENTS,
}: Inputs = {}): TrainingYear {
    const data: Data = {sessions: sessionsOf(weeks), iso}
    const {sessions} = data
    const first = `${year}-01-01`
    const last = `${year}-12-31`
    const closed = year < current
    const underWay = year === current
    const toCome = year > current

    // a box stands at the day it tells, unless that day is in another year than its address
    const dayOf = ({entry, drawn}: EventBox): string =>
        (eventYear(drawn.legs[0]) === year ? drawn : entry).legs[0].date
    const boxes: EventBox[] = entriesOf(events)
        .filter((entry) => eventYear(entry.legs[0]) === year)
        .map((entry) => eventBox(entry, iso))
        .sort((a, b) => (dayOf(a) < dayOf(b) ? -1 : 1))
    const eventIds = new Set(events
        .filter((e) => patchState(e, iso) === "finished")
        .flatMap((e) => recordingsOf(e).map((r) => r.id)))

    // totals
    const yearMetres = (lane: Lane) => metresIn(sessions, lane, first, last)
    const scale = Math.max(1, ...LANES.map((lane) => {
        const goal = goalOf(lane, year)
        return goal === undefined ? 0 : tenths(yearMetres(lane)) / 10 / goal
    }))
    const totals = LANES.map((lane): YearTotal => {
        const done = tenths(yearMetres(lane))
        const goal = goalOf(lane, year)
        const share = goal === undefined ? 0 : done / 10 / goal / scale
        return {
            lane,
            name: TRAINING.lanes[lane],
            km: done > 0 || (goal !== undefined && !toCome) ? km(done) : undefined,
            goal: toCome && goal !== undefined ? km(goal * 10).replace(".0", "") : undefined,
            bar: goal === undefined || toCome ? undefined : {
                fill: pct(share), at: pct(1 / scale),
                line: goalLine(done, goal, {
                    open: closed ? TRAINING.under_goal : done === 0 ? TRAINING.goal_line : TRAINING.to_goal,
                    past: TRAINING.past_goal, met: TRAINING.met_goal,
                }, TRAINING.unit),
            },
            past: pastYears(lane, year, years[0], closed, data),
        }
    })

    // months and weeks: one scale for each sport, its biggest month, in the printed figures
    const monthTotals = (lane: Lane) => MONTHS.map((_, m) => {
        const head = `${year}-${String(m + 1).padStart(2, "0")}`
        return tenths(metresIn(sessions, lane, `${head}-01`, `${head}-31`))
    })
    const byMonth = Object.fromEntries(LANES.map((lane) => [lane, monthTotals(lane)])) as Record<Lane, number[]>
    const biggest = (lane: Lane) => Math.max(...byMonth[lane])
    const cells = (from: string, to: string, month?: number): Cell[] => LANES.map((lane) => {
        const mine = between(sessions, lane, from, to)
        const metres = mine.reduce((sum, s) => sum + s.metres, 0)
        const done = tenths(metres)
        const inEvent = mine.reduce((sum, s) => sum + (eventIds.has(s.id) ? s.metres : 0), 0)
        return {
            lane,
            name: TRAINING.lanes[lane],
            km: done > 0 ? tenthsText(done) : undefined,
            width: pct(biggest(lane) > 0 ? done / biggest(lane) : 0),
            eventKm: inEvent > 0 ? tenthsText(tenths(inEvent)) : undefined,
            eventWidth: inEvent > 0 ? pct(inEvent / metres) : undefined,
            most: month !== undefined && done > 0 && byMonth[lane].indexOf(biggest(lane)) === month,
        }
    })
    const tagsOf = (from: string, to: string): WeekPart["tags"] => boxes.flatMap(({drawn: entry, state, underWay: begun, lane, id}) => {
        const end = entry.legs[entry.legs.length - 1]
        if (state === "cancelled" || entry.legs[0].date > to || (end.end_date ?? end.date) < from) return []
        const name = PATCH_LOOKS[id]?.short ?? PATCH_LOOKS[id]?.title ?? entry.name
        const word = state === "dnf" ? PATCHES.dnf_result : begun ? TRAINING.tag_under_way : PATCHES.booked_label
        return [{lane, text: state === "finished" ? name : TRAINING.tag_state.replace("{state}", word).replace("{event}", name)}]
    })
    const months = MONTHS.map((name, m): Month => {
        const head = `${year}-${String(m + 1).padStart(2, "0")}`
        const end = plusDays(m === 11 ? `${year + 1}-01-01` : `${year}-${String(m + 2).padStart(2, "0")}-01`, -1)
        const parts: WeekPart[] = []
        for (let from = `${head}-01`; from <= end;) {
            const sunday = plusDays(from, 6 - weekday(from))
            const to = sunday < end ? sunday : end
            const here = underWay && from <= iso && iso <= to
            parts.push({
                ...weekLabel(from, to, year),
                tags: tagsOf(from, to),
                ahead: from > iso, current: here,
                id: here ? isoWeekKey(from).slice(5).toLowerCase() : undefined,
                cells: cells(from, to),
            })
            from = plusDays(to, 1)
        }
        return {
            name, id: head, ahead: `${head}-01` > iso, open: underWay && iso.startsWith(head),
            cells: cells(`${head}-01`, end, m), weeks: parts,
            events: boxes.filter((box) => dayOf(box).startsWith(head)),
        }
    })

    // this week, cut at the year's own ends
    const monday = plusDays(iso, -weekday(iso))
    const from = monday < first ? first : monday
    const to = plusDays(monday, 6) > last ? last : plusDays(monday, 6)
    const weekKm = LANES.map((lane) => ({lane, t: tenths(metresIn(sessions, lane, from, to))})).filter(({t}) => t > 0)
    const {label, dates} = weekLabel(from, to, year)

    const trained = LANES.filter((lane) => biggest(lane) > 0)
    const wanted = LANES.filter((lane) => biggest(lane) > 0 || goalOf(lane, year) !== undefined)
    // a year that is over with one sport in it has one column, and no buttons to choose by
    const drawn: readonly Lane[] = closed && trained.length === 1 ? trained : LANES
    const held = (lane: Lane) => boxes.filter((box) => box.lane === lane).length
    const most = Math.max(...drawn.map(held))
    return {
        year,
        current: underWay,
        nav: years.map((y) => ({
            year: y, href: y === current ? "/training/" : `/training/${y}/`, here: y === year,
            note: y === current ? TRAINING.nav_this_year : y > current ? TRAINING.nav_booked : undefined,
        })),
        totals,
        totalsHeading: (closed ? TRAINING.totals_past : toCome ? TRAINING.totals_ahead : TRAINING.totals_now).replace("{year}", String(year)),
        // in January the page can still be last year's, until the new goals are in; it then has no such week
        thisWeek: underWay && first <= iso && iso <= last ? {
            href: `#${isoWeekKey(iso).slice(5).toLowerCase()}`,
            week: dates === undefined ? label : `${label} · ${dates}`,
            words: weekKm.length === 0 ? TRAINING.week_nothing
                : weekKm.map(({lane, t}) => `${TRAINING.lanes[lane].toLowerCase()} ${km(t)}`).join(", "),
        } : undefined,
        opens: drawn.find((lane) => held(lane) === most)!,
        lanes: drawn.map((lane) => ({
            lane, name: TRAINING.lanes[lane],
            full: biggest(lane) > 0 ? TRAINING.full_bar.replace("{month}", MONTHS[byMonth[lane].indexOf(biggest(lane))])
                .replace("{km}", tenthsText(biggest(lane))) : undefined,
            events: held(lane) === 0 ? TRAINING.events_none : held(lane) === 1 ? TRAINING.events_one
                : TRAINING.events_many.replace("{n}", String(held(lane))),
            // ride and run are the two columns of a year with nothing in it yet
            spare: !(wanted.length === 0 ? ["ride", "run"] : wanted).includes(lane),
        })),
        empty: months.every((m) => m.ahead),
        key: trained.length === 0 ? undefined : {
            scale: TRAINING.scale,
            each: trained.length === 1 ? undefined
                : TRAINING.scale_each.replace("{sports}", listed(trained.map((lane) => TRAINING.lanes[lane].toLowerCase()))),
        },
        striped: months.some((m) => m.cells.some((c) => c.eventWidth !== undefined)),
        months,
    }
}
