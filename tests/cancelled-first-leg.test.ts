import {experimental_AstroContainer as AstroContainer} from "astro/container";
import {parseHTML} from "linkedom";
import {describe, expect, it, vi} from "vitest";

import EventPatch from "../src/components/EventPatch.astro";
import NextEvent from "../src/components/NextEvent.astro";
import TrainingYear from "../src/components/TrainingYear.astro";
import {GOAL_YEAR} from "../src/data/goals";
import {PATCH_LOOKS} from "../src/data/patch-looks";
import {SPLITS} from "../src/data/splits";
import {linksOf, partsOf, patchDistance, stripOf} from "../src/lib/event-view";
import {latestFinishes, nextEvents, raceHref} from "../src/lib/finishes";
import {entriesOf, type RaceEvent} from "../src/lib/race";
import {renderTrainingYear} from "../src/lib/training-doc";
import {describeYear, eventBox, trainingYear} from "../src/lib/training-year";

/**
 * WHAT THIS SUITE IS FOR: everything the site says of a tour with a cancelled leg, above all its first, in another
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
        expect(tagged).toEqual([["2026-06", "ride", "Booked: Tour"]]);
    });

    it.each([
        ["within a year", [off("2026-06-10", {sport: "cycling"}), leg("2026-06-15", "Tour - two"), run("2026-06-12"), run("2026-07-12")], "run"],
        ["and the event of another year is not counted", [off("2026-06-10"), leg("2026-06-15", "Tour - two"), run("2027-02-12"), run("2027-03-12")], "ride"],
        ["when only the tour is booked", [off("2026-06-10"), leg("2026-06-15", "Tour - two")], "ride"],
    ])("opens a phone on the sport with the most events, %s", (_, events, lane) => {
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
        expect(after).toContain("- **Tour** · 12 Jun 2999 · Malaysia · Booked · 100 km");
    });

    it("counts the days, the distance and the links from the leg still on, once that one is ridden", () => {
        const ridden = leg("2026-06-02", "Tour - two", {elapsed_time: "1:00:00", recordings: [{id: "7", metres: 90000, elapsed_time: "1:00:00"}]} as Partial<RaceEvent>);
        const {drawn, state} = eventBox(entriesOf([off("2026-05-31"), ridden, leg("2026-06-03", "Tour - three")])[0], "2026-06-02");
        expect(state).toBe("booked");
        expect(partsOf(drawn)?.rows.map((r) => r.label)).toEqual(["Day 1 · 2 Jun", "Day 2 · 3 Jun"]);
        expect(linksOf(drawn).map((l) => l.name)).toEqual(["Strava: Tour, 2 to 3 Jun 2026"]);
        expect(patchDistance(drawn)).toBe("190 km");
    });

    it("says one word for the event on each day: Booked to its first day, then Under way until its last", async () => {
        const tour = [leg("2026-06-02", "Tour - one"), leg("2026-06-04", "Tour - two")];
        for (const [iso, word] of [["2026-06-01", "Booked"], ["2026-06-02", "Booked"], ["2026-06-03", "Under way"]]) {
            const {months} = model(tour, 2026, iso);
            // the first leg has no result yet on 3 June, as on the morning after a stage
            expect(months.flatMap((m) => m.weeks.flatMap((w) => w.tags.map((t) => t.text))), iso).toEqual([`${word}: Tour`]);
            const html = await (await AstroContainer.create()).renderToString(EventPatch, {props: {box: months.flatMap((m) => m.events)[0]}});
            expect(parseHTML(`<html><body>${html}</body></html>`).document.querySelector(".word")!.textContent, iso).toBe(word);
        }
    });

    it.each(["row", "sample"] as const)("draws the leg still on in the event's own box: %s", async (form) => {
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

/** His rule for row 3601: the organiser cancels one leg, he rides the rest, and the tour is finished. */
describe("a tour with a cancelled leg, once its other legs are over", () => {
    const leg = (date: string, name: string, over: Partial<RaceEvent> = {}) =>
        ({date, name, tour: "Tour", sport: "cycling", country: "Malaysia", advertised_km: 100, ...over}) as RaceEvent;
    const ridden = (date: string, name: string, over: Partial<RaceEvent> = {}) =>
        leg(date, name, {elapsed_time: "1:00:00", recordings: [{id: date, metres: 90000, elapsed_time: "1:00:00"}], ...over} as Partial<RaceEvent>);
    const off = (date: string, name: string) => leg(date, name, {sport: "running", country: "Thailand", outcome: "cancelled"});
    const said = (events: RaceEvent[], iso = "2026-06-20") => {
        const {state, drawn, id, lane} = eventBox(entriesOf(events)[0], iso);
        return {state, legs: drawn.legs.length, id, lane, deck: latestFinishes(iso, events).map((c) => [c.name, c.distance, c.date, c.country, c.sport, c.href])};
    };

    it("is finished, and counts only the legs that ran, whichever one was cancelled", () => {
        const [one, two, three] = [["2026-06-01", "Tour - one"], ["2026-06-02", "Tour - two"], ["2026-06-03", "Tour - three"]] as const;
        const card = (dates: string) => [["Tour", "180 km", `${dates} Jun 2026`, "Malaysia", "cycling", "/training/2026/#2026-06-01-tour-one"]];
        const all = {state: "finished", legs: 2, id: "2026-06-01-tour-one", lane: "ride"};
        expect(said([off(...one), ridden(...two), ridden(...three)])).toEqual({...all, deck: card("2 to 3")});
        expect(said([ridden(...one), off(...two), ridden(...three)])).toEqual({...all, deck: card("1 to 3")});
        expect(said([ridden(...one), ridden(...two), off(...three)])).toEqual({...all, deck: card("1 to 2")});
    });

    it("stays Cancelled when every leg is, Booked while one is to come, and DNF when one was not finished", () => {
        expect(said([off("2026-06-01", "Tour - one"), off("2026-06-02", "Tour - two")])).toMatchObject({state: "cancelled", legs: 2, deck: []});
        expect(said([ridden("2026-06-01", "Tour - one"), off("2026-06-02", "Tour - two"), leg("2026-07-03", "Tour - three")]))
            .toMatchObject({state: "booked", deck: []});
        expect(said([off("2026-06-01", "Tour - one"), ridden("2026-06-02", "Tour - two", {outcome: "dnf"})])).toMatchObject({state: "dnf", legs: 1, deck: []});
    });

    it("claims no finish for a leg nothing recorded", () => {
        expect(said([off("2026-06-01", "Tour - one"), leg("2026-06-02", "Tour - two")]).deck).toEqual([]);
    });

    it("draws the patch at the first leg's address, in the event's own colours and distance", async () => {
        const [address, look] = Object.entries(PATCH_LOOKS).find(([, {distance}]) => distance !== undefined)!;
        const date = address.slice(0, 10);
        const later = new Date(Date.parse(date) + 86_400_000).toISOString().slice(0, 10);
        const events = [off(date, address.slice(11)), ridden(later, "Tour - two", {advertised_km: 77})];
        const box = eventBox(entriesOf(events)[0], "2999-01-01");
        expect(box.id).toBe(address);
        expect(patchDistance(box.drawn)).toBe(look.distance);
        expect(stripOf(box.drawn) !== undefined, "the strip is the event's own").toBe(address in SPLITS);
        const html = await (await AstroContainer.create()).renderToString(EventPatch, {props: {box}});
        const {document} = parseHTML(`<html><body>${html}</body></html>`);
        const patch = document.querySelector("article.patch")!;
        expect(patch.id).toBe(address);
        expect(patch.textContent).toMatch(/malaysia/i);
        expect(patch.textContent).not.toMatch(/thailand|cancelled/i);
        expect(document.getElementById(`${later}-tour-two`), "the later leg's address still lands").toBeTruthy();
    });
});
