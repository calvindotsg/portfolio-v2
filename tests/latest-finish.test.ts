import {readdirSync, readFileSync} from "node:fs";
import {parseHTML} from "linkedom";
import {describe, expect, it} from "vitest";

import {EVENTS} from "../src/data/races";
import {FLAGS, PATCH_LOOKS} from "../src/data/patch-looks";
import {kmText} from "../src/lib/distance";
import {eventCount, latestFinishes, nextEvents, raceHref} from "../src/lib/finishes";
import {entriesOf, raceAnchor, type RaceEvent} from "../src/lib/race";
import {decl, pageCss, parseRules} from "./helpers/css";
import {legPages} from "./helpers/legs";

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
        expect([card.name, card.distance, card.time, card.date, card.country]).toEqual(["Tour", "20.23 km", undefined, "1 to 2 May 2026", "Singapore"]);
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
        expect(cards.map((c) => [c.name, c.date, c.km, c.daysAway])).toEqual([["Tour", "11 to 12 Jun 2026", 200, 10]]);
    });

    it("counts down to a race of any sport and any year, the sooner one first", () => {
        const booked = (date: string, name: string, sport: "cycling" | "running") => ({date, name, sport, country: "Singapore", advertised_km: 10}) as RaceEvent;
        const wall = [booked("2027-02-01", "Next year", "running"), booked("2026-06-20", "Ride", "cycling"), booked("2026-06-15", "Run", "running")];
        expect(nextEvents("2026-06-10", wall).map((c) => c.name)).toEqual(["Run", "Ride", "Next year"]);
    });

    it("keeps a tour whole once its first leg is ridden", () => {
        const booked = (date: string, name: string, over: Partial<RaceEvent> = {}) =>
            ({date, name, sport: "cycling", country: "Thailand", advertised_km: 100, ...over}) as RaceEvent;
        const tour = [
            race({date: "2026-06-10", name: "Tour - one", tour: "Tour", recordings: [{id: "1", metres: 90000, elapsed_time: "1:00:00"}]}),
            booked("2026-06-12", "Tour - two", {tour: "Tour"}),
        ];
        const cards = nextEvents("2026-06-11", [booked("2026-06-12", "Another"), ...tour]);
        expect(cards.map((c) => [c.name, c.date, c.km, c.underWay])).toEqual([["Tour", "10 to 12 Jun 2026", 190, true], ["Another", "12 Jun 2026", 100, false]]);
        expect(raceHref(cards[0].event), "it still opens the tour's first leg").toContain("#2026-06-10-tour-one");
        expect(cards[0].entry.legs).toHaveLength(2);
        const cut = [{...tour[0], outcome: "cancelled"} as RaceEvent, tour[1]];
        expect(nextEvents("2026-06-11", cut).map((c) => [c.date, c.km, c.underWay]), "a cancelled leg never started").toEqual([["12 Jun 2026", 100, false]]);
        expect(nextEvents("2026-06-13", tour), "over").toEqual([]);
    });

    it("puts the event that ended last first, whenever it began", () => {
        const long = race({date: "2026-05-01", end_date: "2026-05-10", name: "Long"} as Partial<RaceEvent>);
        expect(latestFinishes("2026-06-01", [race({date: "2026-05-05", name: "Short"}), long]).map((c) => c.name)).toEqual(["Long", "Short"]);
    });

    it("prints a time only beside the organiser's own distance", () => {
        const [timed] = latestFinishes("2026-06-01", [race({advertised_km: 10, official: {net_time: "0:59:00"}} as Partial<RaceEvent>)]);
        expect([timed.distance, timed.time]).toEqual(["10 km", "0:59:00"]);
        const [untimed] = latestFinishes("2026-06-01", [race({})]);
        expect([untimed.distance, untimed.time], "a recorded race prints its distance and no time").toEqual(["10.11 km", undefined]);
    });

    it.each(["distance", "title"] as const)("says the event's own %s where its patch does", (fact) => {
        const looks = Object.entries(PATCH_LOOKS).filter(([, look]) => look[fact] !== undefined);
        expect(looks.length, "no such patch, so this holds nothing").toBeGreaterThan(0);
        const cards = latestFinishes(DAY);
        for (const [id, look] of looks) {
            const card = cards.find((c) => c.href.endsWith(`#${id}`));
            expect(fact === "title" ? card?.name : card?.distance, id).toBe(look[fact]);
        }
    });

    it("still draws a race with no flag of its own", () => {
        const [card] = latestFinishes("2026-06-01", [race({country: "Nowhere"})]);
        expect(card.flag).toBeUndefined();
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

/**
 * WHAT IS DRAWN IN SEVERAL PLACES HAS ONE HOME (his words of 28 December, record 229bdb91). Each row is a shared part, a mark its
 * code cannot be without, and the files that may hold it. A second copy would drift from the first, so it fails here.
 */
describe("the parts pages share", () => {
    const sources = readdirSync("src", {recursive: true, encoding: "utf8"}).filter((f) => /\.(astro|ts|css)$/.test(f))
        .map((f) => [f, readFileSync(`src/${f}`, "utf8").replace(/^\s*(\*|\/\/|\/\*).*$/gm, "")] as const);
    const where = (what: RegExp) => sources.filter(([, code]) => what.test(code)).map(([f]) => f).sort();

    it.each([
        ["a flag's bands", /\.bands\b/, ["components/FlagLine.astro"]],
        ["a goal's tick on its bar", /box-shadow: 0 0 0 1px var\(--background\)/, ["components/GoalBar.astro"]],
        // the 52 weeks are two fixed series, ride up and run down, and not one bar for each sport
        ["a sport's chart colour", /: var\(--chart-(ride|run|swim)\)/, ["components/YearScrub.astro", "layouts/BasicLayout.astro"]],
        // the chip writes its own, because the published tokens are read from its string
        ["the 32% hairline", /color-mix\(in[ _]srgb, ?_?var\(--text\)[ _]32%/, ["layouts/BasicLayout.astro", "lib/shortcuts.ts"]],
        ["the chevron of a row that opens", /rotate\(-45deg\)/, ["layouts/BasicLayout.astro"]],
        ["a slider's rail", /border-top: 1px solid currentColor/, ["layouts/BasicLayout.astro"]],
        ["a slider's thumb", /margin: -0\.375rem 0 0 -0\.375rem/, ["layouts/BasicLayout.astro"]],
        ["the gesture of a slider", /setPointerCapture\(/, ["lib/scrub.ts"]],
        ["a link on its own line to another page", /class.*text-link.{0,60}(page|events|year)-link/, ["components/PageLink.astro"]],
        ["the accent focus ring", /2px solid var\(--accent\)/, ["layouts/BasicLayout.astro"]],
        // a phone rule that does more than this keeps its own: `EventRecord.astro`, and the sport buttons, larger on a phone only
        ["small text that grows on a phone", /@media \(max-width: 40rem\) \{\s*[^{}]*\{\s*font-size: 1rem;\s*\}\s*\}/, []],
        ["the focus ring inside a deck's card", /outline-offset: -6px/, ["components/Deck.astro"]],
        ["the length of a day", /86_?400_?000/, ["lib/dates.ts"]],
        ["the names of the months", /"Jan(uary)?", "Feb/, ["lib/dates.ts"]],
        ["rounding down to a tenth", /\* 10 \+ 1e-9/, ["lib/distance.ts"]],
        ["a distance in words", /toFixed\(2\)\}? (km|\$?\{TRAINING\.unit)/, []],
    ])("draws or works out %s in one place", (_, mark, homes) => {
        expect(where(mark), "use the shared part, or say in the row above why this one is different").toEqual(homes);
    });

    it("writes the patch's quieter ink and its dark hairline once", () => {
        for (const colour of [/#D4D4D4/i, /#4A4A4A/i]) {
            expect(sources.reduce((n, [, code]) => n + (code.match(new RegExp(colour, "gi")) ?? []).length, 0), `${colour}`).toBe(1);
            expect(where(colour)).toEqual(["layouts/BasicLayout.astro"]);
        }
    });

    it("draws the boxes of /design with one rule", () => {
        expect(sources.find(([f]) => f === "pages/design.astro")![1].match(/1px solid var\(--card-border\);\s*border-radius/g)).toHaveLength(1);
    });

    it("stands every patch on that ground", () => {
        for (const page of ["dist/index.html", "dist/training/2022/index.html", "dist/design/index.html"]) {
            const patches = [...parseHTML(readFileSync(page, "utf8")).document.querySelectorAll(".patch, .finish")];
            expect(patches.length, page).toBeGreaterThan(0);
            expect(patches.filter((p) => !p.classList.contains("on-patch")), page).toEqual([]);
        }
    });
});

describe("the address a race's card opens", () => {
    it("is its own box on its year's training page, whatever day it is", () => {
        expect(raceHref(race({date: "2024-08-04", name: "A Ride"}))).toBe("/training/2024/#2024-08-04-a-ride");
        // every tour opens at its first leg's link, and a later leg's own link holds too unless New Year falls between
        for (const [event, year] of legPages(EVENTS)) {
            if (!event.date.startsWith(year)) continue;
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

    it("draws each finish in order with its facts in the order of a race card, then one card to every event", () => {
        const wanted = latestFinishes(DAY);
        expect(wanted.length).toBeGreaterThan(0);
        expect(cards.map((c) => [c.getAttribute("href"), ...[...c.querySelector(".words")!.children].map(text)]))
            .toEqual(wanted.map((f, i) => [f.href, f.name, f.distance, `Finished${f.time ? ` in ${f.time}` : ""} · ${f.date}`, `${f.country} · ${i + 1} of ${wanted.length}`]));
        expect(cards.filter((c) => c.querySelector(".card-place > .flag-line")).length, "the flag's line stands with its country").toBe(wanted.filter((f) => f.flag).length);
        const track = document.querySelector("#latest-finish")!;
        expect(text(track.lastElementChild)).toBe(`All ${eventCount()} events, on Training →`);
        expect(track.lastElementChild!.getAttribute("href")).toBe("/training/");
    });

    it("has the facts in the order its race card on a training page prints them", () => {
        for (const card of cards) {
            const [path, id] = card.getAttribute("href")!.split("#");
            const patch = parseHTML(readFileSync(`dist${path}index.html`, "utf8")).document.getElementById(id)!;
            const facts = `${text(card.querySelector(".card-far"))} · ${text(card.querySelector(".card-lead"))}`;
            expect(text(patch.querySelector(".patch-date")), id).toBe(facts);
        }
    });

    it("prints a booked race's facts in that order too, and its country last", () => {
        const booked = [...document.querySelectorAll('[data-deck="next-event"] a.ev')];
        const wanted = nextEvents(DAY);
        expect(booked.map((c) => text(c.querySelector(".card-far")))).toEqual(wanted.map((r) => kmText(r.km)));
        expect(booked.map((c) => [...c.children].map((e) => e.className.match(/ev-title|card-\w+/)?.[0]))).toEqual(wanted.map(() => ["ev-title", "card-far", "card-lead", "card-rest"]));
        expect(booked.map((c) => text(c.querySelector(".card-rest")).split(" · ")[0])).toEqual(wanted.map((r) => r.country));
    });

    it("shares with a booked card only classes a finish wears, or the day nothing is booked stops the deploy", () => {
        const shared = /<style is:global>([\s\S]*?)<\/style>/.exec(readFileSync("src/components/Deck.astro", "utf8"))![1];
        const names = new Set(parseRules(shared).flatMap((r) => r.selectors).map((s) => /^\.([\w-]+)/.exec(s.trim())?.[1]).filter(Boolean));
        expect([...names], "the deck's shared rules were not read").toContain("card-lead");
        const finishes = document.querySelector('[data-deck="latest-finish"]')!;
        expect([...names].filter((name) => !finishes.querySelector(`.${name}`))).toEqual([]);
    });

    it("lets no card of either row be dragged, or a mouse that slips in a press opens nothing", () => {
        const all = [...document.querySelectorAll(".deck .track > a, .deck .track > a img")];
        expect(all.length).toBeGreaterThan(cards.length);
        expect(all.filter((e) => e.getAttribute("draggable") !== "false").map((e) => e.outerHTML.slice(0, 120))).toEqual([]);
    });

    it("contains its cards' hidden text, which would widen the page from a card out of view", () => {
        expect(cards.every((c) => c.querySelector(".sr-only")), "no hidden text, so this holds nothing").toBe(true);
        const track = parseRules(pageCss()).filter((r) => r.selectors.some((s) => /^\.track(\[[^\]]*\])?$/.test(s)));
        expect(track.map((r) => decl(r.body, "position")).filter(Boolean)).toEqual(["relative"]);
    });
});
