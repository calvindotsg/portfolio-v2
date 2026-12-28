import {experimental_AstroContainer as AstroContainer} from "astro/container";
import {afterEach, describe, expect, it, vi} from "vitest";

import GoalBar from "../src/components/GoalBar.astro";
import {goalYearOn, progressOf, YEAR_GOALS} from "../src/data/goals";
import {swumKm, yearRows} from "../src/lib/year-so-far";
import type {TrainingWeek} from "../src/lib/training";
import {trainingYear} from "../src/lib/training-year";

/**
 * WHAT THIS SUITE IS FOR: the home page changes year with the calendar in Singapore, not with the bot.
 *
 * On 1 January the page must show the new year at nothing against the new goals, as its signed
 * drawing does, on a build made before the bot has run. So both sides of that midnight are asked
 * here with the bot's stamp still in December, and last year's kilometres must reach neither a new
 * bar nor the brand mark.
 */

const load = async (now: string) => {
    vi.resetModules();
    vi.useFakeTimers({toFake: ["Date"]});
    vi.setSystemTime(new Date(now));
    vi.doMock("../src/data/strava-progress.json", () => ({
        default: {running_km: 699.9, cycling_km: 3817.8, updated_at: "2026-12-31"},
    }));
    const goals = await import("../src/data/goals");
    const {GOALS} = await import("../src/lib/goal");
    const {yearRows: rows} = await import("../src/lib/year-so-far");
    return {year: goals.GOAL_YEAR, done: GOALS.map((g) => g.raw_progress), rows: rows()};
};

afterEach(() => {
    vi.useRealTimers();
    vi.doUnmock("../src/data/strava-progress.json");
    vi.resetModules();
});

describe("midnight on 1 January, in Singapore", () => {
    it("is still 2026 one second before", async () => {
        const page = await load("2026-12-31T15:59:59Z");
        expect(page.year).toBe(2026);
        expect(page.done.every((km) => km > 0)).toBe(true);
        expect(page.rows[2].goal, "2026 has no swim goal").toBeUndefined();
    });

    it("is 2027 at nothing from the first second, against the signed goals", async () => {
        const page = await load("2026-12-31T16:00:00Z");
        expect(page.year).toBe(2027);
        expect(page.done).toEqual([0, 0]);
        expect(page.rows.map((r) => [r.sport, r.goal!.done, r.goal!.target, r.goal!.fill, r.goal!.at, r.goal!.line])).toEqual([
            ["cycling", "0.0", "2,500", "0.0", "100.0", "2,500 km to go"],
            ["running", "0.0", "1,500", "0.0", "100.0", "1,500 km to go"],
            ["swimming", "0.0", "30", "0.0", "100.0", "30 km to go"],
        ]);
    });
});

describe("the year the goals are for", () => {
    it("moves with the date, and never to a year with no goals", () => {
        expect(goalYearOn("2027-01-01", "2026-12-31")).toBe(2027);
        expect(goalYearOn("2027-06-01", "2027-05-31")).toBe(2027);
        const last = Math.max(...Object.keys(YEAR_GOALS).map(Number));
        expect(goalYearOn(`${last + 1}-01-01`, `${last}-12-31`), "a build with no goals for the new year keeps the old one").toBe(last);
        expect(goalYearOn("2026-12-31", "2027-01-01"), "a page never goes back behind the bot's own year").toBe(2027);
    });

    it("counts kilometres only in the year they were ridden", () => {
        expect(progressOf(3817.8, 2026, "2026-12-31")).toBe(3817.8);
        expect(progressOf(3817.8, 2027, "2026-12-31")).toBe(0);
    });
});

describe("the bars' one scale", () => {
    const rows = (cycling: number, running: number) => yearRows({
        year: 2026, goals: {cycling: 5000, running: 600}, km: {cycling, running, swimming: 0},
    });

    it("stretches only past a goal, and then every goal's tick stands at the same place", () => {
        const [ride, run] = rows(2500, 1200);
        expect([ride.goal!.fill, ride.goal!.at]).toEqual(["25.0", "50.0"]);
        expect([run.goal!.fill, run.goal!.at, run.goal!.line]).toEqual(["100.0", "50.0", "600 km past the goal"]);
        expect(rows(2500, 600)[1].goal!.at, "a goal just met needs no room past it").toBe("100.0");
    });

    /** The browser check found it: "1.0 km" stood over a channel with no bar, because 1 km of 5,000 rounds to 0.0 percent. */
    it("draws a bar for any total over nothing, on the home page and the year's own page", async () => {
        const drawn = async (fill: string, at: string) => {
            const html = await (await AstroContainer.create()).renderToString(GoalBar, {props: {sport: "ride", fill, at}});
            return /class="done"[^>]*style="width:max\(2px,/.test(html);
        };
        for (const [km, bar] of [[0, false], [0.04, true], [1, true], [2500, true]] as const) {
            const home = rows(km, 0)[0].goal!;
            expect(await drawn(home.fill, home.at), `home, ${km} km`).toBe(bar);
            const weeks = new Map([["2026-W10", {sessions: [{id: "1", sport_type: "Ride", start_local: "2026-03-03", metres: km * 1000}]} as unknown as TrainingWeek]]);
            const own = trainingYear(2026, {current: 2026, iso: "2026-04-01", years: [2026], weeks, events: []}).totals[0].bar!;
            expect(await drawn(own.fill, own.at), `training, ${km} km`).toBe(bar);
        }
    });

    it("says a goal is met at the goal, not that nothing is left to it", () => {
        expect(rows(5000.04, 600).slice(0, 2).map((r) => r.goal!.line)).toEqual(["goal met", "goal met"]);
    });

    it("says what is left from the figure it prints", () => {
        expect(rows(3817.87, 0)[0].goal).toMatchObject({done: "3,817.8", line: "1,182.2 km to go"});
    });

    it("counts a year's swims by their own day", () => {
        const weeks = new Map([["2026-W53", {week: "2026-W53", sessions: [
            {sport_type: "Swim", start_local: "2026-12-31T08:00:00", metres: 1000},
            {sport_type: "Swim", start_local: "2027-01-01T08:00:00", metres: 1500},
            {sport_type: "Run", start_local: "2027-01-01T09:00:00", metres: 5000},
        ]} as unknown as TrainingWeek]]);
        expect([swumKm(2026, weeks), swumKm(2027, weeks)]).toEqual([1, 1.5]);
    });
});
