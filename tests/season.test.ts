import {describe, expect, it} from "vitest";

import {EVENTS} from "../src/data/races";
import {patchState} from "../src/lib/projection";
import {recentWeeks, scrubWeeks} from "../src/lib/season";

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

    it("puts each race on the week its first day falls in, once, in the state its patch has", () => {
        const iso = "2026-12-27";
        const weeks = scrubWeeks(52, iso);
        const drawn = weeks.flatMap((w) => w.races.map((r) => ({...r, week: w})));
        const wanted = EVENTS.filter((e) => e.date >= weeks[0].monday && e.date <= weeks[51].sunday);
        expect(drawn.map((r) => r.event.name + r.event.date).sort()).toEqual(wanted.map((e) => e.name + e.date).sort());
        expect(wanted.length, "no race in the run").toBeGreaterThan(3);
        for (const {event, state, week} of drawn) {
            expect(event.date >= week.monday && event.date <= week.sunday, `${event.name} on ${week.key}`).toBe(true);
            expect(state).toBe(patchState(event, iso));
        }
    });
});
