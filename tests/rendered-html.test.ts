import {eventCount, nextEvents, raceHref} from "../src/lib/finishes";
import {readFileSync} from "node:fs";
import {experimental_AstroContainer as AstroContainer} from "astro/container";
import {parseHTML} from "linkedom";
import {beforeAll, describe, expect, it} from "vitest";

import EventPatch from "../src/components/EventPatch.astro";
import Index from "../src/pages/index.astro";
import {ABOUT_ME, CAREER, NEXT_EVENT, WELCOME, WORK, YEAR_SO_FAR} from "../src/content/home";
import {DESIGN_PAGE} from "../src/content/design";
import {NEXT_RACE} from "../src/content/races";
import {TRAINING} from "../src/content/training";
import {GOAL_YEAR, goalsOf} from "../src/data/goals";
import {LINKS, METADATA, NEW_TAB_NOTICE, THEME_TOGGLE} from "../src/content/site";
import {GOALS} from "../src/lib/goal";
import {nextRaceLine} from "../src/lib/projection";
import {entriesOf, raceAnchor, type RaceEvent} from "../src/lib/race";
import {eventBox, trainingYear} from "../src/lib/training-year";
import {decl, isStateful, pageCss, parseRules, structuralSelector} from "./helpers/css";
import {ICON_IDS, iconClass} from "../src/lib/icons";

let doc: Document;
let html: string;
/** Decoded, whitespace-normalised visible text — assert content against this, not raw HTML. */
let text: string;

beforeAll(async () => {
    const container = await AstroContainer.create();
    html = await container.renderToString(Index);
    doc = parseHTML(html).document as unknown as Document;

    // Re-parse the markup inside a real body so textContent is reliable
    // regardless of any leading non-element content in the rendered string.
    const wrapper = parseHTML("<html><body></body></html>").document;
    wrapper.body.innerHTML = html;
    text = (wrapper.body.textContent ?? "").replace(/\s+/g, " ");
});

/**
 * NO TOUR OF THREE LEGS IS ON RECORD, and none is booked, so the built pages cannot show that every
 * leg's address reaches its box. A card links to the first leg, and an old link may name any of them.
 */
describe("the addresses a tour's box answers to", () => {
    it.each([["finished", "2026-06-10"], ["booked", "2026-06-02"]])("are all of its legs', when it is %s", async (state, iso) => {
        const legs = ["2026-06-01", "2026-06-02", "2026-06-03"].map((date, i) => ({
            date, name: `Tour - ${i + 1}`, tour: "Tour", sport: "cycling", country: "Thailand",
            ...(state === "finished" || i === 0 ? {elapsed_time: "1:00:00", recordings: [{id: String(i), metres: 90000, elapsed_time: "1:00:00"}]} : {advertised_km: 90}),
        }) as RaceEvent);
        const box = eventBox(entriesOf(legs)[0], iso);
        expect(box.state).toBe(state);
        const {document} = parseHTML(`<html><body>${await (await AstroContainer.create()).renderToString(EventPatch, {props: {box}})}</body></html>`);
        for (const leg of legs) {
            const named = document.querySelectorAll(`[id="${raceAnchor(leg)}"]`);
            expect(named.length, raceAnchor(leg)).toBe(1);
            expect(named[0].closest("[data-event]")?.id).toBe(raceAnchor(legs[0]));
        }
    });

    it("are where the home card leads when the first leg is cancelled, in the year before the next", async () => {
        const leg = (date: string, name: string, over: Partial<RaceEvent> = {}) =>
            ({date, name, tour: "Tour", sport: "cycling", country: "Thailand", advertised_km: 90, ...over}) as RaceEvent;
        const events = [leg("2026-12-30", "Tour - 1", {outcome: "cancelled", sport: "running", country: "Malaysia"}), leg("2027-01-02", "Tour - 2"), leg("2027-01-03", "Tour - 3")];
        const [card] = nextEvents("2026-12-20", events);
        const [page, id] = raceHref(card.event).split("#");
        const box = trainingYear(Number(page.split("/")[2]), {iso: "2026-12-20", current: 2026, years: [2026, 2027], events})
            .months.flatMap((m) => m.events).find((b) => b.id === id);
        expect(box?.state, `${page}#${id}`).toBe("booked");
        expect([box?.lane, card.sport, card.country], "the box and the card tell the sport of a leg still on").toEqual(["ride", "cycling", "Thailand"]);
        const {document} = parseHTML(`<html><body>${await (await AstroContainer.create()).renderToString(EventPatch, {props: {box}})}</body></html>`);
        const said = (document.querySelector(`[id="${id}"]`)?.textContent ?? "").replace(/\s+/g, " ");
        expect(said, "the box and the card tell the same two legs").toContain("2 to 3 Jan 2027 · Thailand · 180.00 km");
        expect(said).toContain("Booked");
        expect([card.date, card.km, card.daysAway]).toEqual(["2 to 3 Jan 2027", 180, 13]);
        for (const e of events) expect(document.querySelectorAll(`[id="${raceAnchor(e)}"]`).length, e.name).toBe(1);
    });
});

/**
 * The accessible name of an anchor, resolved in the order accname-1.2 resolves it:
 * `aria-label` (step 2C) outranks the element's own content. The two agree on every
 * anchor of this page today — Chrome's own computation was diffed against this — but
 * the inverted order leaves a test that disagrees with a screen reader the moment an
 * aria-label and a naming span coexist and differ. The fixtures below pin BOTH
 * directions of that precedence, because a review panel showed the page's own anchors
 * cannot distinguish them: inverting these two branches left the suite green.
 *
 * There is deliberately no separate `.sr-only` branch. Name-from-content already
 * concatenates every non-hidden descendant's text, so this repo's naming span is
 * *included* by the content branch rather than needing one of its own — and a
 * dedicated branch would be actively wrong, since accname computes
 * `<a>visible <span class="sr-only">extra</span></a>` as "visible extra", not
 * "extra". Two branches is the accname-correct shape as well as the simpler one.
 */
const accessibleName = (a: Element): string =>
    a.getAttribute("aria-label")?.trim()
    || a.textContent?.trim().replace(/\s+/g, " ")
    || "";

/** Every destination in `d` reached by anchors that do not agree on its name. */
const destinationsWithSeveralNames = (d: Document): string[] => {
    const byHref = new Map<string, Set<string>>();
    for (const a of d.querySelectorAll("a[href]")) {
        const href = a.getAttribute("href")!;
        if (!byHref.has(href)) byHref.set(href, new Set());
        byHref.get(href)!.add(accessibleName(a));
    }
    return [...byHref.entries()]
        .filter(([, names]) => names.size > 1)
        .map(([href, names]) => `${href} is announced as ${[...names].map((n) => `"${n}"`).join(" and ")}`);
};

/** Every name in `d` worn by anchors that do not agree on where they go. */
const namesWithSeveralDestinations = (d: Document): string[] => {
    const byName = new Map<string, Set<string>>();
    for (const a of d.querySelectorAll("a[href]")) {
        const name = accessibleName(a);
        if (name === "") continue;
        if (!byName.has(name)) byName.set(name, new Set());
        byName.get(name)!.add(a.getAttribute("href")!);
    }
    return [...byName.entries()]
        .filter(([, hrefs]) => hrefs.size > 1)
        .map(([name, hrefs]) => `"${name}" navigates to ${[...hrefs].join(" and ")}`);
};

/**
 * A two-anchor document, for proving the two checkers above can actually fail.
 *
 * They are asserted against the rendered page, where they must find nothing — and
 * an assertion that finds nothing needs separate evidence that it CAN find
 * something, or it is indistinguishable from a checker that silently returns an
 * empty array. Both used to get that evidence from the page itself, which repeated
 * one Strava URL across three anchors; it now appears once, so a page-derived
 * non-vacuity guard would report the honest fact that the page no longer exercises
 * either rule, and go red for a reason unrelated to the rule being broken. Proving
 * it on a fixture keeps the rule policed for the next anchor that shares a href or
 * a name, without pretending today's page is the proof.
 */
type Anchor = {href: string, name: string, label?: string};

const twoAnchors = (a: Anchor, b: Anchor): Document => {
    const one = ({href, name, label}: Anchor) =>
        `<a href="${href}"${label === undefined ? "" : ` aria-label="${label}"`}><span class="sr-only">${name}</span></a>`;
    return parseHTML(`<html><body>${one(a)}${one(b)}</body></html>`).document as unknown as Document;
};

describe("document head", () => {
    it("renders the configured title", () => {
        expect(doc.querySelector("title")?.textContent).toBe(METADATA.title);
    });

    /*
     * The title and the JSON-LD below answer "what is his job" in the same document, and
     * they used to disagree: the schema read CAREER[0] while the title carried a typed
     * copy that had missed a promotion. This reads the RENDERED `<title>` against the two
     * facts it is built from, so re-typing it as a literal — the exact way the two came
     * apart — goes red rather than shipping a second, staler answer.
     *
     * Both halves are needed, and the name half is here because a reviewer deleted it: a
     * title of "Road Cyclist | Founding Business Systems Analyst" — no name at all — passed
     * a job-title-only version of this test with the whole suite green, as did emptying
     * FULL_NAME. The equivalent assertion on the built artifact lives in
     * tests/build-output.test.ts; this file renders in-process and never reads dist/.
     */
    it("serves the job title and the name that <title> is built from", () => {
        const title = doc.querySelector("title")?.textContent;
        expect(title).toContain(CAREER[0].job_name);
        expect(title).toContain(METADATA.full_name);
    });

    it("renders the meta description", () => {
        expect(doc.querySelector('meta[name="description"]')?.getAttribute("content")).toBe(METADATA.description);
    });

    it("carries Bing's ownership tag, without which Bing un-verifies the site", () => {
        expect(doc.querySelectorAll('meta[name="msvalidate.01"]').length).toBe(1);
        expect(doc.querySelector('meta[name="msvalidate.01"]')?.getAttribute("content")).toMatch(/^[0-9A-F]{32}$/);
    });

    it("renders a canonical link", () => {
        expect(doc.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBeTruthy();
    });
});

describe("JSON-LD structured data", () => {
    let schema: Record<string, any>;

    beforeAll(() => {
        const raw = doc.querySelector('script[type="application/ld+json"]')?.textContent;
        expect(raw, "a JSON-LD block must be present").toBeTruthy();
        schema = JSON.parse(raw!);
    });

    it("describes a Person with the configured name", () => {
        expect(schema["@type"]).toBe("Person");
        expect(schema.name).toBe(METADATA.full_name);
    });

    it("exposes sameAs as a flat list of the absolute LINKS URLs", () => {
        const absolute = LINKS.filter((l) => /^https?:\/\//.test(l.link)).map((l) => l.link);
        expect(absolute.length, "LINKS must contain at least one absolute URL").toBeGreaterThan(0);
        // Flat array of strings — not [[…]], and no site-relative paths.
        expect(schema.sameAs).toEqual(absolute);
        for (const entry of schema.sameAs) expect(entry).toMatch(/^https?:\/\//);
    });

    it("names the employer in worksFor, and the job title in jobTitle", () => {
        expect(schema.worksFor.name).toBe(CAREER[0].company);
        expect(schema.jobTitle).toBe(CAREER[0].job_name);
        expect(schema.worksFor.name).not.toBe(schema.jobTitle);
    });

    it("uses the https schema.org context", () => {
        expect(schema["@context"]).toBe("https://schema.org");
    });
});

describe("page content", () => {
    it("renders every welcome line", () => {
        for (const line of WELCOME.description) expect(text).toContain(line);
    });

    it("renders every about-me bullet", () => {
        for (const line of ABOUT_ME.description) expect(text).toContain(line);
    });

    /**
     * THE WORK BLOCK IS ONE ROLE IN FULL AND THE REST IN A LINE (C2). Today's role leads with its
     * bullets; every role before it is one sentence naming the job, the company and the dates,
     * so a 2023 role no longer weighs what today's does. Both halves are asserted, because
     * dropping either leaves the other green: the lead role's bullets are the only place its
     * description is printed, and every role must still link its company.
     */
    it("renders the current role with its bullets and every earlier role as a line", () => {
        const work = doc.querySelector("section.work");
        expect(work, "no Work block, so every assertion below would be vacuous").toBeTruthy();
        const workText = (work!.textContent ?? "").replace(/\s+/g, " ");
        const hrefs = [...work!.querySelectorAll("a")].map((a) => a.getAttribute("href"));
        CAREER.forEach((job, i) => {
            expect(workText).toContain(job.job_name);
            expect(workText).toContain(job.company);
            expect(workText).toContain(job.start_date);
            expect(hrefs, `${job.company} link`).toContain(job.company_url);
            if (i === 0) {
                for (const line of job.description) expect(workText).toContain(line);
            } else {
                expect(workText, `${job.job_name} carries its end date`).toContain(job.end_date);
            }
        });
    });

    /**
     * "NOW" HEADS THE CURRENT ROLE, with its start and "to today" in words. It wears no live dot:
     * the page's one moving moment is the 52-week chart's draw-in (design sign S40), so a pulsing
     * halo here is a second moment, and the signed mockup v12b draws none.
     */
    it("heads the current role with its start, and no live dot", () => {
        const sub = doc.querySelector(".work-now .work-sub");
        expect(sub, "no heading line on the current role").toBeTruthy();
        expect((sub!.textContent ?? "").replace(/\s+/g, " ").trim())
            .toBe(WORK.now_label.replace("{start}", CAREER[0].start_date));
        expect(sub!.querySelector(".pulse-dot"), "a pulsing dot here is a second moving moment on the home page").toBeNull();
    });

    /**
     * THE FOOTER IS THE DATELINE AND THE WAY TO /design. The template credit
     * and its heart went with the bento footer card (plan section 6.4); the /design link is what
     * keeps the page reachable in the link graph, so it is asserted by href as well as by label.
     */
    it("renders the footer: the dateline and the way to /design", () => {
        const foot = doc.querySelector(".home-foot");
        expect(foot, "no footer line").toBeTruthy();
        const link = foot!.querySelector('a[href="/design/"]');
        expect(link?.textContent?.trim()).toBe(DESIGN_PAGE.link_label);
        expect(foot!.querySelector("time"), "the dateline is a <time>").toBeTruthy();
    });

    /**
     * AN ICON SET THAT ASKS FOR A CREDIT GETS ONE, AND A SET THAT DOES NOT IS WHY THERE IS NONE. The
     * home footer carried a credits line while the brand icons were Font Awesome's (CC BY 4.0). They
     * are not now, so the line is gone, and this is what stops such a set coming back without it.
     *
     * The licence is read from the installed package, for every set the site draws from or declares.
     * A licence outside the list below, a new or an unknown one included, needs a link to its terms
     * on the home page.
     */
    it("credits every icon set whose licence asks for it", () => {
        const NO_VISIBLE_CREDIT = ["CC0-1.0", "Apache-2.0", "MIT", "ISC"];
        const declared = Object.keys(JSON.parse(readFileSync("package.json", "utf8")).dependencies)
            .filter((name) => name.startsWith("@iconify-json/")).map((name) => name.split("/")[1]);
        const drawn = ICON_IDS.map((id) => id.split(":")[0]);
        expect([...new Set(drawn)].sort(), "an icon set is declared and not used, or used and not declared")
            .toEqual([...declared].sort());
        for (const set of declared) {
            const {license} = JSON.parse(readFileSync(`node_modules/@iconify-json/${set}/info.json`, "utf8"));
            if (NO_VISIBLE_CREDIT.includes(license.spdx)) continue;
            expect(doc.querySelector(`a[href="${license.url}"]`),
                `${set} is ${license.spdx}, which may ask for a visible credit, and the home page has no link to ${license.url}`)
                .toBeTruthy();
        }
    });

    /**
     * THE YEAR BLOCK PRINTS EACH GOAL'S FRACTION AS "done / target unit", under a heading that
     * names the goal year. The figures are derived from the goal the cards read and never typed
     * here, because they are bot-driven and a literal would be a failed deploy the morning after
     * any ride. Composed phrases rather than bare numbers: a bare number is satisfied by any
     * digits anywhere on a page this dense in figures. A sport with no goal says so in words
     * rather than drawing an empty bar, so the swimming row is asserted too.
     */
    it("prints the year block's heading and each goal's fraction", () => {
        const block = doc.querySelector(".so-far");
        expect(block, "no year block, so every assertion below would be vacuous").toBeTruthy();
        const blockText = (block!.textContent ?? "").replace(/\s+/g, " ");
        expect(blockText).toContain(YEAR_SO_FAR.heading.replace("{year}", String(GOAL_YEAR)));
        expect(blockText).toContain(TRAINING.lanes.swim);
        const swimGoal = goalsOf(GOAL_YEAR).swimming;
        expect(blockText).toContain(swimGoal === undefined
            ? YEAR_SO_FAR.swim_none.replace("{year}", String(GOAL_YEAR)) : `/ ${swimGoal.total_goal} km`);
        for (const goal of GOALS) {
            const done = goal.raw_progress.toLocaleString("en-US", {minimumFractionDigits: 1, maximumFractionDigits: 1});
            expect(blockText, `${goal.goal_name} must print its fraction`)
                .toContain(`${done} / ${goal.total_goal.toLocaleString("en-US")} ${goal.measurable_unit}`);
        }
    });

    /**
     * THE NEXT EVENT DECK: ONE CARD PER BOOKED RACE, EACH CARD ITS OWN LINK TO ITS RACE.
     *
     * The signed mockup v12b draws every booked race as a card and the card as the link, so with a
     * race booked the block has no other link: a card's border and the arrow on its last word are its
     * signifier, and it opens the race's own box on its year's page (`raceAnchor`). With nothing booked the
     * deck is gone and a text link, "My training", is the block's way there. Either way the year
     * block's way to every week is a text link inside the block. The printed words are the
     * accessible name, so no aria-label may replace them.
     */
    it("gives each booked race a card to its box, or a link when none is, and the year block a link to the spine", () => {
        const booked = nextEvents();
        const cards = [...doc.querySelectorAll('[data-deck="next-event"] .track > a')];
        const toTraining = [...doc.querySelectorAll('[data-deck="next-event"] .page-link')];
        if (booked.length === 0) {
            expect(cards, "no cards with nothing booked").toHaveLength(0);
            expect(toTraining.length, "one link: the empty deck's way to the training page").toBe(1);
            expect(toTraining[0].getAttribute("href")).toBe("/training/");
            expect((toTraining[0].textContent ?? "").replace(/\s+/g, " ").trim()).toBe(TRAINING.heading);
            expect(toTraining[0].getAttribute("aria-label"), "an aria-label would REPLACE the visible words").toBeNull();
            expect(toTraining[0].closest('[data-deck="next-event"]'), "the link belongs to the next event block").toBeTruthy();
            expect(toTraining[0].classList.contains("text-link")).toBe(true);
        } else {
            expect(toTraining, "with a race booked the cards are the links").toHaveLength(0);
            expect(cards.map((a) => a.getAttribute("href")), "one card per booked race, soonest first, each to its own race")
                .toEqual(booked.map((r) => raceHref(r.event)));
            for (const card of cards) {
                expect(card.getAttribute("aria-label"), "an aria-label would REPLACE the visible words").toBeNull();
                expect(card.querySelector(".go[aria-hidden='true']"), "a card carries its arrow").toBeTruthy();
            }
        }

        const spine = doc.querySelector('.year a[href="/training/"]');
        expect(spine, "the year block must lead to the spine").toBeTruthy();
        expect((spine!.textContent ?? "").replace(/\s+/g, " ").trim()).toBe(YEAR_SO_FAR.link);
        expect(spine!.classList.contains("text-link"), "a link beside words is a text link").toBe(true);
        expect(spine!.getAttribute("aria-label")).toBeNull();
    });

    /**
     * EACH CARD PRINTS ITS PLACE IN THE DECK AND ITS COUNTDOWN, then the race's name and its date,
     * place and distance. Asserted against the same derivation the block used rather than against
     * a phrase written here: which races are booked is a function of the build day, and a literal
     * would be a bot-triggered failed deploy the morning after any race. The heading is the block's
     * name alone; the countdown belongs to each card.
     */
    it("prints each card's countdown, race and place under the block's own heading", () => {
        const heading = doc.querySelector('[data-deck="next-event"] h2');
        expect(heading, "the next event block must have its heading").toBeTruthy();
        expect((heading!.textContent ?? "").replace(/\s+/g, " ").trim()).toBe(NEXT_EVENT.heading);
        const booked = nextEvents();
        const cards = [...doc.querySelectorAll('[data-deck="next-event"] .track > a')];
        expect(cards).toHaveLength(booked.length);
        booked.forEach((r, i) => {
            const when = r.underWay ? NEXT_EVENT.under_way
                : r.daysAway === 0 ? NEXT_EVENT.today
                    : r.daysAway === 1 ? NEXT_EVENT.tomorrow
                        : NEXT_EVENT.in_days.replace("{days}", String(r.daysAway));
            const said = (cards[i].textContent ?? "").replace(/\s+/g, " ").trim();
            const place = NEXT_EVENT.position.replace("{n}", String(i + 1)).replace("{total}", String(booked.length));
            expect(said.toLowerCase(), `card ${i + 1} reads: ${said}`).toContain(`${when} \u00b7 ${r.date}`.toLowerCase());
            expect(said.endsWith(place), `card ${i + 1} reads: ${said}`).toBe(true);
            expect(said).toContain(r.name);
            expect(said).toContain(r.date);
            expect(said).toContain(r.country);
        });
        if (booked.length === 0) expect(text).toContain(NEXT_EVENT.none);
    });

    /**
     * Every branch of the countdown, asked of the component instead of the calendar.
     * Reading these off the built page would make the coverage depend on where in the
     * year the build happens — "under way" is true for nine days of it.
     */
    it("words the countdown for every state a year passes through", () => {
        const race = (daysAway: number, underWay = false) =>
            ({event: {date: "2026-06-01", name: "Fixture", advertised_km: 10, sport: "cycling" as const, country: "Nowhere"}, daysAway, underWay});

        expect(nextRaceLine(race(0), 0)).toBe("Next race is today");
        expect(nextRaceLine(race(1), 0)).toBe("Next race is tomorrow");
        expect(nextRaceLine(race(5), 0)).toBe("Next race in 5 days");
        expect(nextRaceLine(race(-3, true), 2), "under way outranks the day count").toBe("Race under way now");
        expect(nextRaceLine(null, 0)).toBe("No races booked");
        expect(nextRaceLine(null, 1), "not \"1 patches\"").toBe("1 patch earned");
        expect(nextRaceLine(null, 4)).toBe("4 patches earned");

        // THE FORTNIGHT BOUNDARY, pinned from both sides. 13 days is the last day count and
        // 14 is the first week count, which is what keeps the ladder from ever printing
        // "in 1 week" — a rung that reads worse than the nine days it would replace, and
        // the reason there is no singular string to print it with.
        expect(nextRaceLine(race(13), 0), "the last day count").toBe("Next race in 13 days");
        expect(nextRaceLine(race(14), 0), "the first week count, and never \"1 week\"").toBe("Next race in 2 weeks");

        // FLOORED, NOT ROUNDED, and the direction is the point: 61 days is 8w 5d, so
        // "in 8 weeks" says the race arrives sooner than it does and "in 9 weeks" would
        // promise a week of preparation that does not exist. Of the two ways to be wrong
        // by up to six days, this is the one that leaves the reader early.
        expect(nextRaceLine(race(61), 0), "8w 5d floors to 8, it does not round to 9").toBe("Next race in 8 weeks");
        expect(nextRaceLine(race(20), 0), "2w 6d floors to 2").toBe("Next race in 2 weeks");
        expect(nextRaceLine(race(21), 0)).toBe("Next race in 3 weeks");

        // No branch may leak a placeholder or count backwards, whatever the copy becomes.
        const every = [race(0), race(1), race(5), race(13), race(14), race(37), race(-9, true), null];
        for (const n of every) {
            for (const earned of [0, 1, 4]) {
                const line = nextRaceLine(n, earned);
                expect(line, "a line the card would print blank").not.toBe("");
                expect(line, `"${line}" leaks a placeholder`).not.toMatch(/\{[a-z]+}/);
                expect(line, `"${line}" counts backwards`).not.toMatch(/-\d/);
            }
        }
    });

    /**
     * EVERY LINK THIS PAGE DRAWS WITH AN ARROW IS MORE THAN A COLOUR: it is underlined, it carries its
     * arrow, and the arrow is painted in forced colours, where a mask would vanish.
     */
    it("draws each way on as an underlined link with its arrow, painted in forced colours too", () => {
        const links = [...doc.querySelectorAll('a.text-link[href="/training/"]')];
        expect(links.length, "the year block's link, and the empty Next event block's").toBe(nextEvents().length === 0 ? 2 : 1);
        const css = parseRules(pageCss());
        expect(css.some((r) => r.selectors.includes(".text-link") && !r.at && /underline/.test(decl(r.body, "text-decoration-line") ?? ""))).toBe(true);
        for (const link of links) {
            const arrow = link.querySelector(`span[class~="${iconClass(NEXT_RACE.icon)}"]`);
            expect(arrow?.getAttribute("aria-hidden")).toBe("true");
            const forced = css.filter((r) => (r.at ?? "").includes("forced-colors") && r.selectors.some((sel) => {
                try {
                    return arrow!.matches(structuralSelector(sel));
                } catch {
                    return false;
                }
            }));
            const last = (prop: string) => forced.map((r) => decl(r.body, prop)).filter(Boolean).at(-1);
            expect(last("forced-color-adjust")).toBe("none");
            expect(last("background-color")).toMatch(/linktext/i);
        }
    });

    /** A column flex container stretches its items, so a link with no width of its own navigates on blank space. */
    it("keeps a text link's box as wide as its words", () => {
        const SHRINK_WRAPS = ["start", "flex-start", "self-start", "baseline", "end", "flex-end", "center"];
        const shared = parseRules(pageCss()).filter((r) => r.selectors.some((sel) => /\.text-link\b/.test(sel)));
        expect(shared.length, "no .text-link rule — this assertion would be vacuous").toBeGreaterThan(0);
        const sharedOptsOut = shared.some((r) => {
            const align = decl(r.body, "align-self");
            return (align !== undefined && SHRINK_WRAPS.includes(align.trim()))
                || decl(r.body, "width") === "max-content"
                || decl(r.body, "width") === "fit-content";
        });
        expect(
            sharedOptsOut,
            "the text-link idiom must shrink-wrap. A treatment that tells a reader this is a link has "
            + "to be honest about WHERE the link is, and a column flex container stretches its items — "
            + "so without this a wearer advertises its words and navigates on blank space",
        ).toBe(true);
    });

    it("renders an anchor for every configured link", () => {
        const hrefs = [...doc.querySelectorAll("a")].map((a) => a.getAttribute("href"));
        for (const {link} of LINKS) expect(hrefs).toContain(link);
    });

    it("renders the portrait with explicit dimensions", () => {
        const img = doc.querySelector("main img");
        expect(img?.getAttribute("width")).toBeTruthy();
        expect(img?.getAttribute("height")).toBeTruthy();
        expect(img?.getAttribute("alt")).toBeTruthy();
    });

    // The portrait is the home page's largest contentful paint at a phone width and a desktop
    // width alike, so a lazy load or a normal fetch priority delays the page's main paint.
    it("fetches the portrait eagerly and at high priority, since it is the largest paint", () => {
        const img = doc.querySelector("main img");
        expect(img?.getAttribute("loading")).toBe("eager");
        expect(img?.getAttribute("fetchpriority")).toBe("high");
    });

    /**
     * EVERY ICON THIS PAGE DRAWS BESIDE WORDS IS DECORATIVE, and the set is read off the page
     * rather than listed, because C2 replaced the career and footer icons (and the goal cards'
     * glyphs) with different ones and a list would rot the same way again. What remains here is
     * the year block's arrow and the next event's sport mark, plus the plate's chevron and the
     * social row (the next test counts those against LINKS). The words beside each carry the
     * meaning, so a glyph that is not aria-hidden is announced as nothing or as its mask.
     */
    it("renders every icon on the page aria-hidden", () => {
        const icons = [...doc.querySelectorAll("main span")]
            .filter((el) => (el.getAttribute("class") ?? "").split(/\s+/).some((t) => /^i-/.test(t)));
        expect(icons.length, "no icon found, so this assertion would be vacuous").toBeGreaterThan(0);
        for (const el of icons) {
            expect(el.getAttribute("aria-hidden"), `${el.getAttribute("class")} must be decorative`).toBe("true");
        }
        const arrow = doc.querySelector(`.year-link span[class~="${iconClass(NEXT_RACE.icon)}"]`);
        expect(arrow, "the year link's arrow").toBeTruthy();
        if (nextEvents().length > 0) {
            const mark = doc.querySelector('[data-deck="next-event"] .ev-mark');
            expect(mark?.getAttribute("aria-hidden"), "the next event's sport mark is decorative beside its name").toBe("true");
        }
    });

    it("renders a decorative icon element for every configured icon", () => {
        const wanted = LINKS.map(({logo}) => iconClass(logo));
        // Count *references*, not distinct classes. This mattered acutely when
        // the Strava mark was used once in LINKS plus once per goal CTA, so the
        // references collapsed to fewer classes and asserting per class let
        // querySelector return the first copy while leaving the later elements, the
        // goal CTA icons, unchecked — deleting one outright kept the whole suite
        // green. Every reference is distinct now that those CTAs have gone, so the
        // two countings agree; the reference form is kept because it is the one
        // that stays correct when they do not.
        // Matched on class TOKENS, not on the whole attribute. The earlier
        // exact-string form silently forbade an icon span from carrying any
        // second utility, so giving the icons `shrink-0` — which is what keeps a
        // control from squeezing its icon — read as "every icon element has
        // disappeared" rather than as the one-token change it was.
        const els = [...doc.querySelectorAll("span")]
            .filter((s) => (s.getAttribute("class") ?? "").split(/\s+/).some((token) => wanted.includes(token)));
        expect(els.length, "one icon element per configured icon reference").toBe(wanted.length);
        for (const cls of wanted) {
            expect(doc.querySelector(`span[class~="${cls}"]`), `no element carries the icon class ${cls}`).toBeTruthy();
        }
        for (const el of els) {
            expect(el.getAttribute("aria-hidden"), `${el.getAttribute("class")} must be aria-hidden so the sr-only label remains the accessible name`).toBe("true");
        }
    });
});

describe("no client runtime", () => {
    it("sets data-theme from an inline script in <head>", () => {
        const inline = [...doc.querySelectorAll("script")].filter((s) => !s.getAttribute("src"));
        expect(inline.some((s) => (s.textContent ?? "").includes("dataset.theme"))).toBe(true);
    });

    it("renders no loader overlay", () => {
        expect(doc.querySelector(".loader")).toBeNull();
    });
});

describe("markup defects fixed by plan 004", () => {
    /**
     * EVERY LIST NAMES A CLASS THE STYLESHEET DEFINES. This guarded a typo (`text-sm-1`, a class
     * nothing emitted) that left a list unstyled with the markup looking right. The C2 lists
     * carry component-scoped classes, so the property is asserted as written: each `<ul>` has at
     * least one class token and every one of them is a selector in the shipped CSS.
     */
    it("styles every bullet list with a class the stylesheet actually defines", () => {
        const lists = [...doc.querySelectorAll("main ul")];
        expect(lists.length, "the work block renders <ul>s").toBeGreaterThan(0);
        const selectors = parseRules(pageCss()).flatMap((r) => r.selectors).join(" ");
        for (const ul of lists) {
            const tokens = (ul.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
            expect(tokens.length, "an unclassed list is styled by nothing").toBeGreaterThan(0);
            for (const t of tokens) {
                expect(selectors, `<ul class="${t}"> names a class the stylesheet does not define`)
                    .toMatch(new RegExp(`\\.${t}(?![\\w-])`));
            }
        }
    });

    it("labels every control from its own content, without an overriding aria-label", () => {
        // Widened from `button` to every control: after the interactive-nesting
        // fix only the theme toggle is a <button>, so a button-scoped query here
        // would silently drop every navigating control from this test's coverage.
        const buttons = [...doc.querySelectorAll("a[href], button")];
        expect(buttons.length, "the page renders icon controls").toBeGreaterThan(0);
        for (const button of buttons) {
            const srOnly = button.querySelector(".sr-only")?.textContent?.trim() ?? "";
            const ownText = button.textContent?.trim() ?? "";
            expect(srOnly || ownText, "every control needs an accessible name").not.toBe("");
            // Stated as a prohibition rather than as "if both are present they must
            // agree". aria-label wins outright over content, so on an element that
            // also carries an sr-only span the two can silently disagree and the
            // span becomes dead markup — which is exactly what happened on the
            // theme toggle, where an aria-label and a span said the same thing until
            // one of them would have been edited alone. Every control on this page
            // is now named by its content, so there is no case to reconcile and the
            // trap is removed instead of asserted around.
            expect(
                button.getAttribute("aria-label"),
                "controls on this page are named by their content; an aria-label would override it and go stale unnoticed",
            ).toBeNull();
        }
    });

    it("never emits a sizes attribute without a srcset to select from", () => {
        for (const img of [...doc.querySelectorAll("img")]) {
            if (img.hasAttribute("sizes")) {
                expect(img.hasAttribute("srcset"), "sizes is inert without srcset").toBe(true);
            }
        }
    });
});

describe("control semantics", () => {
    /**
     * The `a` content model, per the HTML Standard: "Transparent, but there must
     * be no interactive content descendant, `a` element descendant, or descendant
     * with the tabindex attribute specified."
     *
     * This selector covers the cases this site can plausibly grow — a nested
     * anchor, a stray tabindex, a future input or button inside a link — and it
     * walks every anchor on the page, so a partial fix still fails. It is NOT the
     * spec-complete list: the clause bars *any* `a` descendant (not only one with
     * an href) and interactive content includes conditional cases (`img[usemap]`,
     * `video`/`audio` without controls under some conditions) that are not here.
     * Broaden it if one of those ever becomes reachable.
     */
    const INTERACTIVE = "a, button, input, select, textarea, details, embed, iframe, label, audio[controls], video[controls], [tabindex]";

    it("nests no interactive content inside an anchor", () => {
        const offenders = [...doc.querySelectorAll("a")].flatMap((a) =>
            [...a.querySelectorAll(INTERACTIVE)].map(
                (child) => `<a href="${a.getAttribute("href")}"> contains <${child.tagName.toLowerCase()}>`,
            ));
        expect(offenders, "an anchor may not contain interactive content").toEqual([]);
    });

    it("puts the control surface on the navigating element itself", () => {
        // The converse guard: unwrapping the button but leaving the anchor
        // unstyled, or re-nesting a styled child inside it, both fail here.
        //
        // Counts anchors per href and requires EVERY one of them to be styled,
        // rather than deduplicating by URL and asserting `> 0`. That earlier form
        // let one styled social link vouch for both of the goal cards' calls to
        // action, which shared the Strava URL with it, and left them entirely
        // unguarded. Those CTAs have since gone and LINKS holds no duplicate URL,
        // so every count below is currently 1 — the per-href form is kept because
        // it is what stays correct the next time two entries agree.
        //
        // THE BOX THESE SIX WEAR IS THE QUIET GLYPH ONE NOW, not the plate. The plate is a
        // card's ONE action and these are six members of a set, so the change is the
        // vocabulary rather than this gate; what it asks is unchanged — the anchor that
        // navigates is itself the drawn control, and it does not wrap a second one.
        const hrefs = LINKS.map(({link}) => link);
        for (const href of new Set(hrefs)) {
            const anchors = [...doc.querySelectorAll(`a[href="${href}"]`)];
            expect(anchors.length, `${href} needs one anchor per source entry`)
                .toBe(hrefs.filter((h) => h === href).length);

            const controls = anchors.filter((a) => (a.getAttribute("class") ?? "").split(/\s+/).includes("chip-icon"));
            expect(controls.length, `every ${href} anchor must be a styled control, not a wrapper around one`)
                .toBe(anchors.length);

            for (const control of controls) {
                expect(control.querySelector(".chip-icon"), `${href} must not wrap a second styled control`).toBeNull();
            }
        }
    });

    /**
     * The naming mechanism is the whole reason the anchors' `aria-label`s were
     * removed: on one element `aria-label` would override the `sr-only` span that
     * this repo uses to name controls. So the sr-only text is now the sole
     * accessible name, and nothing above asserts what it actually SAYS — a
     * reworded span, or a reinstated aria-label, would change every announced
     * name with the suite still green.
     */
    it("names every control from its sr-only text, matching the content modules", () => {
        const named = [...doc.querySelectorAll("a.chip-icon")].map((a) => ({
            href: a.getAttribute("href"),
            name: a.querySelector(".sr-only")?.textContent?.trim(),
            label: a.getAttribute("aria-label"),
        }));

        expect(named.length, "one styled anchor per social link").toBe(LINKS.length);
        expect(named.every(({label}) => label === null), "an aria-label here would silently override the sr-only name").toBe(true);

        const expected = [
            // Verbatim: the template no longer decorates the name. The old
            // `${name} Profile` was itself the defect — it called a PDF a profile.
            ...LINKS.map(({name}) => name),
        ].sort();
        expect(named.map(({name}) => name).sort(), "announced names must come from `src/content/site.ts`").toEqual(expected);
    });

    /**
     * Name and destination are a bijection across the page's anchors: two anchors
     * going to one place must announce one name, and two anchors announcing one
     * name must go to one place. Neither half implies the other, which is why both
     * are asserted — grouping by href cannot see a name that has been pointed at a
     * second URL, and grouping by name cannot see a URL that has been given a
     * second name.
     *
     * There was a case on this page: one Strava URL under three anchors, announcing
     * "Strava Profile", "Follow my running on Strava" and "Follow my cycling on
     * Strava". Nothing was broken by that — SC 3.2.4 Consistent Identification is
     * scoped to a *set* of web pages and this site is a single page, and each name
     * did state its own purpose, so 2.4.4 and 2.4.9 were satisfied too. It was the
     * best practice that was missed: Understanding 2.4.4 ("a best practice for
     * links with the same destination to have consistent text"), Understanding
     * 2.4.9 (so the names still make sense in the flat links list a screen reader
     * can pull up), and GOV.UK's editorial rule ("if you have more than one link to
     * the same page, use identical link text or similar link text that conveys the
     * same meaning").
     *
     * That case is gone — two of those three anchors were the goal cards' calls to
     * action and the page keeps one Strava link — so these two now find nothing on
     * the rendered page BY CONSTRUCTION, and each is paired with a fixture that
     * proves it can still find something. The rules are kept rather than deleted
     * because the next anchor added beside an existing one revives both instantly,
     * and because the failure they describe is silent: a visitor gets a control
     * that lies about where it goes and no build notices.
     */
    it("gives anchors that share a destination the same accessible name", () => {
        // THE ONE PAIR HE SIGNED: the year's link and the finishes' last card both open /training/, and
        // each says in his words what the reader will find there. With no race booked, the next event block's
        // one link opens it too, by the page's own name. Named whole, so any other name fails.
        const names = ["Every year, week by week", ...(nextEvents().length > 0 ? [] : [TRAINING.heading]), `All ${eventCount()} events, on Training →`];
        const signed = `/training/ is announced as ${names.map((n) => `"${n}"`).join(" and ")}`;
        expect(
            destinationsWithSeveralNames(doc).filter((d) => d !== signed),
            "one destination, one name: a screen reader user pulling up the page's links list sees one entry per anchor, and several names for one URL read as several places",
        ).toEqual([]);
    });

    it("would notice one destination announced under two names", () => {
        const found = destinationsWithSeveralNames(twoAnchors(
            {href: "/same", name: "One name"},
            {href: "/same", name: "Another name"},
        ));
        expect(found, "the checker above must be able to fail").toHaveLength(1);
        expect(found[0]).toContain("/same");
    });

    /**
     * The two fixtures below pin the NAME RESOLUTION the checkers group by, which the
     * fixture above cannot: its anchors are named only by content, so it reads the same
     * under any branch order. A review panel inverted `accessibleName`'s precedence, and
     * separately deleted each branch, with the whole suite green — the page's own anchors
     * never exercise the aria-label branch because none of them carries one.
     *
     * Together they force the accname-1.2 order rather than merely describing it: an
     * aria-label that differs must be visible to the checker, and a naming span that
     * differs *underneath* an agreeing aria-label must not be, because the label wins
     * outright and no screen reader would read the span.
     */
    it("resolves an anchor's name from aria-label ahead of its content", () => {
        const found = destinationsWithSeveralNames(twoAnchors(
            {href: "/same", name: "Agreed", label: "One label"},
            {href: "/same", name: "Agreed", label: "Another label"},
        ));
        expect(found, "a differing aria-label is a differing name").toHaveLength(1);
    });

    it("ignores content when an aria-label overrides it", () => {
        const found = destinationsWithSeveralNames(twoAnchors(
            {href: "/same", name: "One span", label: "Agreed"},
            {href: "/same", name: "Another span", label: "Agreed"},
        ));
        expect(found, "an aria-label wins outright, so the spans underneath cannot diverge the name").toEqual([]);
    });

    it("gives anchors that share an accessible name the same destination", () => {
        expect(
            namesWithSeveralDestinations(doc),
            "one name, one destination: a name pointing at two URLs means the same control announces itself for two different places",
        ).toEqual([]);
    });

    it("would notice one name pointing at two destinations", () => {
        const found = namesWithSeveralDestinations(twoAnchors(
            {href: "/here", name: "Same name"},
            {href: "/there", name: "Same name"},
        ));
        expect(found, "the checker above must be able to fail").toHaveLength(1);
        expect(found[0]).toContain("Same name");
    });

    /**
     * The decision the two rules above no longer exercise, asserted directly: the
     * page reaches Strava from exactly ONE control. Three was the state that made
     * the naming rules bite, and re-adding a second link is a design change worth
     * noticing rather than something to discover from a diff.
     */
    it("links to Strava exactly once", () => {
        // The name is DERIVED from `LINKS`, not written here. An earlier version
        // hard-coded "Strava Profile", which made renaming the link in its sanctioned
        // single home red the deploy gate for a content edit that broke nothing — and
        // the failure message claimed the value came from `constants.ts`, as it was then,
        // when it did not.
        const configured = LINKS.filter(({link}) => link.includes("strava.com"));
        expect(configured, "`src/content/site.ts` declares exactly one Strava control").toHaveLength(1);

        const rendered = [...doc.querySelectorAll("a[href]")]
            .filter((a) => (a.getAttribute("href") ?? "").includes("strava.com"));
        expect(rendered.map((a) => accessibleName(a)), "one Strava control, named from `LINKS`")
            .toEqual(configured.map(({name}) => name));
    });

    it("keeps the theme toggle the page's only button, since it acts rather than navigates", () => {
        // A DECK'S TWO BUTTONS ARE THE OTHER IN-PAGE ACTION: they turn that deck one card at a
        // time, and Next event draws them only with more than one race booked. They act on the deck and
        // navigate nowhere, so they are buttons, and nothing else on the page may be one.
        const deck = [...doc.querySelectorAll(".deck button")];
        expect(deck.map((b) => b.getAttribute("aria-controls")), "each deck's buttons drive its own track")
            .toEqual([...(nextEvents().length > 1 ? ["next-event", "next-event"] : []), "latest-finish", "latest-finish"]);
        for (const b of deck) expect(b.getAttribute("type")).toBe("button");
        const buttons = [...doc.querySelectorAll("button")].filter((b) => !deck.includes(b));
        expect(buttons.map((b) => b.getAttribute("id")), "only the theme toggle and the deck perform an in-page action").toEqual(["theme-toggle"]);
        expect(buttons[0].getAttribute("type"), "a bare button would submit a form if one is ever added").toBe("button");
        expect(buttons[0].hasAttribute("href")).toBe(false);
        // The toggle wears the SAME icon box as the six destinations beside it — the quiet
        // glyph chip, on both this page and every page header. It used to wear a narrower
        // variant of its own, which is what made it the one control that was a different
        // size, and then a prop chose between two boxes for it; there is one box now and
        // this assertion is what stops a second variant being reintroduced for it.
        //
        // WHERE IT SITS IS A SEPARATE FACT AND IS ASSERTED SEPARATELY. It is no longer a
        // member of the strip — it is a preference, not a destination — and
        // tests/control-geometry.test.ts holds it out of that row by count. The drawing and
        // the placement failed together while both were "the row of controls", which is
        // exactly why they are two assertions now.
        expect((buttons[0].getAttribute("class") ?? "").split(/\s+/)).toContain("chip-icon");
    });

    it("names the theme toggle from `THEME_TOGGLE`, with one name for both states", () => {
        const toggle = doc.querySelector("#theme-toggle")!;
        const names = [...toggle.querySelectorAll(".sr-only")].map((s) => s.textContent?.trim());
        // Exactly one, not merely "includes the right one". A second name span is how
        // the changing-name pattern would start to grow back beside the pressed
        // state, which is the combination WAI-ARIA's guidance warns against.
        expect(names, "one state-independent name, from `THEME_TOGGLE`").toEqual([THEME_TOGGLE.name]);
    });

    /**
     * The toggle reports which theme is active, and this is the pair of attributes
     * that does it. Both halves of the assertion are failures that shipped:
     * `aria-live="polite"` sat here and could never fire — every descendant that
     * changes on activation is decorative and the one text node never changed — so
     * the button read as announcing while announcing nothing.
     */
    it("reports the theme toggle's state, and agrees with the theme the layout renders", () => {
        const toggle = doc.querySelector("#theme-toggle")!;
        expect(toggle.hasAttribute("aria-live"), "an inert live region misrepresents this button as announcing").toBe(false);

        const pressed = toggle.getAttribute("aria-pressed");
        expect(pressed, "the toggle must report whether the dark theme is on").not.toBeNull();

        // The server can only describe the theme it renders, because the pre-paint
        // script in BasicLayout runs before this button exists and the toggle's own
        // deferred script is what corrects the attribute afterwards. So the two
        // literals have to agree at render time, or the button ships asserting a
        // state the page contradicts — for however long it takes that script to run,
        // and permanently if it is ever removed.
        const rendered = doc.querySelector("html")?.getAttribute("data-theme");
        expect(["light", "dark"], "the layout must render a known theme").toContain(rendered);
        expect(pressed, `data-theme is "${rendered}", so aria-pressed must say so`).toBe(String(rendered === "dark"));
    });
});

/**
 * THE SILENCE IS A DECISION, so it needs a gate too.
 *
 * Six of this page's outbound links open a new tab and say nothing about it: the
 * intro card's social row. That is deliberate — the context change is conventional for
 * a social row, and six identical suffixes in a row is the noise technique G201's own
 * guidance warns about, making the list harder to scan by voice rather than easier.
 * `NEW_TAB_NOTICE` in `src/content/site.ts` carries the reasoning.
 *
 * Without this assertion the obvious "improvement" is to announce it everywhere, which
 * nothing else here would catch: every other test on this page is satisfied by MORE
 * hidden text, not less.
 */
describe("the new-tab warning is on the two links that earn it, and no others", () => {
    it("stays off the intro card's social row", () => {
        const intro = doc.querySelector(".who-links");
        expect(intro, "no social row, so the assertion below would be vacuous").toBeTruthy();

        const social = [...intro!.querySelectorAll("a")]
            .filter((a) => a.getAttribute("target") === "_blank");
        expect(
            social.length,
            "the social row must still hold the outbound social links this asserts silence about",
        ).toBe(LINKS.length);

        for (const a of social) {
            expect(
                a.textContent?.includes(NEW_TAB_NOTICE),
                `${a.getAttribute("href")} announces the new tab; the social row is deliberately silent — see NEW_TAB_NOTICE`,
            ).toBe(false);
        }
    });

    it("is on no link on this page, and every new-tab link is in the social row", () => {
        // The Now card's explainer, the one link that announced a new tab here, went with the
        // Now card (C2). The race's box is on its year's page and is asserted in
        // training-page.test.ts. So nothing here may announce it, and
        // the only links that open a tab are the social row's, whose silence is the decision above.
        const announcing = [...doc.querySelectorAll("a")]
            .filter((a) => a.textContent?.includes(NEW_TAB_NOTICE));
        expect(announcing.map((a) => a.getAttribute("href"))).toEqual([]);
        const outside = [...doc.querySelectorAll('a[target="_blank"]')]
            .filter((a) => !a.closest(".who-links"));
        expect(outside.map((a) => a.getAttribute("href")), "a new-tab link outside the social row would need the warning").toEqual([]);
    });
});

