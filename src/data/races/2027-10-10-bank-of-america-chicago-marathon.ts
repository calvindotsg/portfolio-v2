import type {RaceEvent} from "../../lib/race"

/**
 * ENTERED ON 15 DEC 2026, FOR NEXT YEAR, so it is a bib on the wall and nothing on a goal card.
 * `eventsInYear` hands the cards only `GOAL_YEAR`'s races, and this one starts in 2027: it
 * moves no 2026 required rate and is not the 2026 running card's next race. It joins the
 * cards at the year rollover. The home page shows it now, in the Next event deck.
 *
 * 42.20 IS THE MARATHON ENTERED, written the way the Singapore marathon's bib writes it, and
 * the date and name are the organiser's from his entry confirmation. The registration's own
 * details stay out.
 */
export default {date: "2027-10-10", name: "Bank of America Chicago Marathon", advertised_km: 42.20, sport: "running", country: "United States"} satisfies RaceEvent
