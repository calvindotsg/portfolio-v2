import {afterEach, describe, expect, it, vi} from "vitest";

import {goalYearOn, progressOf, YEAR_GOALS} from "../src/data/goals";
import {swumKm, yearRows} from "../src/lib/year-so-far";
import type {TrainingWeek} from "../src/lib/training";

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
    const {METADATA} = await import("../src/content/site");
    const {yearRows: rows} = await import("../src/lib/year-so-far");
    return {year: goals.GOAL_YEAR, done: GOALS.map((g) => g.raw_progress), description: METADATA.description, rows: rows()};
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
        expect(page.rows[0].goal, "2026 has no swim goal").toBeUndefined();
        expect(page.description).not.toContain("swimming");
    });

    it("is 2027 at nothing from the first second, against the signed goals", async () => {
        const page = await load("2026-12-31T16:00:00Z");
        expect(page.year).toBe(2027);
        expect(page.done).toEqual([0, 0]);
        expect(page.rows.map((r) => [r.sport, r.goal!.done, r.goal!.target, r.goal!.fill, r.goal!.at, r.goal!.line])).toEqual([
            ["swimming", "0.0", "30", "0.0", "100.0", "30 km to the 30 km goal"],
            ["cycling", "0.0", "2,500", "0.0", "100.0", "2,500 km to the 2,500 km goal"],
            ["running", "0.0", "1,500", "0.0", "100.0", "1,500 km to the 1,500 km goal"],
        ]);
        expect(page.description).toContain("2500km cycling, 1500km running and 30km swimming goals");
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
        const [, ride, run] = rows(2500, 1200);
        expect([ride.goal!.fill, ride.goal!.at]).toEqual(["25.0", "50.0"]);
        expect([run.goal!.fill, run.goal!.at, run.goal!.line]).toEqual(["100.0", "50.0", "600 km past the 600 km goal"]);
        expect(rows(2500, 600)[2].goal!.at, "a goal just met needs no room past it").toBe("100.0");
    });

    it("says a goal is met at the goal, not that nothing is left to it", () => {
        expect(rows(5000.04, 600).slice(1).map((r) => r.goal!.line)).toEqual(["5,000 km goal met", "600 km goal met"]);
    });

    it("says what is left from the figure it prints", () => {
        expect(rows(3817.87, 0)[1].goal).toMatchObject({done: "3,817.8", line: "1,182.2 km to the 5,000 km goal"});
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
