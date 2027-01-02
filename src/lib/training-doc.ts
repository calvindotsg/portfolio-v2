/**
 * A TRAINING PAGE AS MARKDOWN, for an agent that would rather read than render. It is written from the
 * same model as the page (`./training-year.ts`, `./event-view.ts`), so a figure cannot differ between
 * them: a distance, a clock, a count or a state word typed here would be a second home for it.
 *
 * It says what the page draws. The strips' readings are left out, one line for each kilometre of a
 * marathon being the thing a reader of this form came to avoid.
 */
import {PATCHES} from "../content/races"
import {TRAINING} from "../content/training"
import {GOAL_YEAR} from "../data/goals"
import {kmText} from "./distance"
import {accountsOf, linksOf, partsOf, patchDistance} from "./event-view"
import {entryKm} from "./race"
import {eventDates, trainingYear, type Cell, type EventBox} from "./training-year"

const STATE = {
    finished: PATCHES.finished_name, booked: PATCHES.booked_label, dnf: PATCHES.dnf_name, cancelled: PATCHES.cancelled_label,
} as const

const cellWords = (cells: readonly Cell[]): string => {
    const done = cells.filter((c) => c.km !== undefined)
    if (done.length === 0) return TRAINING.none
    return done.map((c) => `${c.name} ${c.km} ${TRAINING.unit}${c.eventKm === undefined ? ""
        : `, ${TRAINING.event_part.replace("{km}", `${c.eventKm} ${TRAINING.unit}`)}`}`).join("; ")
}

function eventLines({drawn: entry, state, underWay}: EventBox): string[] {
    const accounts = accountsOf(entry).map((a) => [a.source, a.distance, a.clock].filter(Boolean).join(" "))
    // the event's own distance leads its patch, and is left out here where an account already says it
    const told = accountsOf(entry).some((a) => a.source !== PATCHES.recorded_row) || accounts.some((a) => a.includes(patchDistance(entry)))
    const own = state === "finished" && !told ? [patchDistance(entry)] : []
    const facts = [eventDates(entry), entry.legs[0].country, underWay ? TRAINING.tag_under_way : STATE[state], ...own,
        ...(state === "finished" || state === "dnf" ? accounts : [kmText(entryKm(entry))])]
    return [`- **${entry.name}** · ${facts.join(" · ")}`, ...linksOf(entry).map((l) => `  - [${l.name}](${l.href})`),
        ...(partsOf(entry)?.rows ?? []).map(({label, figures, link}) =>
            `  - ${label}: ${figures}${link === undefined ? "" : ` · [${link.name}](${link.href})`}`)]
}

export function renderTrainingYear(year: number = GOAL_YEAR): string {
    const {totals, totalsHeading, thisWeek, months} = trainingYear(year)
    return [
        `# ${TRAINING.heading}${TRAINING.heading_year.replace("{year}", String(year))}`, "", `## ${totalsHeading}`, "",
        ...totals.flatMap(({name, km, goal, bar, past}) => [
            `- ${name}: ${[km ?? goal ?? TRAINING.none_in.replace("{year}", String(year)), bar?.line, past?.sentence].filter(Boolean).join("; ")}`,
            ...(past?.rows.map((r) => `  - ${r.when}: ${r.words}`) ?? []),
        ]),
        ...(thisWeek === undefined ? [] : ["", `${TRAINING.week_link}, ${thisWeek.week}: ${thisWeek.words}.`]),
        ...months.flatMap((month) => [
            "", `## ${month.name}: ${month.ahead ? TRAINING.ahead_label : cellWords(month.cells)}`, "",
            ...month.weeks.map((w) => `- ${w.dates === undefined ? w.label : `${w.label} · ${w.dates}`}: ${
                [w.ahead ? TRAINING.ahead_label : cellWords(w.cells), ...w.tags.map((t) => t.text)].join("; ")}`),
            ...(month.events.length === 0 ? [] : ["", ...month.events.flatMap(eventLines)]),
        ]),
        "",
    ].join("\n")
}
