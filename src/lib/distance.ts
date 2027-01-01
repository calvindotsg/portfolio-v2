/** A DISTANCE IN WORDS, one way for every page and markdown twin. Rounding is down, as `kmFromMetres` in `./race.ts` rounds. */
import {TRAINING} from "../content/training"

const places = (km: number, n: number): string => km.toLocaleString("en-US", {minimumFractionDigits: n, maximumFractionDigits: n})

/** A race's distance, "158.10 km". A whole one has no decimals, "1,022 km": a figure an organiser gave as 42 is not 42.00. */
export const kmText = (km: number): string => `${places(km, Number.isInteger(km) ? 0 : 2)} ${TRAINING.unit}`
/** Whole tenths of a kilometre, rounded down: a total is never shown longer than it was. */
export const tenthsOf = (km: number): number => Math.floor(km * 10 + 1e-9)
/** Those tenths as printed, "1,182.2". */
export const tenthsText = (tenths: number): string => places(tenths / 10, 1)
