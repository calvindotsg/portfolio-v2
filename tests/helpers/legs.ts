import {entriesOf, type RaceEvent} from "../../src/lib/race";

/**
 * EVERY LEG, AND THE YEAR WHOSE PAGE HAS IT. A tour is one box, on the page of its first leg's year, so a leg
 * ridden after New Year stands on the year before. No link is published to such a leg on its own year's page:
 * a card opens a tour at its first leg.
 */
export const legPages = (events: readonly RaceEvent[]): [RaceEvent, string][] =>
    entriesOf(events).flatMap(({legs}) => legs.map((leg): [RaceEvent, string] => [leg, legs[0].date.slice(0, 4)]));
