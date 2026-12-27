import {experimental_AstroContainer as AstroContainer} from "astro/container";
import {parseHTML} from "linkedom";
import {describe, expect, it, vi} from "vitest";

import EventPatch from "../src/components/EventPatch.astro";
import NextEvent from "../src/components/NextEvent.astro";
import TrainingYear from "../src/components/TrainingYear.astro";
import {GOAL_YEAR} from "../src/data/goals";
import {linksOf, partsOf, patchDistance} from "../src/lib/event-view";
import {nextEvents, raceHref} from "../src/lib/finishes";
import {entriesOf, type RaceEvent} from "../src/lib/race";
import {renderTrainingYear} from "../src/lib/training-doc";
import {describeYear, eventBox, trainingYear} from "../src/lib/training-year";

/**
 * WHAT THIS SUITE IS FOR: everything the site says of a tour whose first leg is cancelled, in another
 * country, another sport and another month than the leg that is still on (`stillOn` in `src/lib/race.ts`).
 *
 * No race on record is like that, so the built pages cannot show it. The address is the first leg's,
 * because the tour's one box has that id; every word is the second's. The races are replaced here
 * rather than passed in, because both components read them for themselves.
 */
vi.mock("../src/data/races", () => {
    const leg = (date: string, name: string, over: Partial<RaceEvent>) =>
        ({date, name, tour: "Tour", advertised_km: 100, ...over}) as RaceEvent;
    return {EVENTS: [
        leg("2999-05-31", "Tour - one", {sport: "running", country: "Thailand", outcome: "cancelled"}),
        leg("2999-06-12", "Tour - two", {sport: "cycling", country: "Malaysia"}),
    ]};
});

describe("a card for a tour whose first leg is cancelled", () => {
    it.each([["home", NextEvent, {}, ".ev"], ["training", TrainingYear, {year: GOAL_YEAR}, ".up-next"]] as const)(
        "names the leg still on, and opens the tour's box: %s", async (page, component, props, card) => {
            const {document} = parseHTML(`<html><body>${await (await AstroContainer.create()).renderToString(component, {props})}</body></html>`);
            const drawn = document.querySelector(card)!;
            expect(drawn.getAttribute("href")).toBe("/training/2999/#2999-05-31-tour-one");
            expect(drawn.querySelector("[data-sport]")?.getAttribute("data-sport")).toBe("cycling");
            expect(drawn.textContent).not.toContain("Thailand");
            if (page === "home") expect(drawn.textContent).toContain("Malaysia");
            expect(drawn.textContent, "the date of the leg still on").toMatch(/12 Jun 2999/i);
        });
});

describe("a year's page with a tour whose first leg is cancelled", () => {
    const leg = (date: string, name: string, over: Partial<RaceEvent> = {}) =>
        ({date, name, tour: "Tour", sport: "cycling", country: "Malaysia", advertised_km: 100, ...over}) as RaceEvent;
    const off = (date: string, over: Partial<RaceEvent> = {}) =>
        leg(date, "Tour - one", {sport: "running", country: "Thailand", outcome: "cancelled", ...over});
    const run = (date: string, over: Partial<RaceEvent> = {}) =>
        ({date, name: "Fun Run", sport: "running", country: "Singapore", advertised_km: 5, ...over}) as RaceEvent;
    const model = (events: RaceEvent[], year = 2026, iso = "2026-05-01") =>
        trainingYear(year, {iso, current: 2026, years: [2026, 2027], weeks: new Map(), events});
    const placed = (events: RaceEvent[], year?: number) =>
        model(events, year).months.flatMap((m) => m.events.map((b) => [m.id, b.id]));

    it("puts the box in the month it tells, at the first leg's address", () => {
        expect(placed([off("2026-05-31"), leg("2026-06-02", "Tour - two")])).toEqual([["2026-06", "2026-05-31-tour-one"]]);
    });

    it("keeps the box on the page its address names, when the leg still on is a year later", () => {
        const events = [off("2026-12-30"), leg("2027-01-02", "Tour - two")];
        expect(placed(events)).toEqual([["2026-12", "2026-12-30-tour-one"]]);
        expect(placed(events, 2027)).toEqual([]);
        expect(raceHref(nextEvents("2026-05-01", events)[0].event)).toBe("/training/2026/#2026-12-30-tour-one");
    });

    it("orders the boxes of a month by the day each one tells", () => {
        expect(placed([off("2026-06-01"), leg("2026-06-15", "Tour - two"), run("2026-06-12")]).map(([, id]) => id))
            .toEqual(["2026-06-12-fun-run", "2026-06-01-tour-one"]);
    });

    it("tags the weeks it tells, and not the cancelled leg's", () => {
        const tagged = model([off("2026-05-10"), leg("2026-06-02", "Tour - two")]).months
            .flatMap((m) => m.weeks.flatMap((w) => w.tags.map((tag) => [m.id, tag.lane, tag.text])));
        expect(tagged).toEqual([["2026-06", "ride", "race: Tour · Booked"]]);
    });

    it.each([
        ["within a year", [off("2026-06-10", {sport: "cycling"}), leg("2026-06-15", "Tour - two"), run("2026-06-12")], "run"],
        ["across two years", [off("2026-12-30", {sport: "cycling"}), leg("2027-03-15", "Tour - two"), run("2027-02-12")], "run"],
        ["when only the tour is booked", [off("2026-06-10"), leg("2026-06-15", "Tour - two")], "ride"],
    ])("opens a phone on the sport of the card above it, %s", (_, events, lane) => {
        const [card] = nextEvents("2026-05-01", events);
        expect(card.sport).toBe(lane === "run" ? "running" : "cycling");
        expect(model(events).opens).toBe(lane);
    });

    it("describes the year by what is still on: the order, the distance and the sports", () => {
        const described = (events: RaceEvent[]) => describeYear(2035, false, {weeks: new Map(), events});
        const tour = [off("2035-01-10", {advertised_km: 900}), leg("2035-06-15", "Tour - two")];
        expect(described(tour)).toBe("Training for Tour: my rides, week by week, race by race.");
        expect(described([...tour, run("2035-03-12")])).toBe("Training for Fun Run and Tour: my rides and runs, week by week, race by race.");
        const longer = (date: string, name: string) => run(date, {name, advertised_km: 150});
        expect(described([...tour, longer("2035-03-12", "One Run"), longer("2035-04-12", "Other Run")]), "900 km nobody will ride")
            .toBe("Training for One Run and Other Run: my rides and runs, week by week, race by race.");
    });

    it("writes the same event in the page's markdown", () => {
        const [before, after] = renderTrainingYear(2999).split("## Jun:");
        expect(before).not.toContain("Tour");
        expect(after).toContain("- **Tour** · 12 Jun 2999 · Malaysia · Booked · 100.00 km");
    });

    it("counts the days, the distance and the links from the leg still on, once that one is ridden", () => {
        const ridden = leg("2026-06-02", "Tour - two", {elapsed_time: "1:00:00", recordings: [{id: "7", metres: 90000, elapsed_time: "1:00:00"}]} as Partial<RaceEvent>);
        const {drawn, state} = eventBox(entriesOf([off("2026-05-31"), ridden, leg("2026-06-03", "Tour - three")])[0], "2026-06-02");
        expect(state).toBe("booked");
        expect(partsOf(drawn)?.rows.map((r) => r.label)).toEqual(["Day 1 · 2 Jun", "Day 2 · 3 Jun"]);
        expect(linksOf(drawn).map((l) => l.name)).toEqual(["Strava: Tour, 2 to 3 Jun 2026"]);
        expect(patchDistance(drawn)).toBe("190 KM");
    });

    it.each(["row", "bib"] as const)("draws the leg still on in the event's own box: %s", async (form) => {
        const box = eventBox(entriesOf([off("2026-05-31"), leg("2026-06-02", "Tour - two")])[0], "2026-05-01");
        const html = await (await AstroContainer.create()).renderToString(EventPatch, {props: {box, form}});
        const said = (parseHTML(`<html><body>${html}</body></html>`).document.body.textContent ?? "").replace(/\s+/g, " ");
        expect(said).toMatch(/2 Jun 2026/i);
        expect(said).toMatch(/malaysia/i);
        expect(said).toMatch(/100(\.00)? km/i);
        expect(said).not.toMatch(/thailand|31 May|200/i);
        expect(html).toContain('data-event="ride"');
    });
});
