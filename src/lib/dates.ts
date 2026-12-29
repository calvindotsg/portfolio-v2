/** DAYS AS `YYYY-MM-DD`, UTC throughout, so no time zone can shift one. Every module counts and names days from here. */

export const MS_PER_DAY = 86_400_000

export const MONTHS_LONG = ["January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"] as const
/** "Jan". */
export const MONTHS: readonly string[] = MONTHS_LONG.map((m) => m.slice(0, 3))

/** The day `n` days after `day`, or before it. */
export const plusDays = (day: string, n: number): string =>
    new Date(Date.parse(`${day}T00:00:00Z`) + n * MS_PER_DAY).toISOString().slice(0, 10)
/** Whole days from one day to another. */
export const daysBetween = (from: string, to: string): number => Math.round((Date.parse(to) - Date.parse(from)) / MS_PER_DAY)
