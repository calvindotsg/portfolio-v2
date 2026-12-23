import type {RaceEvent} from "../../lib/race"

/**
 * ENTERED ON 15 DEC 2026, FOR NEXT YEAR, so it is a bib on the wall and nothing on a goal card.
 * `eventsInYear` hands the cards only `GOAL_YEAR`'s races, and this one starts in 2027: it
 * moves no 2026 required rate and is not the 2026 running card's next race. It joins the
 * cards at the year rollover. The home page shows it now, in the Next event deck.
 *
 * 21.00 IS THE CATEGORY ENTERED, the organiser's 21 km (three loops of 7 km), not a half
 * marathon's 21.10. The date and name are the organiser's (kingtrailevents.online). The
 * registration's own details stay out.
 */
export default {date: "2027-04-25", name: "Forest Run @ Sentosa", advertised_km: 21.00, sport: "running", country: "Singapore"} satisfies RaceEvent
