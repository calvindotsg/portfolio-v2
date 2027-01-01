import {experimental_AstroContainer as AstroContainer} from "astro/container";
import {parseHTML} from "linkedom";
import {afterEach, describe, expect, it, vi} from "vitest";

import EventPatch from "../src/components/EventPatch.astro";
import {TRAINING} from "../src/content/training";
import {entriesOf, type RaceEvent} from "../src/lib/race";
import {eventBox} from "../src/lib/training-year";
import {pageCss, parseRules} from "./helpers/css";

/**
 * WHAT THIS SUITE IS FOR: the pages as a build on a later day draws them, in the two states today's build cannot
 * show: a tour under way, and no event booked. The nightly build tests the site before it deploys it, so a check that
 * only such a day turns red stops every deploy until that day is over.
 *
 * The races are made up, so these days do not move when he books another one.
 */
const NOW = "2027-04-21";
const race = (date: string, over: Partial<RaceEvent> = {}) =>
    ({date, name: `Race ${date}`, advertised_km: 100, sport: "cycling", country: "Singapore", ...over}) as RaceEvent;
const TOUR = race("2027-04-19", {name: "Long Tour", end_date: "2027-04-23"});

/** A page or a component on that day, with these races booked after the ones on record. */
async function draw(path: "../src/pages/design.astro" | "../src/components/NextEvent.astro", booked: RaceEvent[]) {
    vi.resetModules();
    vi.doMock("../src/lib/today", async (original) => ({...await original<object>(), BUILD_DATE: NOW}));
    vi.doMock("../src/data/races", async (original) => {
        const {EVENTS} = await original<{EVENTS: readonly RaceEvent[]}>();
        return {EVENTS: [...EVENTS.filter((event) => event.date < "2027"), ...booked]};
    });
    const {default: page} = path.endsWith("design.astro") ? await import("../src/pages/design.astro") : await import("../src/components/NextEvent.astro");
    const html = await (await AstroContainer.create()).renderToString(page);
    return parseHTML(html.includes("<body") ? html : `<html><body>${html}</body></html>`).document;
}

afterEach(() => {
    vi.doUnmock("../src/lib/today");
    vi.doUnmock("../src/data/races");
    vi.resetModules();
});

describe("a build on a day with a tour under way", () => {
    const words = (document: Document) => [...document.querySelectorAll("#design-patch .state .unearned .word")].map((word) => word.textContent);

    it("draws the sample of a booked race with one still to start", async () => {
        const said = words(await draw("../src/pages/design.astro", [TOUR, race("2027-06-01")]));
        expect(said).toContain("Booked");
        expect(said).not.toContain("Under way");
    });

    it("draws no such sample when the tour is all there is", async () => {
        const said = words(await draw("../src/pages/design.astro", [TOUR]));
        expect(said).not.toContain("Booked");
        expect(said).not.toContain("Under way");
    });
});

describe("a build with nothing booked", () => {
    it("wears no class without a rule in the home page's stylesheet", async () => {
        const block = await draw("../src/components/NextEvent.astro", []);
        expect(block.querySelector('.page-link[href="/training/"]'), "the empty block's way to the training page").toBeTruthy();
        const styled = new Set([...pageCss().matchAll(/\.((?:[\w-]|\\.)+)/g)].map((m) => m[1].replace(/\\(.)/g, "$1")));
        const worn = [...block.querySelectorAll("[class]")].flatMap((el) => [...el.classList]);
        expect(worn.length).toBeGreaterThan(3);
        expect(worn.filter((name) => !styled.has(name))).toEqual([]);
    });
});

describe("a race whose day is over", () => {
    const card = async (over: Partial<RaceEvent>) => {
        const box = eventBox(entriesOf([race("2027-04-20", over)])[0], NOW);
        const html = await (await AstroContainer.create()).renderToString(EventPatch, {props: {box}});
        return parseHTML(`<html><body>${html}</body></html>`).document.querySelector("[data-event]")!;
    };

    it("has no row to open until there is something behind it", async () => {
        const bare = await card({});
        expect(bare.classList.contains("patch"), "it is drawn as a finish").toBe(true);
        expect(bare.querySelector("details, summary, .press")).toBeNull();
    });

    it.each([
        ["a recording", {elapsed_time: "4:00:00", recordings: [{id: "1", metres: 100000, elapsed_time: "4:00:00"}]}],
        ["a results page", {official: {url: "https://example.com/results"}}],
    ] as [string, Partial<RaceEvent>][])("has the row with %s, and names the result", async (_, over) => {
        const row = (await card(over)).querySelector(".more > summary")!;
        expect(row.textContent).toContain(TRAINING.more_result);
        expect(row.parentElement!.querySelector(".facts a[href], .facts .account")).not.toBeNull();
    });
});

describe("a page with its scripts off", () => {
    it("hides a card's row only in a browser that can show what is behind it", () => {
        const sheet = pageCss("dist/training/index.html");
        const rules = parseRules(sheet).filter((r) => /scripting:\s*none/.test(r.at) && r.selectors.some((sel) => /\.more|\.photographed|\.dnf|\.patch/.test(sel)));
        expect(rules.length, "no rule for a page with no row").toBeGreaterThan(3);
        for (const r of rules) expect(r.at, r.selectors.join()).toMatch(/selector\(::details-content\)/);
    });
});
