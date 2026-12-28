/**
 * WHAT ONE FINISHER PATCH SAYS THAT ITS RACE DOES NOT: a shorter or native title, or the distance as the event
 * itself puts it. And the flag line of each country.
 *
 * AN ORGANISER'S COLOURS ARE NOT HERE ON PURPOSE. On a patch red is a ride and blue is a run, as
 * everywhere on the site, so a blue mark on a ride would say the wrong thing.
 *
 * AN EVENT WITH NO ENTRY STILL GETS A PATCH, with its own name and figure, and a country with no flag gets no
 * line. The calendar finishes a race by itself the morning after it, and that build must not stop.
 *
 * Keyed by the address of the event's first leg (`raceAnchor` in `src/lib/race.ts`);
 * `tests/latest-finish.test.ts` holds every key to a race that exists.
 */
export type PatchLook = {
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
    "2026-05-09-ocbc-cycle-singapore-virtual-ride": {distance: "100 km"},
    "2026-07-10-mbg-dcr-2026-phuket-to-krabi": {distance: "321 km"},
    "2026-07-29-garmin-run-virtual-challenge": {distance: "10 km"},
    "2026-08-02-pesta-sukan-round-island-bike-adventure": {distance: "122 km"},
    "2026-09-27-the-kiprun-singapore-2026": {title: "The Kiprun Singapore"},
    "2026-11-07-formosa-the-extended-cycling-de-taiwan": {
        short: "Formosa", native: {text: "四極點大環島", lang: "zh-Hant"},
    },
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
