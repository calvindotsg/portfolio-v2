/**
 * ONE EVENT ON A TRAINING PAGE, AS ROWS TO PRINT: each account of it, its links, each day or part of
 * it, and the strip that says how fast it was. A finisher patch and a DNF box read the same rows, so
 * the two cannot come to differ (`tests/training-page.test.ts`).
 *
 * NOTHING A READER CAN DIVIDE CROSSES TWO SOURCES, as in a race's ledger: a row holds one source's distance
 * beside the same source's clock.
 */
import {PATCHES} from "../content/races"
import {TRAINING} from "../content/training"
import {PATCH_LOOKS} from "../data/patch-looks"
import {SPLITS, type PaceStrip, type SpeedStrip} from "../data/splits"
import {daysBetween, MONTHS, MONTHS_LONG, plusDays} from "./dates"
import {kmText} from "./distance"
import {officialAccount} from "./projection"
import {entryKm, raceKm, recordingKm, recordingsOf, stravaActivityUrl, type Entry, type RaceEvent} from "./race"
import {eventDates, spanWords} from "./training-year"

const seconds = (clock: string): number => clock.split(":").reduce((sum, part) => sum * 60 + Number(part), 0)
const clockOf = (total: number): string =>
    `${Math.floor(total / 3600)}:${[Math.floor(total / 60) % 60, total % 60].map((n) => String(n).padStart(2, "0")).join(":")}`

export type AccountRow = {source: string, distance: string, clock?: string}

/**
 * The organiser's account where there is one, then the recording's. An event with no official time whose published distance
 * is far from the recorded one has that distance as a row with no clock, so a reader meets one format for a distance.
 */
export function accountsOf(entry: Entry): AccountRow[] {
    const [first] = entry.legs
    const alone = entry.legs.length === 1
    const official = alone ? officialAccount(first) : undefined
    const elapsed = alone ? first.elapsed_time : first.tour_elapsed_time
    return [
        ...(official === undefined || first.advertised_km === undefined
            ? PATCH_LOOKS[entry.id]?.distance_source ? [{source: PATCHES.event_row, distance: kmText(Number.parseFloat(patchDistance(entry).replaceAll(",", "")))}] : []
            : [{source: PATCHES.official_row, distance: kmText(first.advertised_km), clock: `${official.time} ${official.clock}`}]),
        ...(entry.legs.every((leg) => recordingsOf(leg).length > 0)
            ? [{source: PATCHES.recorded_row, distance: kmText(entryKm(entry)), clock: elapsed && `${elapsed} ${TRAINING.elapsed}`}] : []),
    ]
}

export type EventLink = {href: string, label: string, name: string}
const naming = (entry: Entry) => `${entry.name}, ${eventDates(entry)}`

/** The results sheet, then the recording. An event in several recordings has its links in {@link partsOf}. */
export function linksOf(entry: Entry): EventLink[] {
    const url = entry.legs[0].official?.url
    const files = entry.legs.flatMap(recordingsOf)
    return [
        ...(url === undefined ? [] : [{href: url, label: TRAINING.results, name: `${TRAINING.results}: ${naming(entry)}`}]),
        ...(files.length !== 1 ? [] : [{href: stravaActivityUrl(files[0]), label: TRAINING.strava, name: `${TRAINING.strava}: ${naming(entry)}`}]),
    ]
}

export type PartRow = {label: string, figures: string, link?: EventLink, /** A part of the day above it. */ inner?: true}
/** A day with no `leg` is a rest day, unless the organiser cancelled the leg of that day. */
type Day = {n: number, date: string, leg?: RaceEvent, cancelled: boolean}

/** An event over several days: its days in order, the ones nobody rode among them. */
const daysOf = ({legs, cancelled = []}: Entry): Day[] => {
    if (legs.length === 1) return []
    const count = daysBetween(legs[0].date, legs[legs.length - 1].date) + 1
    return Array.from({length: count}, (_, i) => {
        const date = plusDays(legs[0].date, i)
        return {n: i + 1, date, leg: legs.find((leg) => leg.date === date), cancelled: cancelled.some((leg) => leg.date === date)}
    })
}
const dayLabel = (n: number, date: string) =>
    TRAINING.day_date.replace("{n}", String(n)).replace("{date}", spanWords(date, date))

/** Each day or part with its own figures and link, or undefined for an event in one recording. */
export function partsOf(entry: Entry): {summary: string, rows: PartRow[]} | undefined {
    const [first] = entry.legs
    const files = recordingsOf(first)
    const link = (what: string, href: string): EventLink =>
        ({href, label: TRAINING.strava, name: `${TRAINING.strava}, ${what}: ${naming(entry)}`})
    const figures = (distance: number, clock?: string) => [kmText(distance), clock].filter(Boolean).join(" · ")

    const tour = daysOf(entry)
    if (tour.length > 0) return {summary: TRAINING.show_days, rows: tour.flatMap(({n, date, leg, cancelled}): PartRow[] => {
        if (leg === undefined) return [{label: dayLabel(n, date), figures: cancelled ? TRAINING.cancelled_day : TRAINING.rest_day}]
        const own = recordingsOf(leg)
        const whole = {label: dayLabel(n, date), figures: figures(raceKm(leg), leg.elapsed_time)}
        if (own.length === 1) return [{...whole, link: link(TRAINING.day.replace("{n}", String(n)), stravaActivityUrl(own[0]))}]
        return [whole, ...own.map((file, i): PartRow => {
            const what = TRAINING.day_part.replace("{n}", String(n)).replace("{m}", String(i + 1))
            return {label: what, figures: figures(recordingKm(file), file.elapsed_time), link: link(what, stravaActivityUrl(file)), inner: true}
        })]
    })}
    if (files.length < 2) return undefined

    const daily = first.end_date !== undefined && daysBetween(first.date, first.end_date) + 1 === files.length
    // the time between two recordings is the race's own clock less both of theirs; three would leave no way to share it out
    const gap = !daily && files.length === 2 && first.elapsed_time !== undefined
        ? clockOf(seconds(first.elapsed_time) - files.reduce((sum, f) => sum + seconds(f.elapsed_time), 0)) : undefined
    return {
        summary: daily ? TRAINING.show_days : TRAINING.show_parts,
        rows: files.flatMap((file, i): PartRow[] => {
            const what = (daily ? TRAINING.day : TRAINING.part).replace("{n}", String(i + 1))
            return [
                {
                    label: daily ? dayLabel(i + 1, plusDays(first.date, i)) : what,
                    figures: figures(recordingKm(file), file.elapsed_time), link: link(what, stravaActivityUrl(file)),
                },
                ...(i === 0 && gap !== undefined ? [{label: TRAINING.stop_after.replace("{n}", "1"), figures: gap}] : []),
            ]
        }),
    }
}

/** A race still to come has its distance as its organiser says it, "21.1 km". */
export function patchDistance(entry: Entry): string {
    const [first] = entry.legs
    const km = (entry.legs.length === 1 ? first.advertised_km : undefined) ?? entryKm(entry)
    return PATCH_LOOKS[entry.id]?.distance
        ?? (recordingsOf(first).length === 0 ? `${km.toLocaleString("en-US")} ${TRAINING.unit}` : kmText(km))
}

// ── the strip ────────────────────────────────────────────────────────────────────────────────

/** One bar: `reads` is what the slider shows on it and `spoken` the same in full words, `column` its place in the grid, from 1. */
export type StripBar = {reads: string, spoken: string, height: number, column: number, mark?: "fast" | "slow", tag?: string}
export type StripView = {
    kind: "pace" | "speed"
    name: string
    caption: string
    extremes: string
    /** The whole strip in words, for a reader who cannot see it. */
    says: string
    columns: string
    bars: StripBar[]
    /** A day or an hour nobody rode, drawn as a box in the row. */
    gaps: {column: number, word: string, says: string}[]
    averageAt: number
    /** Grid columns each average line crosses: it stops at a gap. */
    averageSpans: string[]
    axis: {span: string, words: string[], /** A word dropped where the patch is narrow. */ lead?: string}[]
    foot: string[]
    note?: string
}

const marked = (bars: StripBar[], tags: {slow: boolean}, known: {fastest?: number, slowest?: number} = {}): StripBar[] => {
    const heights = bars.map((b) => b.height)
    const fast = known.fastest ? known.fastest - 1 : heights.indexOf(Math.max(...heights))
    const slow = known.slowest ? known.slowest - 1 : heights.indexOf(Math.min(...heights))
    return bars.map(({tag, ...b}, i) => ({
        ...b, mark: i === fast ? "fast" : i === slow ? "slow" : undefined,
        tag: i === fast || (tags.slow && i === slow) ? tag : undefined,
    }))
}

/**
 * EVERY BAR STARTS AT ZERO, so half as tall is half as fast. Pace is drawn as speed: faster is taller.
 * A height is a share of the fastest bar, from the printed figures, in percent to one place.
 */
const share = (part: number): number => Math.round(part * 1000) / 10

const inWords = new Intl.DurationFormat("en-GB", {style: "long"})
/** "6:04" as it is said aloud: "6 minutes, 4 seconds". */
const spokenPace = (pace: string): string => {
    const total = seconds(pace)
    return inWords.format({minutes: Math.floor(total / 60), seconds: total % 60})
}
/** "2 Aug" as it is said aloud: "2 August". */
const monthsInFull = (words: string): string =>
    words.replace(new RegExp(`\\b(${MONTHS.join("|")})\\b`, "g"), (short) => MONTHS_LONG[MONTHS.indexOf(short)])
// the start's wait is said of the first kilometre wherever its reading is
const waited = (strip: PaceStrip, i: number, bar: string): string =>
    strip.start_wait && i === 0 ? TRAINING.pace_wait_bar.replace("{bar}", bar) : bar

function paceView(strip: PaceStrip): StripView {
    const kms = strip.bars.map((pace, i) => ({n: i + 1, pace}))
    const quickest = Math.min(...strip.bars.map(seconds))
    const bars = marked(strip.bars.map((pace, i) => {
        return {
            reads: waited(strip, i, `km ${i + 1} · ${pace} /km`),
            spoken: waited(strip, i, TRAINING.spoken_pace.replace("{n}", String(i + 1)).replace("{time}", spokenPace(pace))),
            height: share(quickest / seconds(pace)), column: i + 1, tag: pace,
        }
    }), {slow: strip.start_wait === undefined})
    const at = (mark: StripBar["mark"]) => strip.bars[bars.findIndex((b) => b.mark === mark)]
    return {
        kind: "pace", name: TRAINING.pace_name, caption: TRAINING.pace_name,
        extremes: TRAINING.extremes.replace("{slow}", at("slow")).replace("{fast}", at("fast")),
        says: (strip.start_wait ? TRAINING.pace_wait : TRAINING.pace_say)
            .replace("{list}", kms.map(({n, pace}) => `km ${n} ${pace}`).join(", ")),
        columns: `repeat(${kms.length}, 1fr)`,
        bars, gaps: [], averageAt: share(quickest / seconds(strip.average)), averageSpans: ["1 / -1"],
        axis: kms.filter(({n}) => kms.length <= 10 || n === 1 || n % 10 === 0)
            .map(({n}) => ({span: String(n), words: [String(n)]})),
        foot: [TRAINING.average_pace.replace("{pace}", strip.average),
            TRAINING.halves.replace("{first}", strip.halves[0]).replace("{second}", strip.halves[1])],
        note: strip.start_wait && TRAINING.pace_wait_note.replace("{pace}", strip.bars[0]),
    }
}

function speedView(strip: SpeedStrip, entry: Entry): StripView {
    const [first] = entry.legs
    const n = String(strip.per_km)
    const tour = daysOf(entry)
    const daily = first.end_date !== undefined
    const breakdown = partsOf(entry)
    const plain = strip.parts.length === 1
    const quickest = Math.max(...strip.parts.flatMap((part) => part.bars))

    // every stretch of the row in order: a part of the ride, or a day off between two of them
    type Stretch = {short: string, reads: string, says: string, part?: SpeedStrip["parts"][number], gap?: {word: string, says: string}, /** A grid track, where the word needs more than a rest day's. */ width?: string}
    const parts = [...strip.parts]
    const stretches: Stretch[] = plain
        ? [{short: "", reads: spanWords(first.date, first.date), says: spanWords(first.date, first.date), part: parts[0]}]
        : tour.length > 0 ? tour.map(({n: day, date, leg, cancelled}): Stretch => {
            const short = leg === undefined ? spanWords(date, date) : TRAINING.day.replace("{n}", String(day))
            if (leg !== undefined) return {short, reads: `${short}, ${spanWords(date, date)}`, says: `${short} ${spanWords(date, date)}`, part: parts.shift()}
            return cancelled
                ? {short, reads: "", says: `${short}, ${TRAINING.cancelled_day}`, width: "4.5rem",
                    gap: {word: TRAINING.cancelled_word, says: TRAINING.cancelled_say.replace("{date}", short)}}
                : {short, reads: "", says: `${short}, ${TRAINING.rest_day}`, gap: {word: TRAINING.rest_word, says: TRAINING.rest_say.replace("{date}", short)}}
        })
        : parts.flatMap((part, i): Stretch[] => {
            const short = (daily ? TRAINING.day : TRAINING.part).replace("{n}", String(i + 1))
            const date = spanWords(plusDays(first.date, i), plusDays(first.date, i))
            const gap = !daily && i === 0 ? breakdown?.rows.find((r) => r.link === undefined)?.figures : undefined
            return [
                {short, reads: daily ? `${short}, ${date}` : short, says: daily ? `${short} ${date}` : short, part},
                ...(gap === undefined ? [] : [{short: "", reads: "", says: TRAINING.stop_list.replace("{time}", gap),
                    gap: {word: TRAINING.stop_word, says: TRAINING.stop_say.replace("{time}", gap)}}]),
            ]
        })

    const columns: string[] = []
    const bars: StripBar[] = []
    const gaps: StripView["gaps"] = []
    const axis: StripView["axis"] = []
    const averageSpans: string[] = []
    const says: string[] = []
    let from = 1
    const crowded = strip.parts.length > 3
    stretches.forEach((stretch, i) => {
        if (i > 0) columns.push("6px")
        const start = columns.length + 1
        if (stretch.gap !== undefined) {
            averageSpans.push(`${from} / ${start - 1}`)
            columns.push(stretch.width ?? "2.4rem")
            gaps.push({column: start, ...stretch.gap})
            from = start + 2
            says.push(stretch.says)
            if (stretch.short !== "") axis.push({span: String(start), words: [stretch.short]})
            return
        }
        const {km, bars: list} = stretch.part!
        const words = list.map((speed, k) => {
            const a = k * strip.per_km + 1
            const b = Math.min(km, (k + 1) * strip.per_km)
            columns.push(`${b - a + 1}fr`)
            const distance = (a === b ? TRAINING.spoken_km : TRAINING.spoken_kms).replace("{a}", String(a)).replace("{b}", String(b))
            const spoken = `${monthsInFull(stretch.reads)}, ${[distance, TRAINING.spoken_speed.replace("{speed}", String(speed))].join(", ")}`
            bars.push({reads: `${stretch.reads} · km ${a} to ${b} · ${speed} km/h`, spoken, height: share(speed / quickest), column: columns.length, tag: String(speed)})
            return `km ${a} to ${b} ${speed} km/h`
        })
        says.push(`${stretch.says}: ${words.join(", ")}`)
        const span = `${start} / ${columns.length + 1}`
        axis.push(plain ? {span, words: ["km 1", String(km)]}
            : crowded ? {span, words: [stretch.short.replace(/^\D+/, "")], lead: i === 0 ? stretch.short.replace(/\d+$/, "") : undefined}
            : {span, words: [stretch.short]})
    })
    averageSpans.push(`${from} / ${columns.length + 1}`)
    const done = marked(bars, {slow: true}, strip)
    const speedAt = (mark: StripBar["mark"]) => done.find((b) => b.mark === mark)?.tag ?? ""
    return {
        kind: "speed", name: TRAINING.speed_name.replace("{n}", n), caption: TRAINING.speed_caption.replace("{n}", n),
        extremes: TRAINING.extremes.replace("{slow}", speedAt("slow")).replace("{fast}", speedAt("fast")),
        says: TRAINING.speed_say.replace("{n}", n).replace("{list}", says.join("; ")),
        columns: columns.join(" "), bars: done, gaps, averageAt: share(Number(strip.average) / quickest), averageSpans, axis,
        foot: [TRAINING.average_speed.replace("{speed}", strip.average)],
    }
}

/** The event's strip, or undefined on the days between a finish and its figures being stored. */
export function stripOf(entry: Entry): StripView | undefined {
    const strip = SPLITS[entry.id]
    return strip === undefined ? undefined : strip.kind === "pace" ? paceView(strip) : speedView(strip, entry)
}
