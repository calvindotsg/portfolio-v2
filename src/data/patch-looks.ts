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
import type {ImageMetadata} from "astro";
import group20221204 from "../assets/home/2022-12-04-group.webp";
import lead20221204 from "../assets/patches/2022-12-04-lead.webp";
import side20221204 from "../assets/home/2022-12-04-side.webp";
import wide20221204 from "../assets/patches/2022-12-04-wide.webp";
import close20230507 from "../assets/patches/2023-05-07-close.webp";
import group20230507 from "../assets/home/2023-05-07-group.webp";
import lead20230507 from "../assets/patches/2023-05-07-lead.webp";
import side20230507 from "../assets/home/2023-05-07-side.webp";
import stub20230507 from "../assets/patches/2023-05-07-stub.webp";
import wide20230507 from "../assets/patches/2023-05-07-wide.webp";
import close20230806 from "../assets/patches/2023-08-06-close.webp";
import lead20230806 from "../assets/patches/2023-08-06-lead.webp";
import stub20230806 from "../assets/patches/2023-08-06-stub.webp";
import close20240804 from "../assets/patches/2024-08-04-close.webp";
import group20240804 from "../assets/home/2024-08-04-group.webp";
import lead20240804 from "../assets/patches/2024-08-04-lead.webp";
import side20240804 from "../assets/home/2024-08-04-side.webp";
import stub20240804 from "../assets/patches/2024-08-04-stub.webp";
import close20251214 from "../assets/patches/2025-12-14-close.webp";
import lead20251214 from "../assets/patches/2025-12-14-lead.webp";
import stub20251214 from "../assets/patches/2025-12-14-stub.webp";
import close20260509 from "../assets/patches/2026-05-09-close.webp";
import group20260509 from "../assets/home/2026-05-09-group.webp";
import lead20260509 from "../assets/patches/2026-05-09-lead.webp";
import side20260509 from "../assets/home/2026-05-09-side.webp";
import stub20260509 from "../assets/patches/2026-05-09-stub.webp";
import wide20260509 from "../assets/patches/2026-05-09-wide.webp";
import close20260710 from "../assets/patches/2026-07-10-close.webp";
import group20260710 from "../assets/home/2026-07-10-group.webp";
import lead20260710 from "../assets/patches/2026-07-10-lead.webp";
import side20260710 from "../assets/home/2026-07-10-side.webp";
import stub20260710 from "../assets/patches/2026-07-10-stub.webp";
import wide20260710 from "../assets/patches/2026-07-10-wide.webp";
import group20260729 from "../assets/home/2026-07-29-group.webp";
import lead20260729 from "../assets/patches/2026-07-29-lead.webp";
import side20260729 from "../assets/home/2026-07-29-side.webp";
import wide20260729 from "../assets/patches/2026-07-29-wide.webp";
import close20260802 from "../assets/patches/2026-08-02-close.webp";
import group20260802 from "../assets/home/2026-08-02-group.webp";
import lead20260802 from "../assets/patches/2026-08-02-lead.webp";
import side20260802 from "../assets/home/2026-08-02-side.webp";
import stub20260802 from "../assets/patches/2026-08-02-stub.webp";
import wide20260802 from "../assets/patches/2026-08-02-wide.webp";
import group20260927 from "../assets/home/2026-09-27-group.webp";
import lead20260927 from "../assets/patches/2026-09-27-lead.webp";
import side20260927 from "../assets/home/2026-09-27-side.webp";
import wide20260927 from "../assets/patches/2026-09-27-wide.webp";
import close20261107 from "../assets/patches/2026-11-07-close.webp";
import group20261107 from "../assets/home/2026-11-07-group.webp";
import lead20261107 from "../assets/patches/2026-11-07-lead.webp";
import side20261107 from "../assets/home/2026-11-07-side.webp";
import stub20261107 from "../assets/patches/2026-11-07-stub.webp";
import wide20261107 from "../assets/patches/2026-11-07-wide.webp";
import close20261206 from "../assets/patches/2026-12-06-close.webp";
import group20261206 from "../assets/home/2026-12-06-group.webp";
import lead20261206 from "../assets/patches/2026-12-06-lead.webp";
import side20261206 from "../assets/home/2026-12-06-side.webp";
import stub20261206 from "../assets/patches/2026-12-06-stub.webp";
import wide20261206 from "../assets/patches/2026-12-06-wide.webp";

/** What must stay whole in a crop, as shares of the file: left, top, width, height. */
export type SubjectBox = readonly [number, number, number, number]

/**
 * ONE PHOTO THAT LEADS A PATCH, cut once: across the top on a phone and on the right of the words from a tablet up.
 * Most are 4:3, and a computer draws those 3:2 and cuts a ninth of the height. A file is a crop with no place, time or
 * camera data in it (`tests/patch-photo.test.ts`). `src/content/design-doc.md` has the rules for what may show in one.
 *
 * THE CROP SAYS WHERE ITS SUBJECT IS, hair to feet and hand to hand, and `scripts/gate/browser.mjs` fails when the
 * page cuts that box. A crop that is close on purpose names the box it means to keep.
 */
export type PatchPhoto = {
    src: ImageMetadata
    whole: SubjectBox
    /**
     * Where a computer cuts a 4:3 file: 0 keeps the top, 100 the foot. LEFT OUT, EVERY SCREEN DRAWS THE FILE IN ITS OWN
     * SHAPE, which is for a group as wide as its picture, or two heads that fill it: any cut would take a person.
     */
    at?: number
    /** The original holds no more pixels than this, so the file is smaller than a sharp screen wants. */
    small?: true
    /**
     * THE SAME PHOTO CUT 2:1, where the words can stand on its foot without touching a face or a medal. A tablet and a
     * computer draw it in place of the file above; left out, the words stand beside that one.
     */
    wide?: {src: ImageMetadata, whole: SubjectBox, small?: true}
    /** What it shows, for a reader who cannot see it. */
    alt: string
}

/**
 * THE SAME PHOTO ON THE HOME PAGE'S CARD, where it is as tall as the card, in two cuts (`LatestFinish.astro`). No edge
 * of either cuts a face, and both have to keep him in.
 */
export type HomeCuts = {
    /** Upright, for the narrow strip beside the words on a computer: in a big group, the part of it with him. */
    side: ImageMetadata
    /** Where a strip that is less tall cuts it: 0 keeps the top, 100 the foot. */
    at: number
    /** Everyone, with the faces in the part that is 44% of its width high: a phone has the words under that. */
    group: ImageMetadata
}

export type PatchLook = {
    /** The name on the patch where it is not the race's own: the patch has the year on its date line. */
    title?: string
    /** The event's name in its own language, drawn large. The race's name then stands under it. */
    native?: {text: string, lang: string}
    /** The distance on the patch where the race's own figure is not how the event says it. */
    distance?: string
    /**
     * WHERE THE ORGANISER PUBLISHED THE DISTANCE, where the event's figure and the recording are far apart, on a
     * patch or an attempt. The ledger then has a row for it (`accountsOf`). Told, never guessed from the gap: a gap can be a recording fault.
     */
    distance_source?: string
    /** What a week row calls the event, where its full name is longer than a week row. */
    short?: string
    photo?: PatchPhoto
    home?: HomeCuts
    /** Inside the opened part, on a patch or an attempt: another moment of the event, never the first photo's scene again. */
    close?: {
        src: ImageMetadata
        /** A small cut of it, which stands by the row while the card is closed. */
        stub: ImageMetadata
        alt: string
        /** Where a phone cuts an upright one to 4:3, as in {@link PatchPhoto.at}. */
        at?: number
    }
    /** Why an attempt has an official time all the same, from the race's own record. */
    official_note?: string
}

export const PATCH_LOOKS: Readonly<Record<string, PatchLook>> = {
    "2022-12-04-standard-chartered-singapore-half-marathon": {
        photo: {src: lead20221204, whole: [0.1, 0.17, 0.62, 0.76], at: 74, small: true, wide: {src: wide20221204, whole: [0.2, 0.06, 0.5, 0.73], small: true},
            alt: "Two runners smile side by side and hold up their medals, a big wheel and palms behind them."},
        home: {side: side20221204, at: 35, group: group20221204},
    },
    "2023-05-07-ocbc-cycle-singapore": {
        photo: {src: lead20230507, whole: [0.07, 0.13, 0.9, 0.55], at: 0, wide: {src: wide20230507, whole: [0.02, 0.04, 0.96, 0.45], small: true},
            alt: "Two riders, in red and white jerseys, throw their arms wide on a bridge by the water."},
        home: {side: side20230507, at: 64.3, group: group20230507},
        close: {src: close20230507, stub: stub20230507, alt: "On race pack collection day, Calvin leans low over an exercise bike and grins."},
    },
    "2023-08-06-pesta-sukan-round-island-bike-adventure": {
        photo: {src: lead20230806, whole: [0.01, 0.04, 0.97, 0.8], at: 0,
            alt: "Two riders smile on a path beside the road, a folding bike between them."},
        close: {src: close20230806, stub: stub20230806, alt: "A rider looks out at the sea from an empty path, late in the day."},
    },
    "2024-08-04-pesta-sukan-round-island-bike-adventure": {
        photo: {src: lead20240804, whole: [0.07, 0, 0.8, 0.8], at: 0, small: true,
            alt: "A rider in a helmet and cycling jersey smiles at the camera from close up, the sky behind."},
        home: {side: side20240804, at: 7.4, group: group20240804},
        close: {src: close20240804, stub: stub20240804, alt: "A wet path beside the sea under grey cloud."},
    },
    "2025-12-14-ocbc-cycle-johor-bahru": {
        official_note: "Missed the cut-off of the 42 km ride and was sent onto the shortcut.",
        distance_source: "the organiser's 42 km road ride, 2025, on the results page its race links",
        photo: {src: lead20251214, whole: [0.1, 0.02, 0.8, 0.8], at: 0,
            alt: "A rider shouts with joy among three others in the same jersey, a crowd with bikes waiting behind them."},
        close: {src: close20251214, stub: stub20251214, alt: "A rider in a helmet stands on a wide road, both hands on their cheeks."},
    },
    "2026-05-09-ocbc-cycle-singapore-virtual-ride": {
        distance: "100 km", distance_source: "https://ocbccycle.com/rides-100km-vr/, the event's own page: 100km Virtual Ride",
        photo: {src: lead20260509, whole: [0.02, 0.13, 0.96, 0.6], at: 50, small: true, wide: {src: wide20260509, whole: [0.02, 0.03, 0.95, 0.75], small: true},
            alt: "Calvin and a group in cycling kit crowd together on a deck by the boats."},
        home: {side: side20260509, at: 79.9, group: group20260509},
        close: {src: close20260509, stub: stub20260509, alt: "The group sits at outdoor tables with food, some of them waving."},
    },
    "2026-07-10-mbg-dcr-2026-phuket-to-krabi": {
        distance: "321 km",
        photo: {src: lead20260710, whole: [0.03, 0.4, 0.94, 0.35], wide: {src: wide20260710, whole: [0.02, 0.3, 0.96, 0.4], small: true},
            alt: "A large group of riders on a lawn, with bikes, flags and a banner."},
        home: {side: side20260710, at: 35.1, group: group20260710},
        close: {src: close20260710, stub: stub20260710, at: 72, alt: "A rider climbs a rock barefoot."},
    },
    "2026-07-29-garmin-run-virtual-challenge": {
        distance: "10 km",
        photo: {src: lead20260729, whole: [0.25, 0.015, 0.55, 0.6], at: 0, wide: {src: wide20260729, whole: [0.25, 0.01, 0.45, 0.62], small: true},
            alt: "Two runners smile on outdoor steps in the evening."},
        home: {side: side20260729, at: 56.6, group: group20260729},
    },
    "2026-08-02-pesta-sukan-round-island-bike-adventure": {
        distance: "122 km", distance_source: "the organiser's event page, 2026: Estimated Total Distance: 122 km approx",
        photo: {src: lead20260802, whole: [0.02, 0.05, 0.92, 0.88], small: true, wide: {src: wide20260802, whole: [0.04, 0.05, 0.88, 0.45], small: true},
            alt: "Calvin and seven riders hold up their medals on the grass."},
        home: {side: side20260802, at: 67.5, group: group20260802},
        close: {src: close20260802, stub: stub20260802, alt: "A group smiles round a table of burgers and fries, most of them in cycling clothes."},
    },
    "2026-09-27-the-kiprun-singapore-2026": {
        title: "The Kiprun Singapore",
        photo: {src: lead20260927, whole: [0.1, 0.02, 0.85, 0.8], at: 0, small: true, wide: {src: wide20260927, whole: [0.1, 0.01, 0.75, 0.77], small: true},
            alt: "Three runners smile and show their medals."},
        home: {side: side20260927, at: 61.2, group: group20260927},
    },
    "2026-11-07-formosa-the-extended-cycling-de-taiwan": {
        distance_source: "the tour's own page and route book, 2026: 1,022 km in nine days",
        short: "Formosa", native: {text: "四極點大環島", lang: "zh-Hant"},
        photo: {src: lead20261107, whole: [0.04, 0.4, 0.93, 0.58], at: 100, wide: {src: wide20261107, whole: [0.03, 0.05, 0.94, 0.6]},
            alt: "A large tour group in the dunes behind its purple banner, hands raised, a light tower behind them."},
        home: {side: side20261107, at: 35, group: group20261107},
        close: {src: close20261107, stub: stub20261107, alt: "Five people pose at night around a painted statue of a bear with a drink."},
    },
    "2026-12-06-byd-singapore-international-marathon": {
        photo: {src: lead20261206, whole: [0.04, 0.02, 0.9, 0.6], at: 0, wide: {src: wide20261206, whole: [0.2, 0.01, 0.58, 0.75]},
            alt: "Calvin and his brother smile and hold up their medals."},
        home: {side: side20261206, at: 35, group: group20261206},
        close: {src: close20261206, stub: stub20261206, alt: "Calvin smiles widely at the finish, one arm up with a water bottle in his hand."},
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
