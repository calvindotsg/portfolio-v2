import type {RaceEvent} from "../../lib/race"

/**
 * THE `official` TIMES ARE THE ORGANISER'S PROVISIONAL RESULT, read on 6 and 7 December 2026.
 * The owner ruled on 8 December that they stand as official until the official result is out
 * and confirmed. Replace them then and rewrite this note.
 *
 * No `url`: no public results page is on record for this result.
 */
export default {date: "2026-12-06", name: "BYD Singapore International Marathon", sport: "running", country: "Singapore", elapsed_time: "4:55:03",
                advertised_km: 42.20,
                official: {net_time: "4:54:52", gun_time: "5:10:02"},
                recordings: [{id: "21244512081", metres: 42890, elapsed_time: "4:55:03"}]} satisfies RaceEvent
