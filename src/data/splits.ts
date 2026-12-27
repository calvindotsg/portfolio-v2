/**
 * HOW FAST EACH FINISHED EVENT WAS, PART BY PART: the strip on its Finisher Patch.
 *
 * A run is elapsed pace for each kilometre. A ride is speed while moving over equal stretches, one
 * list for each day or part. Both were worked out from the recordings' own second-by-second data,
 * which this site does not hold.
 *
 * A PAIR IS [the printed figure, the bar's height in percent], and the height is stored because it
 * comes from the figure before it was rounded: two stretches at 27 km/h can stand 3 % apart. The
 * tallest bar is the fastest and the shortest is the slowest, and nothing here says so twice.
 *
 * Keyed like `./patch-looks.ts`, by the address of the event's first leg. An event with no entry gets
 * its patch without a strip, which is what the morning after a race looks like.
 */
export type PaceStrip = {
    kind: "pace"
    /** Kilometre 1 holds the wait to cross the start line, and the strip says so. */
    start_wait?: true
    /** Minutes for each kilometre over the whole recording, and where its line stands, in percent. */
    average: string
    average_at: number
    halves: readonly [string, string]
    bars: readonly (readonly [string, number])[]
}

export type SpeedStrip = {
    kind: "speed"
    /** How many kilometres one bar covers. The last bar of a part covers what is left. */
    per_km: number
    average: string
    average_at: number
    /** One for each day, or for each recording of one day. `km` is whole kilometres. */
    parts: readonly {km: number, bars: readonly (readonly [number, number])[]}[]
}

export const SPLITS: Readonly<Record<string, PaceStrip | SpeedStrip>> = {
    "2022-12-04-standard-chartered-singapore-half-marathon": {
        kind: "pace", start_wait: true, average: "10:00", average_at: 27.6, halves: ["10:29", "9:31"],
        bars: [["21:35", 20], ["5:13", 100], ["6:49", 64], ["7:14", 58], ["9:05", 35], ["8:57", 37], ["10:46", 22], ["12:02", 20], ["9:59", 28], ["10:01", 27], ["9:28", 32], ["13:02", 20], ["10:07", 27], ["8:45", 39], ["8:14", 44], ["8:00", 47], ["9:04", 36], ["9:34", 31], ["11:08", 20], ["9:54", 28], ["10:13", 26], ["10:47", 22], ["9:46", 29]],
    },
    "2023-05-07-ocbc-cycle-singapore": {
        kind: "speed", per_km: 2, average: "15.3", average_at: 65.2,
        parts: [
            {km: 22, bars: [[14, 53], [20, 100], [16, 69], [19, 88], [20, 96], [18, 84], [12, 44], [18, 87], [17, 74], [17, 77], [9, 19]]},
        ],
    },
    "2024-08-04-pesta-sukan-round-island-bike-adventure": {
        kind: "speed", per_km: 10, average: "24.8", average_at: 72.3,
        parts: [
            {km: 17, bars: [[28, 97], [25, 76]]},
            {km: 117, bars: [[25, 74], [27, 90], [23, 58], [27, 87], [29, 100], [22, 54], [28, 91], [29, 98], [24, 67], [20, 40], [23, 62], [22, 56]]},
        ],
    },
    "2026-05-09-ocbc-cycle-singapore-virtual-ride": {
        kind: "speed", per_km: 10, average: "26.9", average_at: 74.3,
        parts: [
            {km: 130, bars: [[29, 85], [28, 82], [28, 80], [21, 37], [30, 93], [31, 100], [28, 82], [26, 70], [25, 60], [27, 77], [28, 83], [27, 77], [25, 63]]},
        ],
    },
    "2026-07-10-mbg-dcr-2026-phuket-to-krabi": {
        kind: "speed", per_km: 20, average: "26.6", average_at: 75.4,
        parts: [
            {km: 163, bars: [[21, 38], [27, 78], [27, 79], [31, 100], [29, 92], [27, 77], [27, 79], [27, 76], [26, 71]]},
            {km: 158, bars: [[27, 77], [27, 77], [27, 78], [28, 82], [25, 68], [26, 71], [28, 82], [26, 71]]},
        ],
    },
    "2026-07-29-garmin-run-virtual-challenge": {
        kind: "pace", average: "5:45", average_at: 44.4, halves: ["5:56", "5:35"],
        bars: [["5:51", 41], ["5:43", 46], ["5:55", 38], ["6:04", 33], ["6:08", 31], ["6:00", 35], ["5:47", 43], ["6:10", 30], ["5:24", 58], ["4:34", 100]],
    },
    "2026-08-02-pesta-sukan-round-island-bike-adventure": {
        kind: "speed", per_km: 10, average: "23.7", average_at: 69.3,
        parts: [
            {km: 160, bars: [[26, 89], [25, 77], [20, 43], [21, 51], [24, 68], [24, 74], [23, 67], [20, 42], [22, 60], [23, 64], [23, 62], [27, 91], [27, 92], [24, 69], [25, 81], [28, 100]]},
        ],
    },
    "2026-09-27-the-kiprun-singapore-2026": {
        kind: "pace", average: "5:28", average_at: 45.4, halves: ["5:35", "5:24"],
        bars: [["5:21", 50], ["5:37", 39], ["5:41", 36], ["5:43", 35], ["5:33", 41], ["5:41", 36], ["5:41", 36], ["5:35", 40], ["5:37", 39], ["4:27", 100]],
    },
    "2026-11-07-formosa-the-extended-cycling-de-taiwan": {
        kind: "speed", per_km: 80, average: "22.2", average_at: 68.9,
        parts: [
            {km: 99, bars: [[23, 78], [22, 67]]},
            {km: 119, bars: [[24, 80], [26, 96]]},
            {km: 148, bars: [[26, 100], [22, 65]]},
            {km: 129, bars: [[25, 91], [22, 65]]},
            {km: 96, bars: [[19, 44], [19, 41]]},
            {km: 116, bars: [[23, 72], [22, 69]]},
            {km: 61, bars: [[19, 48]]},
            {km: 94, bars: [[22, 70], [20, 49]]},
            {km: 69, bars: [[20, 52]]},
        ],
    },
    "2026-12-06-byd-singapore-international-marathon": {
        kind: "pace", average: "6:53", average_at: 65.8, halves: ["6:41", "7:04"],
        bars: [["6:40", 73], ["6:37", 74], ["6:39", 73], ["6:39", 73], ["6:37", 74], ["6:20", 84], ["6:17", 86], ["6:29", 79], ["6:46", 69], ["6:43", 71], ["6:22", 83], ["6:31", 78], ["6:36", 75], ["6:22", 83], ["5:56", 100], ["6:47", 69], ["6:39", 73], ["6:49", 68], ["8:45", 20], ["6:50", 67], ["6:55", 65], ["6:38", 74], ["6:46", 69], ["7:40", 44], ["6:44", 70], ["6:54", 65], ["6:56", 64], ["7:17", 54], ["7:03", 61], ["7:38", 45], ["7:26", 50], ["7:17", 54], ["6:47", 69], ["7:16", 54], ["6:34", 76], ["6:58", 63], ["7:16", 54], ["7:31", 48], ["7:06", 59], ["7:24", 51], ["7:05", 60], ["7:00", 62], ["6:01", 97]],
    },
}
