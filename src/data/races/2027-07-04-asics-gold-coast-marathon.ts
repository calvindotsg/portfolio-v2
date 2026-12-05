import type {RaceEvent} from "../../lib/race"

/**
 * ENTERED ON 5 DEC 2026, FOR NEXT YEAR, so it is a bib on the wall and nothing on a goal card.
 * `eventsInYear` hands the cards only `GOAL_YEAR`'s races, and this one starts in 2027: it
 * moves no 2026 required rate and is not the 2026 running card's next race. It joins the
 * cards at the year rollover, not before.
 *
 * 42.20 IS THE MARATHON ENTERED, written the way the Singapore marathon's bib writes it, and
 * the date and name are the organiser's from his entry certificate. The registration's own
 * details stay out.
 */
export default {date: "2027-07-04", name: "ASICS Gold Coast Marathon", advertised_km: 42.20, sport: "running", country: "Australia"} satisfies RaceEvent
