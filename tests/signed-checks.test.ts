import {existsSync, globSync, readFileSync} from "node:fs";
import {parseHTML} from "linkedom";
import {describe, expect, it} from "vitest";

import {EVENTS} from "../src/data/races";
import {raceAnchor, recordingsOf, type RaceEvent} from "../src/lib/race";
import {decl, pageCss, parseRules} from "./helpers/css";

/**
 * WHAT THIS SUITE IS FOR: four rules that hold on every page at once, so that a page built later
 * cannot break one the owner has already ruled on. Three are his, of 27 December 2026: a race's card
 * carries the links its record holds, one kind of list has one layout, and an activity mark is level
 * with the middle of its title. The fourth is that no page links to an address the site does not serve.
 *
 * Each rule is a function over a page, run first on a page with the fault in it. A check that has
 * never been seen to fail is not known to check anything.
 */

const read = (p: string) => readFileSync(p, "utf8");
const pages = globSync("dist/**/*.html").sort();
const docOf = (html: string) => parseHTML(html).document;
type Doc = ReturnType<typeof docOf>;

const STRAVA = "https://www.strava.com/activities/";

/** What a race's own record says its card must link to: the results sheet, then each recording. */
const linksOf = (event: RaceEvent): string[] =>
    [event.official?.url, ...recordingsOf(event).map((r) => STRAVA + r.id)].filter((x): x is string => x !== undefined);

function linkFaults(doc: Doc, events: readonly RaceEvent[]): string[] {
    const legsOf = (event: RaceEvent) => event.tour === undefined ? [event] : events.filter((e) => e.tour === event.tour);
    return events.flatMap((event) => {
        const own = doc.getElementById(raceAnchor(event));
        if (!own) return [];
        // on a training page a tour is one box, which holds every leg's links
        const box = own.closest("[data-event]");
        const card = box ?? own;
        const drawn = [...card.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")).filter((h) => /^https?:/.test(h ?? ""));
        const held = box ? legsOf(event).flatMap(linksOf) : linksOf(event);
        return JSON.stringify(drawn) === JSON.stringify(held) ? [] : [`${raceAnchor(event)}: draws ${drawn.join(" ")}, its record holds ${held.join(" ")}`];
    });
}

/**
 * The list of links or parts inside each race's card, as the classes that lay it out. `inner` marks a
 * part of one day of a tour, a row under its day, so it is a place in the list and not a second layout.
 */
const listForms = (doc: Doc): string[] => [...new Set(EVENTS.flatMap((e) => [...doc.getElementById(raceAnchor(e))?.querySelectorAll("ul, ol") ?? []])
    .filter((l) => l.querySelector(`a[href^="${STRAVA}"]`))
    .map((l) => `${l.tagName}.${[...l.classList].sort().join(".")} > ${[...new Set([...l.children].map((c) => `${c.tagName}.${[...c.classList].filter((k) => k !== "inner").sort().join(".")}`))].join(" + ")}`))];

/** An activity mark beside a title sits in the one shared title, whose rule centres the two. */
function markFaults(doc: Doc, css: string): string[] {
    const rules = parseRules(css).filter((r) => r.selectors.some((s) => /\.ev-(title|mark)\b/.test(s)));
    const on = (cls: string, prop: string) => rules.filter((r) => r.selectors.some((s) => s.replace(/\[data-astro[^\]]*\]/g, "").endsWith(cls)))
        .map((r) => decl(r.body, prop)).filter((v) => v !== undefined);
    const faults: string[] = [];
    const cards = [...doc.querySelectorAll(".deck .track > a")].filter((c) => c.querySelector(".go"));
    for (const card of cards) {
        const mark = card.querySelector("[data-sport]");
        if (!mark?.parentElement?.classList.contains("ev-title")) faults.push(`${card.getAttribute("href")}: its mark is not in the shared title`);
    }
    if (cards.length > 0) {
        if (on(".ev-title", "align-items").join() !== "center") faults.push(`the title aligns its mark "${on(".ev-title", "align-items").join()}"`);
        for (const prop of ["align-self", "position", "top", "margin-top", "margin-bottom", "transform"]) {
            for (const value of on(".ev-mark", prop)) faults.push(`the mark is moved off the middle by ${prop}: ${value}`);
        }
    }
    return faults;
}

/** Each link into this site that no built file answers, or whose fragment names nothing there. */
function deadLinks(page: string, doc: Doc, root = "dist"): string[] {
    return [...doc.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")!).filter((h) => h.startsWith("/") || h.startsWith("#")).filter((href) => {
        const url = new URL(href, "https://calvin.sg/");
        const file = href.startsWith("#") ? page
            : [`${root}${url.pathname}`, `${root}${url.pathname.replace(/\/$/, "")}/index.html`].find((f) => existsSync(f) && !f.endsWith("/"));
        if (file === undefined) return true;
        const id = decodeURIComponent(url.hash.slice(1));
        return id !== "" && file.endsWith(".html") && !(file === page ? doc : target(file)).getElementById(id);
    });
}

const parsed = new Map<string, Doc>();
const target = (file: string): Doc => {
    if (!parsed.has(file)) parsed.set(file, docOf(read(file)));
    return parsed.get(file)!;
};

const WALL = "dist/patches/index.html";

describe("a race's card carries the links its record holds, results first", () => {
    it("fails a card that lost one, or has them in the other order", () => {
        const two = EVENTS.find((e) => e.official?.url !== undefined && recordingsOf(e).length > 0)!;
        const [first, second] = linksOf(two);
        const lost = docOf(read(WALL));
        lost.querySelector(`a[href="${second}"]`)!.remove();
        expect(linkFaults(lost, EVENTS)).toHaveLength(1);
        const turned = docOf(read(WALL));
        const list = turned.querySelector(`a[href="${first}"]`)!.closest("ul")!;
        list.append(list.firstElementChild!);
        expect(linkFaults(turned, EVENTS)).toHaveLength(1);
    });

    it("holds on every page that draws a race", () => {
        const drawn = pages.filter((p) => EVENTS.some((e) => target(p).getElementById(raceAnchor(e))));
        expect(drawn.length, "no page draws a race, so this would check nothing").toBeGreaterThan(0);
        for (const p of drawn) expect(linkFaults(target(p), EVENTS), p).toEqual([]);
    });
});

describe("one kind of list has one layout", () => {
    it("fails a page that lays one race's list out another way", () => {
        const doc = docOf(read(WALL));
        doc.querySelector(`a[href^="${STRAVA}"]`)!.closest("ul")!.classList.add("two-columns");
        expect(listForms(doc).length).toBeGreaterThan(1);
    });

    it("holds across the whole site", () => {
        // the wall's bibs are the older drawing of the same races, and go when the wall does
        for (const kind of [(p: string) => p.startsWith("dist/training/"), (p: string) => p.startsWith("dist/patches/")]) {
            const forms = new Set(pages.filter(kind).flatMap((p) => listForms(target(p))));
            expect([...forms], "a race's list is laid out in more than one way").toHaveLength(1);
        }
    });
});

describe("an activity mark is level with the middle of its title", () => {
    const home = "dist/index.html";
    it("fails a mark put level with the first line, or drawn outside the shared title", () => {
        const css = pageCss(home);
        const doc = target(home);
        const moved = css.replace(/(\.ev-title[^{]*\{[^}]*align-items:\s*)center/, "$1flex-start");
        expect(moved).not.toBe(css);
        expect(markFaults(doc, moved)).toHaveLength(1);
        expect(markFaults(doc, `${css}.ev-mark{position:relative;top:.05rem}`)).toHaveLength(2);
        const own = docOf(read(home));
        own.querySelector(".ev-mark")!.parentElement!.classList.remove("ev-title");
        expect(markFaults(own, css)).toHaveLength(1);
    });

    it("holds on every page", () => {
        for (const p of pages) expect(markFaults(target(p), pageCss(p)), p).toEqual([]);
    });
});

describe("no page links to an address the site does not serve", () => {
    it("fails a link to a page that was not built, and one to an id that is not there", () => {
        const doc = docOf('<html><body><a href="/training/1999/#a-race">x</a><a href="/patches/#no-such-race">y</a><a href="/patches/">z</a></body></html>');
        expect(deadLinks("dist/made-up.html", doc)).toEqual(["/training/1999/#a-race", "/patches/#no-such-race"]);
    });

    it("holds on every page", () => {
        for (const p of pages) expect(deadLinks(p, target(p)), p).toEqual([]);
    });
});
