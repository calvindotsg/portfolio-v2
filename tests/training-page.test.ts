import {experimental_AstroContainer as AstroContainer} from "astro/container";
import {existsSync, readFileSync} from "node:fs";
import {parseHTML} from "linkedom";
import {describe, expect, it} from "vitest";

import EventPatch from "../src/components/EventPatch.astro";
import TrainingCells from "../src/components/TrainingCells.astro";
import {PATCHES} from "../src/content/races";
import {TRAINING} from "../src/content/training";
import {GOAL_YEAR} from "../src/data/goals";
import {EVENTS} from "../src/data/races";
import {WEEKS} from "../src/data/weeks";
import {accountsOf, patchDistance} from "../src/lib/event-view";
import {PATCH_LOOKS} from "../src/data/patch-looks";
import {PALETTE, valueIn} from "../src/lib/palette";
import {entriesOf, raceAnchor, type RaceEvent} from "../src/lib/race";
import {describeYear, eventBox, LANES, trainingYear, TRAINING_YEARS, type Lane} from "../src/lib/training-year";
import type {TrainingWeek} from "../src/lib/training";
import {contrast} from "./helpers/contrast";
import {decl, pageCss, parseRules} from "./helpers/css";

/**
 * WHAT THIS SUITE IS FOR: the training pages, one for each year. The first half asks the model, with
 * its own small calendars, the questions a page looks right without: whose year a day belongs to, and
 * whether an event's kilometres were counted twice. The second half reads the built pages and holds
 * what they draw to that model on the page's own build date, so a figure that is right in the model and
 * never reaches an element is a failure.
 *
 * What only a browser can see (a bar with no width, the order on a phone) is `scripts/gate/browser.mjs`.
 */

const session = (id: string, day: string, km: number, sport_type = "Run") =>
    ({id, sport_type, start_local: day, metres: km * 1000, moving_seconds: 60, elapsed_seconds: 60});
const weeksOf = (sessions: Record<string, ReturnType<typeof session>[]>): ReadonlyMap<string, TrainingWeek> =>
    new Map(Object.entries(sessions).map(([key, list]) => [key, {sessions: list}]));
const race = (over: Partial<RaceEvent>): RaceEvent => ({
    date: "2026-03-01", name: "A Race", sport: "running", country: "Singapore", elapsed_time: "1:00:00",
    recordings: [{id: "1", metres: 10000, elapsed_time: "1:00:00"}], ...over,
} as RaceEvent);
const cell = (cells: readonly {lane: Lane, km?: string, eventKm?: string, eventWidth?: string, width: string}[], lane: Lane) =>
    cells.find((c) => c.lane === lane)!;
const at = {current: 2026, years: [2025, 2026, 2027]};

describe("what a search result says of each year's page", () => {
    it("names the year's two longest events, without their year or a name that holds a figure", () => {
        const events = [
            race({date: "2024-02-01", name: "Short One", recordings: [{id: "1", metres: 5000, elapsed_time: "1:00:00"}]}),
            race({date: "2024-03-01", name: "Long One 2024", recordings: [{id: "2", metres: 90000, elapsed_time: "1:00:00"}]}),
            race({date: "2024-01-01", name: "Middle One", recordings: [{id: "3", metres: 50000, elapsed_time: "1:00:00"}]}),
            race({date: "2024-04-01", name: "Longest 100", recordings: [{id: "4", metres: 100000, elapsed_time: "1:00:00"}]}),
        ];
        const weeks = weeksOf({"2024-W01": [session("1", "2024-01-01", 5)]});
        expect(describeYear(2024, false, {events, weeks})).toBe("Training for Middle One and Long One: my rides and runs, week by week, race by race.");
        expect(describeYear(2024, false, {events: [], weeks})).toBe("A year of my rides and runs, week by week, with how far I went.");
    });

    it("still reads as a sentence for a year with no session and no goal", () => {
        const none = {weeks: weeksOf({})};
        expect(describeYear(2035, false, {...none, events: [race({date: "2035-03-01", name: "A Race"})]}))
            .toBe("Training for A Race: my runs, week by week, race by race.");
        expect(describeYear(2035, false, {...none, events: []})).toBe("A year of my training, week by week, with how far I went.");
    });

    it("gives every page its own, with no figure in it, at a length a result shows", () => {
        const said = ["dist/training/index.html", ...TRAINING_YEARS.map((year) => `dist/training/${year}/index.html`)]
            .map((page) => parseHTML(readFileSync(page, "utf8")).document.querySelector('meta[name="description"]')!.getAttribute("content")!);
        expect(new Set(said).size, said.join("\n")).toBe(said.length);
        for (const line of said) {
            expect(line).not.toMatch(/[\d{}]/);
            expect(line.length, line).toBeGreaterThan(50);
            expect(line.length, line).toBeLessThanOrEqual(160);
        }
    });
});

describe("one year of training, from the sessions and the races", () => {
    // Monday 28 December 2026 to Sunday 3 January 2027 is one ISO week in two years
    const across = weeksOf({"2026-W53": [session("a", "2026-12-31", 10), session("b", "2027-01-01", 7)]});

    it("links to this week only on the page of the year it is in", () => {
        // in January, before the new goals are in, the page can still be last year's
        const on = (iso: string) => trainingYear(2026, {...at, iso, weeks: across, events: []}).thisWeek?.href;
        expect([on("2026-12-31"), on("2027-01-01"), on("2027-01-05")]).toEqual(["#w53", undefined, undefined]);
    });

    it("counts a session in the year of its own day, never of its week", () => {
        const old = trainingYear(2026, {...at, iso: "2026-12-31", weeks: across, events: []});
        const now = trainingYear(2027, {...at, current: 2027, iso: "2027-01-01", weeks: across, events: []});
        expect(old.totals.find((t) => t.lane === "run")!.km).toBe("10.0 km");
        expect(now.totals.find((t) => t.lane === "run")!.km).toBe("7.0 km");
        expect(cell(old.months[11].weeks.at(-1)!.cells, "run").km).toBe("10.0");
        expect(cell(now.months[0].weeks[0].cells, "run").km).toBe("7.0");
    });

    it("cuts This week at the year's own ends", () => {
        const now = trainingYear(2027, {...at, current: 2027, iso: "2027-01-01", weeks: across, events: []});
        expect(now.thisWeek).toEqual({href: "#w53", week: "W53 of 2026 · 1 to 3 Jan", words: "run 7.0 km"});
        const old = trainingYear(2026, {...at, iso: "2026-12-31", weeks: across, events: []});
        expect(old.thisWeek!.words).toBe("run 10.0 km");
    });

    it("splits a week between two months, so the months hold every day once", () => {
        const weeks = weeksOf({"2026-W31": [session("a", "2026-07-31", 5), session("b", "2026-08-01", 3)]});
        const {months} = trainingYear(2026, {...at, iso: "2026-08-10", weeks, events: []});
        expect(cell(months[6].cells, "run").km).toBe("5.0");
        expect(cell(months[7].cells, "run").km).toBe("3.0");
        expect(months[6].weeks.at(-1)!.label).toBe("W31 · 27 to 31 Jul");
        expect(months[7].weeks[0].label).toBe("W31 · 1 to 2 Aug");
    });

    it("draws an event inside its bar and never adds it", () => {
        const weeks = weeksOf({"2026-W09": [session("1", "2026-03-01", 10), session("2", "2026-02-28", 30)],
            "2026-W10": [session("3", "2026-03-03", 10)]});
        const {months, totals, striped} = trainingYear(2026, {...at, iso: "2026-04-01", weeks, events: [race({})]});
        expect(cell(months[2].cells, "run")).toMatchObject({km: "20.0", eventKm: "10.0", eventWidth: "50.0"});
        expect(totals.find((t) => t.lane === "run")!.km).toBe("50.0 km");
        expect(striped).toBe(true);
        const dnf = trainingYear(2026, {...at, iso: "2026-04-01", weeks, events: [race({outcome: "dnf"} as Partial<RaceEvent>)]});
        expect(cell(dnf.months[2].cells, "run").eventKm, "only a finished event is striped").toBeUndefined();
    });

    it("tells a day nothing was done from a day still to come", () => {
        const {months} = trainingYear(2026, {...at, iso: "2026-05-15", weeks: weeksOf({}), events: []});
        expect([months[4].ahead, months[5].ahead]).toEqual([false, true]);
        const weeks = months.flatMap((m) => m.weeks);
        expect(weeks.filter((w) => w.current)).toHaveLength(1);
        expect(weeks.find((w) => w.current)!.label).toBe("W20 · 11 to 17 May");
        expect(weeks.findIndex((w) => w.ahead)).toBe(weeks.findIndex((w) => w.current) + 1);
        const over = trainingYear(2025, {...at, iso: "2026-05-15", weeks: weeksOf({}), events: []});
        expect(over.months.some((m) => m.open || m.weeks.some((w) => w.current)), "a year that is over has no now").toBe(false);
        expect(over.thisWeek).toBeUndefined();
    });

    it("holds a year under way against the same day a year before, and a finished one against the whole of it", () => {
        const weeks = weeksOf({"2025-W10": [session("a", "2025-03-05", 20)], "2025-W40": [session("b", "2025-10-01", 80)],
            "2026-W10": [session("c", "2026-03-05", 50)]});
        const said = (year: number, current: number, iso: string) =>
            trainingYear(year, {...at, current, iso, weeks, events: []}).totals.find((t) => t.lane === "run")!.past!.sentence;
        expect(said(2026, 2026, "2026-06-01")).toBe("30.0 km ahead of 2025");
        expect(said(2026, 2026, "2026-11-01")).toBe("50.0 km behind 2025");
        expect(said(2026, 2027, "2027-06-01")).toBe("50.0 km less than in 2025");
    });

    it("keeps every event on the page of the year its address names, and a tour once", () => {
        for (const year of TRAINING_YEARS) {
            const boxes = trainingYear(year).months.flatMap((m) => m.events);
            const wanted = entriesOf(EVENTS).filter((e) => e.legs[0].date.startsWith(`${year}-`));
            expect(new Set(boxes.map((e) => e.id)), `${year}`).toEqual(new Set(wanted.map((e) => raceAnchor(e.legs[0]))));
            expect(boxes).toHaveLength(wanted.length);
        }
    });

    it("adds its months up to its year, for every sport and every year on record", () => {
        const metres = (year: number, lane: Lane) => [...WEEKS.values()].flatMap((w) => w.sessions)
            .filter((s) => s.start_local.startsWith(`${year}-`) && ({ride: /Ride/, run: /Run/, swim: /Swim/})[lane].test(s.sport_type))
            .reduce((sum, s) => sum + s.metres, 0);
        let trained = 0;
        for (const year of TRAINING_YEARS) for (const lane of LANES) {
            const {months} = trainingYear(year);
            const sum = months.reduce((n, m) => n + Number((cell(m.cells, lane).km ?? "0").replace(",", "")), 0);
            const held = metres(year, lane) / 1000;
            // each month prints a rounded-down tenth, so twelve of them may stand 1.2 km under the year
            expect(sum, `${year} ${lane}`).toBeLessThanOrEqual(held + 1e-6);
            expect(sum, `${year} ${lane}`).toBeGreaterThan(held - 1.2);
            if (held > 0) trained++;
        }
        expect(trained, "no year holds any training").toBeGreaterThan(3);
    });
});

const read = (p: string) => readFileSync(p, "utf8");
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DAY = /<meta name="build-date" content="(\d{4}-\d{2}-\d{2})"/.exec(read("dist/training/index.html"))![1];
const text = (el: Element | null | undefined) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const docOf = (page: string) => parseHTML(read(page)).document;

/** 0.1 km beside a 250 km month is 0.0 percent of it: the page printed the figure over an empty channel. */
describe("a bar too short for its scale", () => {
    it("still has a bar to see, and a week with nothing done has none", async () => {
        const weeks = weeksOf({"2026-W10": [session("a", "2026-03-02", 0.1), session("b", "2026-03-10", 250)]});
        const all = trainingYear(2026, {...at, iso: "2026-04-01", weeks, events: []}).months[2].weeks.map((w) => w.cells.find((c) => c.lane === "run")!);
        const cells = [all.find((c) => c.km === "0.1")!, all.find((c) => !c.km)!];
        expect(cells.map((c) => c.width), "both round to nothing").toEqual(["0.0", "0.0"]);
        const html = await (await AstroContainer.create()).renderToString(TrainingCells, {props: {cells, spare: []}});
        const fills = [...parseHTML(`<html><body>${html}</body></html>`).document.querySelectorAll(".fill")];
        expect(fills.map((f) => f.classList.contains("some"))).toEqual([true, false]);
        const rule = parseRules(pageCss("dist/training/index.html")).find((r) => r.selectors.some((s) => s.startsWith(".some")));
        expect(parseFloat(decl(rule?.body ?? "", "min-width") ?? "0")).toBeGreaterThanOrEqual(1);
    });
});

describe("a finished event before its recording is stored", () => {
    const pending = race({date: "2026-03-02", advertised_km: 10, recordings: [], elapsed_time: undefined});
    const recorded = race({});
    const tour = [recorded, pending].map((leg) => ({...leg, tour: "Tour"}));
    it.each([
        {what: "no recording", events: [pending], noRow: true, noLink: true},
        {what: "a recording", events: [recorded], noRow: false, noLink: false},
        {what: "one recorded leg", events: tour, noRow: true, noLink: false},
    ])("declares only the missing parts with $what", async ({events, noRow, noLink}) => {
        const box = eventBox(entriesOf(events)[0], "2026-03-03");
        expect(box.state).toBe("finished");
        const html = await (await AstroContainer.create()).renderToString(EventPatch, {props: {box}});
        const card = parseHTML(html).document.querySelector("article.patch")!;
        const none = card.getAttribute("data-none")?.split(" ") ?? [];
        expect(none.includes("recorded")).toBe(noRow);
        expect(none.includes("strava")).toBe(noLink);
    });
});

describe("the training pages as they ship", () => {
    it("builds one page and one markdown twin for each year, and this year at /training/ too", () => {
        for (const year of TRAINING_YEARS) for (const file of [`${year}/index.html`, `${year}.md`]) expect(existsSync(`dist/training/${file}`), file).toBe(true);
        const here = text(docOf("dist/training/index.html").querySelector('.year-nav [aria-current="page"]'));
        expect(here).toBe(`${GOAL_YEAR}${TRAINING.nav_this_year}`);
    });

    it.each(TRAINING_YEARS.map((y) => [y]))("draws every figure of %i from the model", (year) => {
        const doc = docOf(`dist/training/${year}/index.html`);
        const model = trainingYear(year, {iso: DAY});
        const months = [...doc.querySelectorAll("details.month")];
        expect(months.map((m) => text(m.querySelector("h3")))).toEqual(model.months.map((m) => m.name));
        months.forEach((el, i) => {
            const month = model.months[i];
            const rows = [el.querySelector("summary")!, ...el.querySelectorAll(".week")];
            const wanted = [month, ...month.weeks];
            expect(rows.length, `${month.id}: its weeks`).toBe(wanted.length);
            rows.forEach((row, r) => {
                const drawn = [...row.querySelectorAll(".cell")];
                const ahead = [...row.querySelectorAll(".to-come")].map(text);
                expect(ahead, `${month.id} row ${r}: a time still to come says so once`).toEqual(wanted[r].ahead ? [TRAINING.ahead_label] : []);
                expect(drawn.map((c) => c.getAttribute("data-lane"))).toEqual(wanted[r].ahead ? [] : model.lanes.map((l) => l.lane));
                drawn.forEach((c, k) => {
                    const want = cell(wanted[r].cells, model.lanes[k].lane);
                    expect(c.querySelector(".fill")?.getAttribute("style"), `${month.id} row ${r} ${want.lane}`).toBe(`width:${want.width}%`);
                    expect(text(c.querySelector(".value"))).toContain(want.km ?? `– ${TRAINING.none}`);
                });
            });
            expect(el.hasAttribute("open"), `${month.id}: open`).toBe(month.open);
        });
        for (const {lane, km, goal, bar} of model.totals) {
            const total = text(doc.querySelector(`.total[data-lane="${lane}"]`));
            expect(total).toContain(km ?? goal ?? TRAINING.none_in.replace("{year}", String(year)));
            if (bar) expect(total).toContain(bar.line);
        }
    });

    it.each(TRAINING_YEARS.map((y) => [y]))("gives every event of %i its box, and its state in words", (year) => {
        const doc = docOf(`dist/training/${year}/index.html`);
        const word = {finished: PATCHES.finished_name, booked: PATCHES.booked_label, dnf: PATCHES.dnf_line, cancelled: PATCHES.cancelled_label};
        const boxes = trainingYear(year, {iso: DAY}).months.flatMap((m) => m.events);
        expect([...doc.querySelectorAll("[data-event]")].map((e) => e.id)).toEqual(boxes.map((b) => b.id));
        for (const {entry, id, state, underWay, lane} of boxes) {
            const box = doc.getElementById(id)!;
            expect(box.getAttribute("data-event"), id).toBe(lane);
            expect(box.classList.contains("patch"), `${id} is ${state}`).toBe(state === "finished");
            const name = box.querySelector("h4")!;
            expect(text(name), `${id} is a heading under its month`).not.toBe("");
            expect(box.getAttribute("aria-labelledby")?.split(" ")[0], `${id} is named by its heading`).toBe(name.id);
            expect(text(box.querySelector(".word, .patch-date b"))).toBe(underWay ? TRAINING.tag_under_way : word[state]);
            for (const leg of entry.legs) expect(doc.getElementById(raceAnchor(leg))?.closest("[data-event]"), "a leg's own address lands on its tour").toBe(box);
            if (state !== "finished" && state !== "dnf") continue;
            for (const a of accountsOf(entry)) expect(text(box.querySelector(".accounts"))).toContain(`${a.distance}${a.clock ?? ""}`);
        }
    });

    it("says the organiser's distance as a row of the ledger, in the format of the recorded one, and never in a sentence", () => {
        let told = 0;
        for (const year of TRAINING_YEARS) for (const {id, drawn: entry, state} of trainingYear(year, {iso: DAY}).months.flatMap((m) => m.events)) {
            if (state !== "finished" && state !== "dnf") continue;
            const rows = accountsOf(entry).filter((a) => a.source !== PATCHES.recorded_row);
            expect(rows.length, `${id}: whose distance`).toBe(PATCH_LOOKS[id]?.distance_source !== undefined || rows[0]?.source === PATCHES.official_row ? 1 : 0);
            for (const row of accountsOf(entry)) expect(row.distance, id).toMatch(/^[\d,]+(\.(?!00)\d\d)? km$/);
            if (rows[0]?.source !== PATCHES.event_row) continue;
            told++;
            expect(rows[0].clock, `${id}: a time the organiser never gave`).toBeUndefined();
            const first = docOf(`dist/training/${year}/index.html`).getElementById(id)!.querySelector(".account")!;
            expect(text(first)).toBe(`${PATCHES.event_row}${rows[0].distance}`);
        }
        expect(told, "no event has one left to look at").toBeGreaterThan(0);
    });

    it("opens a race he did not finish from one row, like a patch, and still says so", () => {
        const dnfs = TRAINING_YEARS.flatMap((year) => trainingYear(year, {iso: DAY}).months.flatMap((m) => m.events)
            .filter((b) => b.state === "dnf").map((b) => ({...b, box: docOf(`dist/training/${year}/index.html`).getElementById(b.id)!})));
        expect(dnfs.length, "no DNF is left to look at").toBeGreaterThan(0);
        for (const {box, id, entry} of dnfs) {
            expect(box.classList.contains("patch"), `${id} is dressed as a finish`).toBe(false);
            expect(text(box.querySelector(".word")), id).toBe(PATCHES.dnf_line);
            expect(box.querySelectorAll("details"), `${id}: one row, and nothing closed inside it`).toHaveLength(1);
            const [more] = box.querySelectorAll("details.more");
            for (const part of [".accounts", ".strip-at", "a[href]"]) expect(more.querySelector(part), `${id} ${part}`).not.toBeNull();
            const row = text(more.querySelector("summary")).toLowerCase();
            for (const [held, there] of [[TRAINING.more_result, ".accounts"], [TRAINING.more_speed, ".strip-at"], [TRAINING.more_parts, ".parts-at"]]) {
                expect(row.includes(held), `${id}: the row and "${held}"`).toBe(more.querySelector(there) !== null);
            }
            const went = accountsOf(entry).find((a) => a.source === PATCHES.recorded_row)!;
            expect(text(box.querySelector(".went")).replaceAll("\u00a0", " ")).toContain(`${went.source} ${went.distance}`);
        }
    });

    // Read off the page alone: the first leg may be cancelled, so its date says nothing about where the box stands.
    it.each(TRAINING_YEARS.map((y) => [y]))("stands every event of %i under the month its own box prints", (year) => {
        const doc = docOf(`dist/training/${year}/index.html`);
        let month = "";
        let boxes = 0;
        for (const el of doc.querySelectorAll("details.month, [data-event]")) {
            if (el.classList.contains("month")) {
                month = el.id;
                continue;
            }
            const printed = text(el.querySelector(".patch-date, .unearned-meta"));
            // the first month named, whether or not the first day carries its own
            const [, name] = /\d ([A-Z][a-z]{2})\b/.exec(printed) ?? [];
            const [, began] = /\b(\d{4})\b/.exec(printed) ?? [];
            // a box whose first day is in a later year stays on the page its address names
            const wanted = Number(began) === year
                ? `${year}-${String(MONTHS.indexOf(name?.toLowerCase()) + 1).padStart(2, "0")}` : el.id.slice(0, 7);
            expect(month, `${el.id} prints "${printed}"`).toBe(wanted);
            boxes++;
        }
        // a year may rightly draw none: a tour that began the year before stays on that year's page
        const due = entriesOf(EVENTS).filter((e) => e.legs[0].date.startsWith(`${year}-`)).length;
        expect(boxes, `boxes drawn on ${year}'s page`).toBe(due);
    });

    it("works with no script: each month opens by itself, and one sport is chosen on a phone", () => {
        for (const year of TRAINING_YEARS) {
            const doc = docOf(`dist/training/${year}/index.html`);
            const {lanes, opens} = trainingYear(year, {iso: DAY});
            const radios = [...doc.querySelectorAll('fieldset.sports input[type="radio"][name="sport"]')];
            // a year with one sport in it has nothing to choose
            expect(radios.map((r) => r.getAttribute("value"))).toEqual(lanes.length === 1 ? [] : [...LANES]);
            expect(radios.filter((r) => r.hasAttribute("checked")).map((r) => r.getAttribute("value"))).toEqual(lanes.length === 1 ? [] : [opens]);
            for (const r of radios) expect(text(doc.querySelector(`label[for="${r.id}"]`))).not.toBe("");
            expect(doc.querySelector("[data-scrub][role=slider]"), "a slider is offered only once its script runs").toBeNull();
        }
    });

    it("writes each year's months and events into its markdown", () => {
        for (const year of TRAINING_YEARS) {
            const md = read(`dist/training/${year}.md`);
            const {months} = trainingYear(year, {iso: DAY});
            for (const m of months) {
                expect(md).toContain(`## ${m.name}: `);
                for (const e of m.events) expect(md).toContain(`**${e.entry.name}**`);
                for (const c of m.cells) if (c.km) expect(md).toContain(`${c.name} ${c.km} km`);
            }
            expect(md).not.toMatch(/undefined|NaN|\{[a-z]+\}/);
        }
        expect(read("dist/training.md")).toBe(read(`dist/training/${GOAL_YEAR}.md`));
    });

    it("draws each sport's bar at 3:1 on its page, in both themes", () => {
        const colour = (token: string, theme: "light" | "dark") => valueIn(PALETTE.find((t) => t.token === token)!, theme);
        for (const theme of ["light", "dark"] as const) for (const lane of LANES) {
            const ratio = contrast(colour(`--chart-${lane}`, theme), colour("--background", theme));
            expect(ratio, `${theme} ${lane}: ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(3);
        }
    });
});
