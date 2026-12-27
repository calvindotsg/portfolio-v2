import {describe, expect, it} from "vitest";

import {GOAL_YEAR} from "../src/data/goals";
import {GOALS, type Sport} from "../src/lib/goal";
import {EVENTS} from "../src/data/races";
import {raceKm, type RaceEvent} from "../src/lib/race";
import {
    bookedAhead, formatPatchDate, nextRace, patchDateSegments, patchesEarned, patchState, patchWall, UPDATED_AT,
} from "../src/lib/projection";

/**
 * WHAT STATE A RACE IS IN, WHAT ORDER RACES COME IN, AND HOW A DATE IS PRINTED. Every page that shows a
 * race asks `src/lib/projection.ts` these three questions, so they are held here against made-up races
 * and every day of the year, without a page. What the pages draw is held in `training-page.test.ts`.
 */

const ev = (over: Partial<RaceEvent> = {}): RaceEvent =>
    ({date: "2026-06-01", name: "Fixture", advertised_km: 10, sport: "cycling", country: "Nowhere", ...over}) as RaceEvent;


describe("a bib's state is derived from the calendar, never stored", () => {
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
     * A recorded race is not "still to ride", so the projection must stop counting it the
     * moment the wall starts calling it earned. This is the same invariant the year-long
     * sweep below enforces across the calendar; pinned here too because the sweep would
     * still pass if BOTH sides forgot, and this one names which side did.
     */
    it("stops booking a recorded race's kilometres, on the day it is run", () => {
        const run = ev({date: "2026-06-10", sport: "running", elapsed_time: "0:58:26",
            recordings: [{id: "1", metres: 10000, elapsed_time: "0:58:26"}]});
        expect(bookedAhead("running", "2026-06-01", [run]), "still ahead by the calendar").toBe(0);
        expect(bookedAhead("running", "2026-06-10", [run]), "the day of the race").toBe(0);
        // The comparison: the same race unrecorded carries the ADVERTISED distance — the only
        // one it can have — and is booked exactly as before. It is built rather than stripped
        // from `run`: a recorded race has no `km` to keep, which is the shape change.
        const plain = ev({date: "2026-06-10", advertised_km: 10, sport: "running"});
        expect(bookedAhead("running", "2026-06-01", [plain]), "no recording, so the clock still books it").toBe(10);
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

    /**
     * A RACE THE ORGANISER CANCELLED, the second told state, and the clock is the risk from
     * BOTH sides: it would call the race `booked` until its day, counting kilometres that are
     * not coming, and `finished` from the day after, handing out a patch nobody rode for.
     */
    it("calls a cancelled race cancelled on every day, and books none of its distance", () => {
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
        expect(bookedAhead("cycling", "2026-10-01", [cancelled]), "a cancelled race promises nothing").toBe(0);
        expect(bookedAhead("cycling", "2026-10-01", [plain]), "the same race, not cancelled").toBe(42);
        expect(patchesEarned("cycling", "2026-12-31", [cancelled]), "a cancelled race earns no patch").toBe(0);
        expect(nextRace("cycling", "2026-10-01", [cancelled]), "nor is it the next race").toBeNull();
    });

    it("calls an unparseable date booked, never finished", () => {
        // The two failures are not symmetric: a race rendered as still-to-come is
        // wrong, and a race rendered as run is a claim about a result.
        expect(patchState(ev({date: "not-a-date"}), "2026-06-10")).toBe("booked");
        expect(patchState(ev({date: "2026-02-30"}), "2026-06-10")).toBe("booked");
        expect(patchState(ev({date: "2026-01-01"}), "garbage")).toBe("booked");
    });

    /**
     * THE CROSS-CONSUMER INVARIANT, and the reason `patchState` reuses
     * `bookedAhead`'s comparison rather than inventing its own.
     *
     * Both answer "has this race happened yet", for the wall and for the goal cards.
     * A wall calling the Formosa tour finished while the cycling card is still counting
     * its 1,022 km as booked is the site contradicting itself, and neither figure is
     * obviously the wrong one to a reader.
     *
     * THEY NO LONGER READ ONE CLOCK, and this comment used to say they did ("rendered on
     * two pages a click apart, from one stamp"). Since the clock split, the wall takes
     * `BUILD_DATE` and the goal card's `bookedAhead` takes `UPDATED_AT`. So what this
     * sweep pins is that the two COMPARISONS agree GIVEN THE SAME DAY — it hands both the
     * same `iso` on purpose. The page's own build/stamp gap is a separate, deliberate
     * disagreement, and the reasoning for leaving it alone is above `patchState` in
     * projection.ts. Do not extend this sweep to build/stamp PAIRS expecting agreement.
     *
     * Swept across the whole year rather than at one day: today's date
     * exercises one point on a curve, and the disagreement these two could develop
     * lives at the boundaries — the start day, the days inside a span, the end day.
     *
     * THE SCOPE SPLIT DOES NOT WEAKEN THIS, and the reason is the explicit `[event]`
     * below. A goal card now reads only this year's races (see the scope block in
     * projection.test.ts), so `bookedAhead()` AT ITS DEFAULT would rightly ignore a race
     * from another year while the wall still draws it — an intended difference, not a
     * contradiction, and asserting it away here would forbid the calendar this repo just
     * gained. Handing the function one event at a time asks the question this test is
     * actually about: given a race the card IS counting, do the two agree about whether it
     * has happened? That comparison is the shared one and stays exactly as strong.
     */
    it("agrees with the projection about which races are still ahead, on every day of the year", () => {
        // DERIVED FROM GOAL_YEAR, not hard-coded. With 2026 baked in, the sweep goes
        // vacuous the moment EVENTS moves to next year's races: every day of 2026 is
        // after every 2027 race, so both sides agree trivially and the test stops
        // testing. (The literal was also 366 for a 365-day year, so the last iteration
        // was silently 1 January of the following year.)
        const days: string[] = [];
        for (let d = new Date(Date.UTC(GOAL_YEAR, 0, 1)); d.getUTCFullYear() === GOAL_YEAR;
             d = new Date(d.getTime() + 86_400_000)) {
            days.push(d.toISOString().slice(0, 10));
        }
        expect(days.length, "the sweep must cover a whole year").toBeGreaterThanOrEqual(365);

        const disagreements: string[] = [];
        for (const event of EVENTS) {
            for (const iso of days) {
                const contributes = bookedAhead(event.sport, iso, [event]) > 0;
                // `!== "booked"` RATHER THAN `=== "finished"`, because the question this
                // sweep asks is "has this race happened yet" and there is now more than one
                // way to have happened. A DNF has been ridden — `bookedAhead` skips it on
                // its recording — so spelling this as `=== "finished"` made the invariant
                // claim the projection should still be booking a race from 2023.
                const happened = patchState(event, iso) !== "booked";
                if (happened === contributes) {
                    disagreements.push(
                        `${iso}: the wall calls "${event.name}" ${patchState(event, iso)} `
                        + `while the projection books ${bookedAhead(event.sport, iso, [event]).toFixed(2)} km of it`,
                    );
                }
            }
        }
        expect(disagreements.slice(0, 5), "the wall and the goal cards must agree about the same day").toEqual([]);
    });
});

describe("the wall's order", () => {
    /**
     * The wall is sorted NEXT RACE FIRST, so its order is a function of the day as
     * well as of the fixture. Every assertion in this block therefore passes its own
     * `iso` and its own events: an expected order taken from today's calendar at the
     * default build day would be a hand-counted property of the date, and that day moves
     * every night.
     *
     * `SPREAD` straddles a pinned midpoint — three races behind it, three ahead, in
     * shuffled fixture order so nothing here can pass on fixture position.
     */
    const MID = "2026-06-15";
    const SPREAD: readonly RaceEvent[] = [
        ev({name: "ahead-far", date: "2026-09-01"}),
        ev({name: "done-old", date: "2026-01-05"}),
        ev({name: "ahead-next", date: "2026-06-20"}),
        ev({name: "done-recent", date: "2026-06-14"}),
        ev({name: "ahead-mid", date: "2026-07-04"}),
        ev({name: "done-mid", date: "2026-03-10"}),
    ];

    it("opens with the next race and closes with the oldest finish", () => {
        expect(patchWall(undefined, MID, SPREAD).map((p) => p.event.name)).toEqual([
            "ahead-next", "ahead-mid", "ahead-far",
            "done-recent", "done-mid", "done-old",
        ]);
    });

    /**
     * THE COMPARATOR'S FIRST LINE, WHICH NO TYPE CAN CHECK AND NO LIVE-DATA SWEEP CAN REACH.
     *
     * `STATE_RANK` is a `Record<PatchState, number>`, so a third state fails `pnpm check`
     * until it is ranked — and ranking `dnf` WITH `finished`, which is what a chronological
     * history wants, is exactly what breaks the sort if the comparator still opens with
     * `a.state !== b.state`. That returns `RANK[a] - RANK[b]`, which for a finished/dnf pair
     * is `0`: an "equal" verdict that never reaches the date comparison, so the two fall
     * back to the order `EVENTS` happens to be typed in. Types green, suite green, and the
     * wall quietly stops sorting.
     *
     * FIXTURE ORDER IS SHUFFLED AND INTERLEAVED ON PURPOSE. Two DNFs on either side of two
     * finishes is the smallest arrangement that a stable sort cannot rescue: with the broken
     * comparator every cross-state pair compares equal and the input order survives.
     */
    it("sorts a dnf into the history run by date, not into a group of its own", () => {
        const mixed: readonly RaceEvent[] = [
            ev({name: "dnf-oldest", date: "2026-01-05", outcome: "dnf"}),
            ev({name: "done-newest", date: "2026-06-14"}),
            ev({name: "dnf-newest", date: "2026-06-01", outcome: "dnf"}),
            ev({name: "done-oldest", date: "2026-02-01"}),
            ev({name: "ahead", date: "2026-09-01"}),
        ];
        expect(patchWall(undefined, MID, mixed).map((p) => p.event.name)).toEqual([
            "ahead", "done-newest", "dnf-newest", "done-oldest", "dnf-oldest",
        ]);
        // The states really are mixed — otherwise the order above would prove nothing about
        // where a DNF sorts, only that dates sort.
        expect(new Set(patchWall(undefined, MID, mixed).map((p) => p.state)))
            .toEqual(new Set(["booked", "finished", "dnf"]));
    });

    it("puts a race still running today at the very front, not among the finishes", () => {
        // A tour is booked for every day it runs, so mid-event it is the next race.
        const tour = ev({name: "tour", date: "2026-06-10", end_date: "2026-06-20"});
        expect(patchWall(undefined, MID, [...SPREAD, tour]).map((p) => p.event.name)[0]).toBe("tour");
    });

    /**
     * The invariant the page actually relies on, asserted across a whole year so it
     * cannot depend on which side of today the fixture happens to sit. This is the
     * one assertion here that runs against live {@link EVENTS} — the fixture is
     * human-edited, and the shape below stays true however the calendar moves,
     * including on the day the booked run empties.
     */
    it("keeps both runs pointing away from today, on every day of the year", () => {
        const wrong: string[] = [];
        for (let day = 0; day < 366; day++) {
            const iso = new Date(Date.UTC(GOAL_YEAR, 0, 1 + day)).toISOString().slice(0, 10);
            const wall = patchWall(undefined, iso);
            // TWO RUNS, THREE STATES — so the split is booked against EVERYTHING ELSE, and
            // that is the assertion rather than a convenience. A DNF is history: it sorts by
            // date among the finished bibs, because the run is a chronology and not a
            // ranking of how each race went. Written as `finished` alone, both checks below
            // stay green with every DNF swept to the foot of the page, which is precisely
            // the arrangement this pins against.
            const states = wall.map((p) => p.state);
            const firstHistory = states.findIndex((s) => s !== "booked");
            if (firstHistory !== -1 && states.lastIndexOf("booked") > firstHistory) {
                wrong.push(`${iso}: a booked bib is printed after a race that has already happened`);
            }
            const booked = wall.filter((p) => p.state === "booked").map((p) => p.event.date);
            const history = wall.filter((p) => p.state !== "booked").map((p) => p.event.date);
            if (booked.join() !== [...booked].sort().join()) wrong.push(`${iso}: booked run is not ascending`);
            if (history.join() !== [...history].sort().reverse().join()) {
                wrong.push(`${iso}: history run is not descending`);
            }
        }
        expect(wrong.slice(0, 5)).toEqual([]);
    });

    /**
     * Total, so the order cannot depend on how EVENTS happens to be typed. Sorting in
     * the fixture is the defect this replaced — the design previews for this feature
     * captioned themselves in an order the array happened to supply — and a tie left
     * to sort stability is the same defect, narrower.
     *
     * Asserted in BOTH groups and in both fixture orders, because the dates run in
     * opposite directions there while this tiebreak deliberately does not.
     */
    it("breaks a same-day tie by name, ascending in both groups", () => {
        const sameDay = [
            ev({name: "Zulu ahead", date: "2026-08-08"}), ev({name: "Alpha ahead", date: "2026-08-08"}),
            ev({name: "Zulu done", date: "2026-05-05"}), ev({name: "Alpha done", date: "2026-05-05"}),
        ];
        const expected = ["Alpha ahead", "Zulu ahead", "Alpha done", "Zulu done"];
        expect(patchWall(undefined, MID, sameDay).map((p) => p.event.name)).toEqual(expected);
        expect(patchWall(undefined, MID, [...sameDay].reverse()).map((p) => p.event.name)).toEqual(expected);
    });

    it("partitions the whole wall between the sports, losing and duplicating nothing", () => {
        const all = patchWall().map((p) => p.event.name).sort();
        const split = GOALS.flatMap((g) => patchWall(g.sport)).map((p) => p.event.name).sort();
        expect(split).toEqual(all);
        expect(all.length).toBe(EVENTS.length);
    });

    it("leaves EVENTS untouched, since it is a shared readonly fixture", () => {
        const before = EVENTS.map((e) => e.date).join();
        patchWall();
        patchWall("cycling");
        expect(EVENTS.map((e) => e.date).join()).toBe(before);
    });
});

describe("a bib's date line", () => {
    it("prints a single day, and collapses a span to what differs", () => {
        expect(formatPatchDate(ev({date: "2026-07-12"}))).toBe("12 JUL 2026");
        expect(formatPatchDate(ev({date: "2026-11-07", end_date: "2026-11-15"}))).toBe("7–15 NOV 2026");
        expect(formatPatchDate(ev({date: "2026-11-30", end_date: "2026-12-02"}))).toBe("30 NOV – 2 DEC 2026");
        expect(formatPatchDate(ev({date: "2026-12-30", end_date: "2027-01-02"}))).toBe("30 DEC 2026 – 2 JAN 2027");
    });

    it("collapses a span whose end equals its start, so end_date cannot print a fake range", () => {
        expect(formatPatchDate(ev({date: "2026-07-12", end_date: "2026-07-12"}))).toBe("12 JUL 2026");
    });

    it("renders nothing rather than a guess when a date does not parse", () => {
        expect(formatPatchDate(ev({date: "2026-13-01"}))).toBeNull();
        expect(formatPatchDate(ev({date: "2026-07-12", end_date: "2026-07-01"})), "end before start").toBeNull();
    });

    it("formats every configured race, so no bib ships a blank date", () => {
        for (const event of EVENTS) {
            expect(formatPatchDate(event), `${event.name} has no printable date`).toBeTruthy();
        }
    });

    /**
     * `<time datetime>` names ONE instant and HTML has no interval form, so a tour
     * wrapped in a single `<time>` would tell a machine that nine days of riding
     * happened on the start date. The segments are how each endpoint gets to claim
     * only itself; the dash claims nothing.
     */
    it("gives each endpoint of a span its own date, and the dash none", () => {
        expect(patchDateSegments(ev({date: "2026-07-12"})))
            .toEqual([{text: "12 JUL 2026", iso: "2026-07-12"}]);
        expect(patchDateSegments(ev({date: "2026-11-07", end_date: "2026-11-15"})))
            .toEqual([{text: "7", iso: "2026-11-07"}, {text: "–"}, {text: "15 NOV 2026", iso: "2026-11-15"}]);
        expect(patchDateSegments(ev({date: "2026-11-30", end_date: "2026-12-02"})))
            .toEqual([{text: "30 NOV", iso: "2026-11-30"}, {text: " – "}, {text: "2 DEC 2026", iso: "2026-12-02"}]);
        expect(patchDateSegments(ev({date: "2026-12-30", end_date: "2027-01-02"})))
            .toEqual([{text: "30 DEC 2026", iso: "2026-12-30"}, {text: " – "}, {text: "2 JAN 2027", iso: "2027-01-02"}]);
        expect(patchDateSegments(ev({date: "2026-13-01"}))).toBeNull();
    });

    /**
     * The drift this pair of representations invites, closed structurally: whatever a
     * reader sees is the segments joined, so the range on screen cannot come to
     * disagree with the dates a machine reads. Checked over every shape the calendar
     * offers AND over the live fixture, since a new event could introduce a fourth.
     */
    it("keeps the printed line and the segments the same string, in every shape", () => {
        const shapes = [
            ev({date: "2026-07-12"}),
            ev({date: "2026-07-12", end_date: "2026-07-12"}),
            ev({date: "2026-11-07", end_date: "2026-11-15"}),
            ev({date: "2026-11-30", end_date: "2026-12-02"}),
            ev({date: "2026-12-30", end_date: "2027-01-02"}),
            ev({date: "not-a-date"}),
            ...EVENTS,
        ];
        for (const event of shapes) {
            const joined = patchDateSegments(event)?.map((s) => s.text).join("") ?? null;
            expect(joined, `${event.date}..${event.end_date ?? event.date}`).toBe(formatPatchDate(event));
        }
    });
});
