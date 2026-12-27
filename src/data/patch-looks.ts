/**
 * EACH FINISHER PATCH'S OWN COLOURS: the edge and the mark the organiser's event wears, and the
 * flag line of the country it was held in. They are data about an event, not theme tokens: a patch is an
 * object and looks the same in both themes, as the signed home page and `/training` draw it.
 *
 * AN EVENT WITH NO ENTRY STILL GETS A PATCH, in the site's own ink, and a country with no flag gets no
 * line. The calendar finishes a race by itself the morning after it, and that build must not stop.
 *
 * Keyed by the address of the event's first leg (`raceAnchor` in `src/lib/race.ts`);
 * `tests/latest-finish.test.ts` holds every key to a race that exists.
 */
export type PatchLook = {
    edge: string
    mark: string
    /** The name on the patch where it is not the race's own: the patch has the year on its date line. */
    title?: string
    /** The event's name in its own language, drawn large. The race's name then goes on the date's side. */
    native?: {text: string, lang: string}
    /** The distance on the patch where the race's own figure is not how the event says it. */
    distance?: string
    /** What a week row calls the event, where its full name is longer than a week row. */
    short?: string
}

export const PATCH_LOOKS: Readonly<Record<string, PatchLook>> = {
    "2022-12-04-standard-chartered-singapore-half-marathon": {edge: "#0073DC", mark: "#00C100"},
    "2023-05-07-ocbc-cycle-singapore": {edge: "#E22726", mark: "#E22726"},
    "2024-08-04-pesta-sukan-round-island-bike-adventure": {edge: "#CC202E", mark: "#F69D1F"},
    "2026-05-09-ocbc-cycle-singapore-virtual-ride": {edge: "#E22726", mark: "#E22726", distance: "100 KM"},
    "2026-07-10-mbg-dcr-2026-phuket-to-krabi": {edge: "#359DDB", mark: "#359DDB", distance: "321 KM"},
    "2026-07-29-garmin-run-virtual-challenge": {edge: "#009BD9", mark: "#009BD9", distance: "10 KM"},
    "2026-08-02-pesta-sukan-round-island-bike-adventure": {edge: "#CC202E", mark: "#F69D1F", distance: "122 KM"},
    "2026-09-27-the-kiprun-singapore-2026": {edge: "#FF20BE", mark: "#FF20BE", title: "The Kiprun Singapore"},
    "2026-11-07-formosa-the-extended-cycling-de-taiwan": {
        edge: "#2557DE", mark: "#F6C744", short: "Formosa", native: {text: "四極點大環島", lang: "zh-Hant"},
    },
    "2026-12-06-byd-singapore-international-marathon": {edge: "#335FF6", mark: "#E34125", distance: "42.195 KM"},
}

/** One band of a flag line. `edged` gives a colour too dark for the patch's ground a hairline of its own. */
export type FlagBand = {colour: string, share: number, edged?: true}

export type Flag = {bands: readonly FlagBand[], /** The bands stand apart, where two of them meet as one. */ apart?: true}

export const FLAGS: Readonly<Record<string, Flag>> = {
    Singapore: {apart: true, bands: [
        {colour: "#EF3340", share: 38}, {colour: "#FFFFFF", share: 32},
        {colour: "#EF3340", share: 175}, {colour: "#FFFFFF", share: 251},
    ]},
    Taiwan: {bands: [
        {colour: "#000095", share: 96, edged: true}, {colour: "#FFFFFF", share: 85},
        {colour: "#000095", share: 96, edged: true}, {colour: "#FE0000", share: 643},
    ]},
    Thailand: {bands: [
        {colour: "#A51931", share: 1}, {colour: "#F4F5F8", share: 1}, {colour: "#2D2A4A", share: 2, edged: true},
        {colour: "#F4F5F8", share: 1}, {colour: "#A51931", share: 1},
    ]},
    Malaysia: {bands: [
        {colour: "#071D4A", share: 59, edged: true}, {colour: "#FEDC00", share: 24}, {colour: "#071D4A", share: 59, edged: true},
        {colour: "#FFFFFF", share: 37.5}, {colour: "#D60132", share: 37.5}, {colour: "#FFFFFF", share: 37.5},
        {colour: "#D60132", share: 37.5}, {colour: "#FFFFFF", share: 37.5}, {colour: "#D60132", share: 37.5},
    ]},
}
