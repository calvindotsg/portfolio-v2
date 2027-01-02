/**
 * HOW FAST EACH EVENT WAS, PART BY PART: the strip inside its card. A race he did not finish has one too: he
 * rode those kilometres, and the card's word is what says DNF.
 *
 * A run is elapsed pace for each kilometre. A ride is speed while moving over equal stretches, one
 * list for each day or part. Both were worked out from the recordings' own second-by-second data,
 * which this site does not hold.
 *
 * ONLY THE PRINTED FIGURES ARE STORED. A bar's height is worked out from its figure in
 * `src/lib/event-view.ts`, from zero, so a stretch half as fast is half as tall.
 *
 * Keyed like `./patch-looks.ts`, by the address of the event's first leg. An event with no entry gets
 * its patch without a strip, which is what the morning after a race looks like.
 */
export type PaceStrip = {
    kind: "pace"
    /** Kilometre 1 holds the wait to cross the start line, and the strip says so. */
    start_wait?: true
    /** Minutes for each kilometre over the whole recording. */
    average: string
    halves: readonly [string, string]
    bars: readonly string[]
}

export type SpeedStrip = {
    kind: "speed"
    /** How many kilometres one bar covers. The last bar of a part covers what is left. */
    per_km: number
    average: string
    /**
     * Which bar was fastest and which was slowest, counted from 1 over the whole strip, where two print the
     * same figure: the recording knows and the rounded figures do not.
     */
    fastest?: number
    slowest?: number
    /** One for each day, or for each recording of one day. `km` is whole kilometres. */
    parts: readonly {km: number, bars: readonly number[]}[]
}

export const SPLITS: Readonly<Record<string, PaceStrip | SpeedStrip>> = {
    "2022-12-04-standard-chartered-singapore-half-marathon": {
        kind: "pace", start_wait: true, average: "10:00", halves: ["10:29", "9:31"],
        bars: ["21:35", "5:13", "6:49", "7:14", "9:05", "8:57", "10:46", "12:02", "9:59", "10:01", "9:28", "13:02", "10:07", "8:45", "8:14", "8:00", "9:04", "9:34", "11:08", "9:54", "10:13", "10:47", "9:46"],
    },
    "2023-05-07-ocbc-cycle-singapore": {
        kind: "speed", per_km: 2, average: "15.3",
        parts: [
            {km: 22, bars: [14, 20, 16, 19, 20, 18, 12, 18, 17, 17, 9]},
        ],
    },
    "2023-08-06-pesta-sukan-round-island-bike-adventure": {
        kind: "speed", per_km: 10, average: "14.6", fastest: 5,
        parts: [
            {km: 87, bars: [15, 16, 15, 12, 16, 16, 15, 13, 13]},
            {km: 22, bars: [14, 14, 13]},
        ],
    },
    "2024-08-04-pesta-sukan-round-island-bike-adventure": {
        kind: "speed", per_km: 10, average: "24.8",
        parts: [
            {km: 17, bars: [28, 25]},
            {km: 117, bars: [25, 27, 23, 27, 29, 22, 28, 29, 24, 20, 23, 22]},
        ],
    },
    "2025-12-14-ocbc-cycle-johor-bahru": {
        kind: "speed", per_km: 10, average: "20.6",
        parts: [
            {km: 78, bars: [28, 19, 18, 22, 19, 21, 19, 23]},
        ],
    },
    "2026-05-09-ocbc-cycle-singapore-virtual-ride": {
        kind: "speed", per_km: 10, average: "26.9",
        parts: [
            {km: 130, bars: [29, 28, 28, 21, 30, 31, 28, 26, 25, 27, 28, 27, 25]},
        ],
    },
    "2026-07-10-mbg-dcr-2026-phuket-to-krabi": {
        kind: "speed", per_km: 20, average: "26.6",
        parts: [
            {km: 163, bars: [21, 27, 27, 31, 29, 27, 27, 27, 26]},
            {km: 158, bars: [27, 27, 27, 28, 25, 26, 28, 26]},
        ],
    },
    "2026-07-29-garmin-run-virtual-challenge": {
        kind: "pace", average: "5:45", halves: ["5:56", "5:35"],
        bars: ["5:51", "5:43", "5:55", "6:04", "6:08", "6:00", "5:47", "6:10", "5:24", "4:34"],
    },
    "2026-08-02-pesta-sukan-round-island-bike-adventure": {
        kind: "speed", per_km: 10, average: "23.7", slowest: 8,
        parts: [
            {km: 160, bars: [26, 25, 20, 21, 24, 24, 23, 20, 22, 23, 23, 27, 27, 24, 25, 28]},
        ],
    },
    "2026-09-27-the-kiprun-singapore-2026": {
        kind: "pace", average: "5:28", halves: ["5:35", "5:24"],
        bars: ["5:21", "5:37", "5:41", "5:43", "5:33", "5:41", "5:41", "5:35", "5:37", "4:27"],
    },
    "2026-11-07-formosa-the-extended-cycling-de-taiwan": {
        kind: "speed", per_km: 80, average: "22.2", fastest: 5, slowest: 10,
        parts: [
            {km: 99, bars: [23, 22]},
            {km: 119, bars: [24, 26]},
            {km: 148, bars: [26, 22]},
            {km: 129, bars: [25, 22]},
            {km: 96, bars: [19, 19]},
            {km: 116, bars: [23, 22]},
            {km: 61, bars: [19]},
            {km: 94, bars: [22, 20]},
            {km: 69, bars: [20]},
        ],
    },
    "2026-12-06-byd-singapore-international-marathon": {
        kind: "pace", average: "6:53", halves: ["6:41", "7:04"],
        bars: ["6:40", "6:37", "6:39", "6:39", "6:37", "6:20", "6:17", "6:29", "6:46", "6:43", "6:22", "6:31", "6:36", "6:22", "5:56", "6:47", "6:39", "6:49", "8:45", "6:50", "6:55", "6:38", "6:46", "7:40", "6:44", "6:54", "6:56", "7:17", "7:03", "7:38", "7:26", "7:17", "6:47", "7:16", "6:34", "6:58", "7:16", "7:31", "7:06", "7:24", "7:05", "7:00", "6:01"],
    },
}
