import {describe, expect, it, vi} from "vitest";

import {TRAINING} from "../src/content/training";
import {partsOf, stripOf} from "../src/lib/event-view";
import {entriesOf, type RaceEvent} from "../src/lib/race";
import {renderTrainingYear} from "../src/lib/training-doc";
import {describeYear, eventBox} from "../src/lib/training-year";
import {legPages} from "./helpers/legs";

/**
 * WHAT THIS SUITE IS FOR: two tours no race on record is like, so the built pages cannot show them. One has a
 * cancelled day between two ridden ones, which is not a rest day. The other starts before New Year and ends
 * after it, and the suite that gates the deploy has to pass with it.
 *
 * The races and the splits are replaced here, so the day list, the strip and the markdown copy each read the
 * same invented tour.
 */
const fixtures = vi.hoisted(() => {
    const leg = (date: string, name: string, over: object = {}) =>
        ({date, name, tour: "Tour", sport: "cycling", country: "Malaysia", advertised_km: 100, ...over});
    const ridden = (date: string, name: string) =>
        leg(date, name, {elapsed_time: "4:00:00", recordings: [{id: date, metres: 90000, elapsed_time: "4:00:00"}]});
    // ridden, cancelled, a day with no leg, ridden
    return {leg, events: [ridden("2025-06-01", "Tour - one"), leg("2025-06-02", "Tour - two", {outcome: "cancelled"}), ridden("2025-06-04", "Tour - four")]};
});

vi.mock("../src/data/races", () => ({EVENTS: fixtures.events}));
vi.mock("../src/data/splits", () => ({SPLITS: {"2025-06-01-tour-one": {
    kind: "speed", per_km: 45, average: "22.0", parts: [{km: 90, bars: [20, 21]}, {km: 90, bars: [22, 23]}],
}}}));

describe("a tour whose middle leg was cancelled", () => {
    const {drawn} = eventBox(entriesOf(fixtures.events as RaceEvent[])[0], "2025-07-01");

    it("says so on that day, and keeps the rest day a rest day", () => {
        expect(partsOf(drawn)!.rows.map((r) => [r.label, r.link ? "ridden" : r.figures])).toEqual([
            ["Day 1 · 1 Jun", "ridden"], ["Day 2 · 2 Jun", "cancelled by the organiser"],
            ["Day 3 · 3 Jun", TRAINING.rest_day], ["Day 4 · 4 Jun", "ridden"],
        ]);
    });

    it("draws the strip's two empty days apart, in sight and in words", () => {
        const strip = stripOf(drawn)!;
        expect(strip.gaps.map((g) => [g.word, g.says])).toEqual([["Cancelled", "Cancelled by the organiser, 2 Jun"], ["Rest", "Rest day, 3 Jun"]]);
        expect(strip.says).toContain("2 Jun, cancelled by the organiser; 3 Jun, rest day");
        // a word that long needs a wider column than a rest day's
        const [off, rest] = strip.gaps.map((g) => parseFloat(strip.columns.split(" ")[g.column - 1]));
        expect(off).toBeGreaterThan(rest);
    });

    it("says so in the markdown copy", () => {
        const doc = renderTrainingYear(2025);
        expect(doc).toContain("Day 2 · 2 Jun: cancelled by the organiser");
        expect(doc).toContain("Day 3 · 3 Jun: rest day");
    });
});

describe("a tour that runs across New Year", () => {
    const tour = (over: object = {}) => [
        fixtures.leg("2026-12-27", "Tour - one", {sport: "running", ...over}), fixtures.leg("2027-01-05", "Tour - two"),
    ] as RaceEvent[];

    it("has every leg on the page of its first leg's year", () => {
        expect(legPages(tour()).map(([race, year]) => [race.date, year])).toEqual([["2026-12-27", "2026"], ["2027-01-05", "2026"]]);
    });

    it("gives the later year a description long enough to show, when that year has nothing else", () => {
        const events = tour({outcome: "cancelled"});
        expect(describeYear(2027, false, {weeks: new Map(), events}).length).toBeGreaterThan(50);
    });
});
