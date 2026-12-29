import {describe, expect, it} from "vitest";

import {entriesOf, type RaceEvent} from "../src/lib/race";
import {patchState} from "../src/lib/projection";
import {eventDates} from "../src/lib/training-year";

/**
 * WHAT STATE A RACE IS IN, WHAT ORDER RACES COME IN, AND HOW A DATE IS PRINTED. Every page that shows a
 * race asks `src/lib/projection.ts` these three questions, so they are held here against made-up races
 * and every day of the year, without a page. What the pages draw is held in `training-page.test.ts`.
 */

const ev = (over: Partial<RaceEvent> = {}): RaceEvent =>
    ({date: "2026-06-01", name: "Fixture", advertised_km: 10, sport: "cycling", country: "Nowhere", ...over}) as RaceEvent;


describe("a bib's state is derived from the calendar, never stored", () => {
    it("calls a cancelled race cancelled on every day, never finished", () => {
        const cancelled = ev({date: "2026-10-11", advertised_km: 42, sport: "cycling", outcome: "cancelled"});
        for (const iso of ["1970-01-01", "2026-10-10", "2026-10-11", "2026-10-12", "2030-01-01"]) {
            expect(patchState(cancelled, iso), `${iso}: a cancelled race is neither to come nor finished`)
                .toBe("cancelled");
        }
        // THE DISCRIMINATOR, as for the DNF: the same row without its outcome is booked before
        // its day and finished after it, so this fails the moment `outcome` stops being asked.
        const {outcome: _o, ...plain} = cancelled;
        expect(patchState(plain, "2026-10-10")).toBe("booked");
        expect(patchState(plain, "2026-10-12")).toBe("finished");
    });

    it("is finished only once the whole event is behind the build day", () => {
        const race = ev({date: "2026-06-10"});
        expect(patchState(race, "2026-06-09"), "the day before").toBe("booked");
        expect(patchState(race, "2026-06-10"), "the day itself — you have not finished it at 05:13").toBe("booked");
        expect(patchState(race, "2026-06-11"), "the day after").toBe("finished");
    });

    /**
     * The choice, not a fallout: you earn a bib at the finish line. A tour whose
     * kilometres are half-ridden is still a tour you have not completed, and the
     * outline treatment says exactly that.
     */
    it("keeps a multi-day event booked for every day it is still running", () => {
        const tour = ev({date: "2026-11-07", end_date: "2026-11-15"});
        for (const iso of ["2026-11-06", "2026-11-07", "2026-11-11", "2026-11-15"]) {
            expect(patchState(tour, iso), `${iso} is inside or before the tour`).toBe("booked");
        }
        expect(patchState(tour, "2026-11-16")).toBe("finished");
    });

    /**
     * THE CASE THE CLOCK COULD NOT EXPRESS, and the reason a recording outranks it.
     *
     * A race run this morning is run. Under `stamp > end` it could not be entered as run
     * until the bot pushed the NEXT day — and if no ride followed, the stamp froze and it
     * stayed an outline indefinitely. Both halves are exercised here: the same-day case,
     * and a clock left two weeks stale.
     */
    it("earns a bib from the recording, on the day of the race and against a frozen clock", () => {
        const run = ev({date: "2026-06-10", elapsed_time: "0:58:26",
            recordings: [{id: "19513789157", metres: 10000, elapsed_time: "0:58:26"}]});
        expect(patchState(run, "2026-06-10"), "the day itself, hours after finishing").toBe("finished");
        expect(patchState(run, "2026-05-27"), "a clock that stopped a fortnight ago").toBe("finished");
    });

    /**
     * BOTH FIELDS, OR THE CLOCK RULES. Each half alone is a thing that can exist before
     * the race does — a time can be typed, and an id can be pasted from a mapping made in
     * advance — so neither alone may draw a solid bib.
     */
    it("takes a half-recording as no recording, leaving the day to decide", () => {
        const timed = ev({date: "2026-06-10", elapsed_time: "0:58:26"});
        const linked = ev({date: "2026-06-10",
            recordings: [{id: "19513789157", metres: 10000, elapsed_time: "0:58:26"}]});
        for (const half of [timed, linked]) {
            expect(patchState(half, "2026-06-10"), `${JSON.stringify(half)} on the day`).toBe("booked");
            expect(patchState(half, "2026-06-11"), "the day after, by the clock as before").toBe("finished");
        }
    });

    /**
     * THE ONE STATE THE DATA CANNOT PRODUCE, so it is the one that has to be told — and the
     * ORDER it is asked in is the whole of the risk, not the answer.
     *
     * A DNF looks to every other question on this function exactly like a finished race: it
     * has an elapsed time, it has recordings, and its date is behind the build day. No
     * device models an abandonment — Strava stores the ride it produced like any other — so
     * each branch below `outcome` would resolve one to `finished`, and the bib would print
     * a result the rider did not get. That failure is silent: types check, wall renders,
     * nothing counts wrong. Only this pins it.
     */
    it("calls an abandoned race a dnf, before it asks the recording or the clock", () => {
        const abandoned = ev({
            date: "2026-06-10", outcome: "dnf", elapsed_time: "5:00:00",
            recordings: [{id: "1", metres: 10000, elapsed_time: "5:00:00"}],
        });
        for (const iso of ["1970-01-01", "2026-06-09", "2026-06-10", "2026-06-11", "2030-01-01"]) {
            expect(patchState(abandoned, iso), `${iso}: an abandonment does not become a finish`).toBe("dnf");
        }
        // THE DISCRIMINATOR. Strip the outcome and leave everything else — the same row is
        // `finished` on its recording alone, on the same day. So this pair fails the moment
        // `outcome` stops being asked FIRST, which no assertion about the answer alone can
        // see. A race is not made a DNF by anything it recorded.
        const {outcome: _o, ...recorded} = abandoned;
        expect(patchState(recorded, "1970-01-01"), "the same race without its outcome").toBe("finished");
        // And an abandonment on a race that has not happened is still not a finish — the
        // clock cannot promote it either.
        expect(patchState(ev({date: "2030-01-01", outcome: "dnf"}), "2026-06-10")).toBe("dnf");
    });

    it("calls an unparseable date booked, never finished", () => {
        // The two failures are not symmetric: a race rendered as still-to-come is
        // wrong, and a race rendered as run is a claim about a result.
        expect(patchState(ev({date: "not-a-date"}), "2026-06-10")).toBe("booked");
        expect(patchState(ev({date: "2026-02-30"}), "2026-06-10")).toBe("booked");
        expect(patchState(ev({date: "2026-01-01"}), "garbage")).toBe("booked");
    });
});

describe("an event's dates in one line", () => {
    it("prints a single day, and collapses a span to what differs", () => {
        const line = (over: Partial<RaceEvent>) => eventDates(entriesOf([ev(over)])[0]);
        expect(line({date: "2026-07-12"})).toBe("12 Jul 2026");
        expect(line({date: "2026-07-12", end_date: "2026-07-12"}), "a one-day span is a day").toBe("12 Jul 2026");
        expect(line({date: "2026-11-07", end_date: "2026-11-15"})).toBe("7 to 15 Nov 2026");
        expect(line({date: "2026-11-30", end_date: "2026-12-02"})).toBe("30 Nov to 2 Dec 2026");
        expect(line({date: "2026-12-30", end_date: "2027-01-02"})).toBe("30 Dec 2026 to 2 Jan 2027");
    });
});
