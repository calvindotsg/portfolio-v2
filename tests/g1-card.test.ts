import {experimental_AstroContainer as AstroContainer} from "astro/container";
import {parseHTML} from "linkedom";
import {describe, expect, it, vi} from "vitest";

/**
 * WHAT THIS SUITE IS FOR: the home page's year block as it will draw on days no build has reached
 * yet. G1 (his pick, record 84a6861d) switches on by the build date from 1 January 2027, so every
 * build before then ships the 2026 card and the shipped `dist/` can say nothing about G1. This
 * renders the component with the build clock and the bot's file mocked, one day at a time.
 *
 * The 14 March figures are the ones the design plan's G1 picture uses (section 6.9): 292 km run,
 * 402 km ridden, 1.6 km swum, against the tool's line of 309, 480 and 3.9 that day.
 */
const state = vi.hoisted(() => ({
    date: "2026-12-31",
    progress: {cycling_km: 3735.2, running_km: 691.4, swimming_km: 0, updated_at: "2026-12-06"},
}));

vi.mock("../src/lib/today", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../src/lib/today")>()),
    get BUILD_DATE() { return state.date; },
}));
vi.mock("../src/data/strava-progress.json", () => ({
    default: new Proxy({}, {get: (_, key: string) => (state.progress as Record<string, unknown>)[key]}),
}));

// The closing line reads the stored weeks; a fixed fixture keeps the nightly bot from moving the
// figure under this test, and puts sessions on both sides of each New Year so the calendar-date
// rule (not the spine's Monday rule) is what the figure proves.
vi.mock("../src/data/weeks", () => {
    const session = (id: string, sport_type: string, start_local: string, metres: number) =>
        ({id, sport_type, start_local, metres, moving_seconds: 60, elapsed_seconds: 60});
    return {WEEKS: new Map([
        ["2026-W01", {sessions: [
            session("1", "Ride", "2025-12-31T07:00:00Z", 50000),
            session("2", "Run", "2026-01-01T07:00:00Z", 10000),
        ]}],
        ["2026-W30", {sessions: [
            session("3", "Ride", "2026-07-20T07:00:00Z", 100049),
            session("4", "TrailRun", "2026-07-21T07:00:00Z", 2500),
        ]}],
        ["2026-W53", {sessions: [
            session("5", "Run", "2026-12-31T07:00:00Z", 5000),
            session("6", "Ride", "2027-01-01T07:00:00Z", 80000),
            session("7", "Swim", "2026-12-30T07:00:00Z", 1500),
        ]}],
    ])};
});

const {default: YearSoFar} = await import("../src/components/YearSoFar.astro");

async function render(date: string, progress: typeof state.progress) {
    state.date = date;
    state.progress = progress;
    const html = await (await AstroContainer.create()).renderToString(YearSoFar);
    return parseHTML(html).document;
}

const rowsOf = (doc: Document) => [...doc.querySelectorAll(".g1-row")].map((row) => ({
    name: row.querySelector(".so-far-name")?.textContent?.trim(),
    figure: row.querySelector(".so-far-figure")?.textContent?.replace(/\s+/g, " ").trim(),
    line: row.querySelector(".so-far-line")?.textContent?.trim() ?? null,
    tick: (row.querySelector(".so-far-tick") as HTMLElement | null)?.getAttribute("style"),
}));

const MARCH = {cycling_km: 402, running_km: 292, swimming_km: 1.6, updated_at: "2027-03-13"};

describe("the year block across the switch", () => {
    it("keeps the 2026 card on 31 December 2026", async () => {
        const doc = await render("2026-12-31", state.progress);
        expect(doc.querySelector("#so-far-h")?.textContent).toBe("2026 so far");
        expect(doc.querySelectorAll(".g1-row")).toHaveLength(0);
    });

    it("draws G1 from 1 January 2027", async () => {
        const doc = await render("2027-01-01", {...MARCH, updated_at: "2027-01-01"});
        expect(doc.querySelector("#so-far-h")?.textContent).toBe("2027 so far");
        expect(doc.querySelectorAll(".g1-row")).toHaveLength(3);
    });
});

describe("G1 on the plan's example day, 14 March 2027", () => {
    it("prints each row's km, target, tick and the tool's word", async () => {
        const rows = rowsOf(await render("2027-03-14", MARCH));
        expect(rows.map((r) => r.name)).toEqual(["Swimming", "Cycling", "Running"]);
        expect(rows.map((r) => r.figure)).toEqual(["1.6 / 30 km", "402.0 / 2,400 km", "292.0 / 1,650 km"]);
        expect(rows.map((r) => r.line)).toEqual([
            "Behind · plan line 3.9 by today",
            "Behind · plan line 480 by today",
            "On pace · plan line 309 by today",
        ]);
        // 308.9 of 1,650 is 18.7%: the tick sits where the line is, not where he is.
        expect(rows[2].tick).toBe("left: 18.7%");
    });

    it("never prints the tool's red, even far behind", async () => {
        const doc = await render("2027-03-14", {...MARCH, running_km: 0});
        expect(doc.documentElement.textContent ?? "").not.toMatch(/\bred\b/i);
        expect(rowsOf(doc)[2].line).toBe("Behind · plan line 309 by today");
    });

    it("closes with last year's totals from the stored sessions, with no link yet", async () => {
        const doc = await render("2027-03-14", MARCH);
        const last = doc.querySelector(".so-far-last");
        expect([...(last?.querySelectorAll("p") ?? [])].map((p) => p.textContent))
            // Ran 10 + 2.5 (trail) + 5 = 17.5 km; rode only the 100.049 km of 2026, floored to 100.0.
            .toEqual(["2026", "Ran 17.5 km · rode 100.0 km"]);
        expect(last?.querySelector("a")).toBeNull();
    });
});

describe("G1's two quiet cases", () => {
    it("prints km only until the line reaches 5% of a target", async () => {
        // On 10 January the run line is 42.3 km, under 5% of 1,650 (82.5).
        const rows = rowsOf(await render("2027-01-10", {...MARCH, running_km: 30, updated_at: "2027-01-09"}));
        expect(rows.every((r) => r.line === null)).toBe(true);
    });

    it("draws no tick where no words state the line", async () => {
        const doc = await render("2027-01-10", {...MARCH, running_km: 30, updated_at: "2027-01-09"});
        expect(doc.querySelectorAll(".so-far-tick")).toHaveLength(0);
    });

    it("fails the build in a year with no goal line, rather than drawing the old one", async () => {
        await expect(render("2028-01-01", {...MARCH, updated_at: "2028-01-01"})).rejects.toThrow(/newest goal line is 2027/);
    });

    it("reads zero until the bot's stamp reaches the new year", async () => {
        // 1 January before the first nightly run of 2027: the file still holds 2026's totals.
        const rows = rowsOf(await render("2027-01-01", {cycling_km: 3735.2, running_km: 691.4, swimming_km: 0, updated_at: "2026-12-31"}));
        expect(rows.map((r) => r.figure)).toEqual(["0.0 / 30 km", "0.0 / 2,400 km", "0.0 / 1,650 km"]);
    });
});
