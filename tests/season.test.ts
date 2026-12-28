import {describe, expect, it} from "vitest";

import {EVENTS} from "../src/data/races";
import {patchState} from "../src/lib/projection";
import {type RaceEvent} from "../src/lib/race";
import {eventSteps, recentWeeks, scrubWeeks} from "../src/lib/season";

/**
 * WHAT THIS SUITE IS FOR: the run of weeks behind the home page's 52-week chart. Its defects are
 * calendar ones, so none would show on the page: a week skipped or repeated where the year turns, or a
 * race put on a week it was not in. The page itself is `tests/year-scrub.test.ts`, and a whole calendar
 * year is `tests/training-page.test.ts`.
 */

const plus = (iso: string, days: number): string =>
    new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

describe("the last weeks up to a day", () => {
    it("draws twelve weeks back from the build, across a year boundary", () => {
        // 2027-W01 begins on Monday 4 January 2027, so eleven of its twelve weeks are in 2026
        const run = recentWeeks("running", 12, "2027-01-06", new Map());
        expect(run).toHaveLength(12);
        expect(run[11]).toMatchObject({key: "2027-W01", monday: "2027-01-04", current: true});
        expect(run.filter((w) => w.current)).toHaveLength(1);
        // a week that exists only because 2026 has 53 of them, which counting down a key misses
        expect(run[10].key).toBe("2026-W53");
        for (let i = 0; i < run.length; i++) {
            if (i > 0) expect(run[i].monday, `${run[i - 1].key} is not followed by ${run[i].key}`).toBe(plus(run[i - 1].monday, 7));
            expect(run[i].sunday).toBe(plus(run[i].monday, 6));
        }
    });

    it("puts each race on every week from its first day to its last, in the state its patch has", () => {
        const iso = "2026-12-27";
        const weeks = scrubWeeks(52, iso);
        const wanted = EVENTS.filter((e) => (e.end_date ?? e.date) >= weeks[0].monday && e.date <= weeks[51].sunday);
        expect(wanted.length, "no race in the run").toBeGreaterThan(3);
        for (const week of weeks) {
            const on = wanted.filter((e) => e.date <= week.sunday && (e.end_date ?? e.date) >= week.monday);
            expect(week.races.map((r) => r.event.name + r.event.date).sort(), week.key).toEqual(on.map((e) => e.name + e.date).sort());
            for (const {event, state} of week.races) expect(state).toBe(patchState(event, iso));
        }
    });

    it("names an event of two weeks in both, and a booked one claims no finish in either", () => {
        const long: RaceEvent = {date: "2026-11-07", end_date: "2026-11-15", name: "Long", advertised_km: 100, sport: "cycling", country: "Taiwan"};
        const named = scrubWeeks(4, "2026-11-10", [long], new Map()).map((w) => [w.key, w.races.map((r) => r.state).join()]);
        expect(named).toEqual([["2026-W43", ""], ["2026-W44", ""], ["2026-W45", "booked"], ["2026-W46", "booked"]]);
    });

    it("steps from event to event, so a second week of the same one is no new stop", () => {
        const run = (date: string, name: string, end_date?: string): RaceEvent =>
            ({date, end_date, name, advertised_km: 10, sport: "running", country: "Singapore"});
        const weeks = scrubWeeks(5, "2026-11-29", [run("2026-10-31", "Before"), run("2026-11-07", "Long", "2026-11-15"), run("2026-11-22", "After")], new Map());
        // the weeks, oldest first: Before, Long, Long, After, nothing
        expect(eventSteps(weeks)).toEqual([
            {earlier: undefined, later: 1}, {earlier: 0, later: 3}, {earlier: 0, later: 3},
            {earlier: 1, later: undefined}, {earlier: 3, later: undefined},
        ]);
    });
});
