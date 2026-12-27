import {readFileSync} from "node:fs";
import {parseHTML} from "linkedom";
import {describe, expect, it} from "vitest";

import {EVENTS} from "../src/data/races";
import {FLAGS, PATCH_LOOKS} from "../src/data/patch-looks";
import {eventCount, latestFinishes, nextEvents, raceHref} from "../src/lib/finishes";
import {entriesOf, raceAnchor, type RaceEvent} from "../src/lib/race";
import {decl, pageCss, parseRules} from "./helpers/css";

/**
 * WHAT THIS SUITE IS FOR: the home page's Latest finish deck, and the address every race card opens.
 *
 * The deck is built from the race records on whatever day the site is built, so what is held here is
 * the rule and not today's list: finished events only, latest first, a tour once, and a time only
 * where the organiser published one. The nightly build finishes a race by itself, so a race with no
 * colours or no flag of its own must still draw.
 */

const DAY = /<meta name="build-date" content="([^"]+)"/.exec(readFileSync("dist/index.html", "utf8"))![1];
const race = (over: Partial<RaceEvent>): RaceEvent => ({
    date: "2026-03-01", name: "A Race", sport: "running", country: "Singapore", elapsed_time: "1:00:00",
    recordings: [{id: "1", metres: 10119, elapsed_time: "1:00:00"}], ...over,
} as RaceEvent);

describe("the finishes, from the race records", () => {
    it("draws finished events only, latest first", () => {
        const cards = latestFinishes("2026-06-01", [
            race({date: "2025-05-01", name: "Older"}), race({date: "2026-05-01", name: "Newer"}),
            race({date: "2026-04-01", name: "Abandoned", outcome: "dnf"}),
            {date: "2026-12-01", name: "Ahead", sport: "running", country: "Singapore", advertised_km: 10} as RaceEvent,
        ]);
        expect(cards.map((c) => c.name)).toEqual(["Newer", "Older"]);
    });

    it("draws a tour once, over all its days, and only when every leg is finished", () => {
        const legs = [race({date: "2026-05-02", name: "Tour - two", tour: "Tour"}), race({date: "2026-05-01", name: "Tour - one", tour: "Tour"})];
        const [card, ...rest] = latestFinishes("2026-06-01", legs);
        expect(rest).toEqual([]);
        expect([card.name, card.meta]).toEqual(["Tour", "1–2 MAY 2026 · 20.23 km"]);
        expect(card.href, "a tour opens its first leg").toContain("2026-05-01-tour-one");
        expect(latestFinishes("2026-06-01", [legs[0], {...legs[1], outcome: "dnf"} as RaceEvent])).toEqual([]);
        expect(eventCount([...legs, race({})]), "a tour counts as one event").toBe(2);
    });

    it("never claims a finish that nothing recorded, however long ago its day was", () => {
        const booked = {date: "2026-03-01", name: "Skipped", sport: "running", country: "Singapore", advertised_km: 21.1} as RaceEvent;
        expect(latestFinishes("2026-06-01", [booked])).toEqual([]);
    });

    it("draws a booked tour once, counting down to its first leg", () => {
        const leg = (date: string, name: string) => ({date, name, tour: "Tour", sport: "cycling", country: "Thailand", advertised_km: 100}) as RaceEvent;
        const cards = nextEvents("2026-06-01", [leg("2026-06-11", "Tour - one"), leg("2026-06-12", "Tour - two")]);
        expect(cards.map((c) => [c.name, c.date, c.km, c.daysAway])).toEqual([["Tour", "11–12 JUN 2026", 200, 10]]);
    });

    it("keeps a tour whole once its first leg is ridden", () => {
        const booked = (date: string, name: string, over: Partial<RaceEvent> = {}) =>
            ({date, name, sport: "cycling", country: "Thailand", advertised_km: 100, ...over}) as RaceEvent;
        const tour = [
            race({date: "2026-06-10", name: "Tour - one", tour: "Tour", recordings: [{id: "1", metres: 90000, elapsed_time: "1:00:00"}]}),
            booked("2026-06-12", "Tour - two", {tour: "Tour"}),
        ];
        const cards = nextEvents("2026-06-11", [booked("2026-06-12", "Another"), ...tour]);
        expect(cards.map((c) => [c.name, c.date, c.km, c.underWay])).toEqual([["Tour", "10–12 JUN 2026", 190, true], ["Another", "12 JUN 2026", 100, false]]);
        expect(raceHref(cards[0].event), "it still opens the tour's first leg").toContain("#2026-06-10-tour-one");
        expect(cards[0].entry.legs).toHaveLength(2);
        const cut = [{...tour[0], outcome: "cancelled"} as RaceEvent, tour[1]];
        expect(nextEvents("2026-06-11", cut).map((c) => [c.date, c.km, c.underWay]), "a cancelled leg never started").toEqual([["12 JUN 2026", 100, false]]);
        expect(nextEvents("2026-06-13", tour), "over").toEqual([]);
    });

    it("says the country and sport of the first leg still on, and opens the box of the first one", () => {
        const leg = (date: string, name: string, over: Partial<RaceEvent>) =>
            ({date, name, tour: "Tour", advertised_km: 100, ...over}) as RaceEvent;
        const [card] = nextEvents("2026-06-01", [
            leg("2026-06-10", "Tour - one", {sport: "running", country: "Thailand", outcome: "cancelled"}),
            leg("2026-06-12", "Tour - two", {sport: "cycling", country: "Malaysia"}),
        ]);
        expect([card.sport, card.country, card.date]).toEqual(["cycling", "Malaysia", "12 JUN 2026"]);
        expect(raceHref(card.event)).toContain("#2026-06-10-tour-one");
    });

    it("puts the event that ended last first, whenever it began", () => {
        const long = race({date: "2026-05-01", end_date: "2026-05-10", name: "Long"} as Partial<RaceEvent>);
        expect(latestFinishes("2026-06-01", [race({date: "2026-05-05", name: "Short"}), long]).map((c) => c.name)).toEqual(["Long", "Short"]);
    });

    it("prints a time only beside the organiser's own distance", () => {
        const [timed] = latestFinishes("2026-06-01", [race({advertised_km: 10, official: {net_time: "0:59:00"}} as Partial<RaceEvent>)]);
        expect(timed.meta).toBe("1 MAR 2026 · 10.00 km · 0:59:00");
        const [untimed] = latestFinishes("2026-06-01", [race({})]);
        expect(untimed.meta, "a recorded race prints its distance and no time").toBe("1 MAR 2026 · 10.11 km");
    });

    it("still draws a race with no colours and no flag of its own", () => {
        const [card] = latestFinishes("2026-06-01", [race({country: "Nowhere"})]);
        expect([card.look, card.flag]).toEqual([undefined, undefined]);
    });

    it("keys every look to a race that exists, and has one for every finish on record", () => {
        const firsts = entriesOf(EVENTS).map((e) => raceAnchor(e.legs[0]));
        expect(Object.keys(PATCH_LOOKS).filter((k) => !firsts.includes(k)), "a look for no race").toEqual([]);
        for (const [country, flag] of Object.entries(FLAGS)) {
            expect(EVENTS.some((e) => e.country === country), `a flag for ${country}, where no race was`).toBe(true);
            expect(flag.bands.length).toBeGreaterThan(1);
        }
    });
});

describe("the address a race's card opens", () => {
    it("is its own box on its year's training page, whatever day it is", () => {
        expect(raceHref(race({date: "2024-08-04", name: "A Ride"}))).toBe("/training/2024/#2024-08-04-a-ride");
        for (const event of EVENTS) {
            const [path, id] = raceHref(event).split("#");
            const {document} = parseHTML(readFileSync(`dist${path}index.html`, "utf8"));
            expect(document.getElementById(id)?.closest("[data-event]"), `${event.name}: ${path}#${id}`).toBeTruthy();
        }
    });
});

describe("the deck as the home page ships it", () => {
    const {document} = parseHTML(readFileSync("dist/index.html", "utf8"));
    const text = (el: Element | null) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
    const cards = [...document.querySelectorAll('[data-deck="latest-finish"] a.finish')];

    it("draws each finish in order with its place, name and line, then one card to every event", () => {
        const wanted = latestFinishes(DAY);
        expect(wanted.length).toBeGreaterThan(0);
        expect(cards.map((c) => [c.getAttribute("href"), text(c.querySelector(".finish-place")), text(c.querySelector(".ev-name")), text(c.querySelector(".finish-meta"))]))
            .toEqual(wanted.map((f, i) => [f.href, `${i + 1} of ${wanted.length}`, f.name, `${f.meta} · ${f.country}`]));
        const track = document.querySelector("#latest-finish")!;
        expect(text(track.lastElementChild)).toBe(`All ${eventCount()} events, on Training →`);
        expect(track.lastElementChild!.getAttribute("href")).toBe("/training/");
    });

    it("contains its cards' hidden text, which would widen the page from a card out of view", () => {
        expect(cards.every((c) => c.querySelector(".sr-only")), "no hidden text, so this holds nothing").toBe(true);
        const track = parseRules(pageCss()).filter((r) => r.selectors.some((s) => /^\.track(\[[^\]]*\])?$/.test(s)));
        expect(track.map((r) => decl(r.body, "position")).filter(Boolean)).toEqual(["relative"]);
    });
});
