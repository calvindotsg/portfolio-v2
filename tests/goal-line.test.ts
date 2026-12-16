import {describe, expect, it} from "vitest";
import LINE_2027 from "../src/data/distance-2027";
import {goalRowStatus, lineOn} from "../src/lib/goal-line";

/**
 * WHAT THIS SUITE IS FOR: the G1 card's line and status agree with the training wiki's
 * `tools/distance_goals.py`, which owns both. The figures below are what that tool printed with
 * `--json` at wiki b0c7fcb7 (16 Dec 2026), including the three the design plan quotes for
 * 14 March 2027 (section 6.9: 309, 480 and 3.9). They are a record of the tool's answers, not a
 * second home for the line: if a target or the plan changes, `scripts/goal-line.mjs` regenerates
 * `src/data/distance-2027.ts` and these figures are re-read from the tool in the same change.
 */
const TOOL_SAID: readonly {date: string, run: number, ride: number, swim: number}[] = [
    {date: "2027-03-14", run: 308.9, ride: 480.0, swim: 3.9},
    {date: "2027-03-21", run: 338.5, ride: 526.0, swim: 4.4},
    {date: "2027-07-04", run: 782.9, ride: 1216.4, swim: 12.6},
    {date: "2027-10-10", run: 1255.0, ride: 1860.8, swim: 23.6},
];

describe("the 2027 line", () => {
    it("holds his three targets (goals/distance-2027.md, row 2790)", () => {
        expect(LINE_2027.targets).toEqual({run: 1650, ride: 2400, swim: 30});
    });

    it.each(TOOL_SAID)("reads what the tool printed on $date", ({date, run, ride, swim}) => {
        expect(lineOn(LINE_2027, "run", date)).toBeCloseTo(run, 1);
        expect(lineOn(LINE_2027, "ride", date)).toBeCloseTo(ride, 1);
        expect(lineOn(LINE_2027, "swim", date)).toBeCloseTo(swim, 1);
    });

    it("is zero before the year and the target after it", () => {
        expect(lineOn(LINE_2027, "run", "2026-12-31")).toBe(0);
        expect(lineOn(LINE_2027, "ride", "2028-01-01")).toBe(2400);
    });

    it("never falls, and ends on each target on 31 December", () => {
        for (const sport of ["run", "ride", "swim"] as const) {
            const values = LINE_2027.weeks.map((w) => w[sport]);
            expect(values, sport).toEqual([...values].sort((a, b) => a - b));
            expect(lineOn(LINE_2027, sport, "2027-12-31"), sport).toBe(LINE_2027.targets[sport]);
        }
    });
});

describe("a row's status", () => {
    // The tool's thresholds, from its source: ON_PACE 0.90 and EARLY 0.05.
    it("carries the tool's two thresholds", () => {
        expect([LINE_2027.on_pace, LINE_2027.early]).toEqual([0.9, 0.05]);
    });

    it("is on pace at 90% of the line and behind just under it", () => {
        expect(goalRowStatus(LINE_2027, "run", 278.1, 309)).toBe("on-pace");
        expect(goalRowStatus(LINE_2027, "run", 278.0, 309)).toBe("behind");
    });

    it("counts exactly 90% as on pace, where the float ratio falls just under", () => {
        // Codex, on 5d-2: on 21 March the ride line is 526 km, and 473.4 / 526 is 0.8999999999999999.
        expect(lineOn(LINE_2027, "ride", "2027-03-21")).toBeCloseTo(526, 6);
        expect(goalRowStatus(LINE_2027, "ride", 473.4, 526)).toBe("on-pace");
        expect(goalRowStatus(LINE_2027, "ride", 473.3, 526)).toBe("behind");
    });

    it("judges nothing until the line reaches 5% of the target", () => {
        // 5% of 1,650 is 82.5 km of line.
        expect(goalRowStatus(LINE_2027, "run", 0, 82.4)).toBe("early");
        expect(goalRowStatus(LINE_2027, "run", 0, 82.5)).toBe("behind");
    });

    it("never says red, however far behind", () => {
        expect(goalRowStatus(LINE_2027, "ride", 0, 1216.4)).toBe("behind");
    });
});
