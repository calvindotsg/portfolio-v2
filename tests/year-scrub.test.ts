import {readFileSync} from "node:fs";
import {parseHTML} from "linkedom";
import {describe, expect, it} from "vitest";

import {YEAR_SCRUB} from "../src/content/home";
import {PATCHES} from "../src/content/races";
import {kmFromMetres} from "../src/lib/race";
import {scrubOpening, scrubWeeks, weekSpan} from "../src/lib/season";

/**
 * WHAT THIS SUITE IS FOR: the home page's 52-week chart as it ships, read out of `dist/`.
 *
 * The chart's control is a fieldset of radios, and everything a reader sees is CSS drawing
 * which one is checked. So the facts worth holding are in the markup: that there are 52 weeks
 * in order, that the page opens on the latest week with training, that each radio's name is its
 * week's readout, that a race mark is filled only for a finish, and that a step chip with
 * nowhere to go is not drawn. Each is checked against `scrubWeeks`, the module the component
 * reads, with the page's own build date, so the page and the module must agree.
 *
 * IT READS THE PAGE'S OWN `<meta name="build-date">`, for the reason `tests/patch-wall.test.ts`
 * records: a page built yesterday compared against today's calendar is a red suite on correct code.
 */

const read = (p: string) => readFileSync(p, "utf8");
const PAGE = "dist/index.html";
const text = (el: Element | null | undefined) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();

const buildDate = (): string => {
    const found = /<meta name="build-date" content="(\d{4}-\d{2}-\d{2})"/.exec(read(PAGE));
    if (found === null) throw new Error(`${PAGE} carries no <meta name="build-date">`);
    return found[1];
};

describe("the last 52 weeks, as the home page ships them", () => {
    const {document} = parseHTML(read(PAGE));
    const scrub = document.querySelector("fieldset#scrub")!;
    const weeks = scrubWeeks(52, buildDate());
    const radios = [...scrub.querySelectorAll<HTMLInputElement>("input[type=radio][name=week]")];

    it("is one fieldset of 52 radios, oldest first, named by its legend", () => {
        expect(scrub, "the chart must be a fieldset").toBeTruthy();
        expect(text(scrub.querySelector("legend")), "the group's name").toBe(YEAR_SCRUB.heading);
        expect(radios.length).toBe(52);
        expect(radios.map((r) => r.getAttribute("value"))).toEqual(weeks.map((w) => w.key));
        expect(weeks[51].current, "the last week drawn is this week").toBe(true);
    });

    it("opens on the latest week with training, not simply this week", () => {
        const checked = radios.flatMap((r, i) => (r.hasAttribute("checked") ? [i] : []));
        expect(checked, "exactly one week is checked").toEqual([scrubOpening(weeks)]);
        const at = weeks[checked[0]];
        expect(at.ride_metres + at.run_metres, "the opening week has training on it").toBeGreaterThan(0);
    });

    it("names each radio by its own readout, which carries the week, both figures and its races", () => {
        radios.forEach((radio, i) => {
            const id = radio.getAttribute("aria-labelledby");
            expect(id, `week ${i} must take its name from its readout, not from the chips' labels`).toBeTruthy();
            const readout = text(document.getElementById(id!));
            const w = weeks[i];
            const span = weekSpan(w.monday, w.sunday, YEAR_SCRUB.dates);
            expect(readout).toContain(span);
            for (const metres of [w.ride_metres, w.run_metres]) {
                const figure = (Math.floor(kmFromMetres(metres) * 10 + 1e-9) / 10).toFixed(1);
                expect(readout, `week ${w.key} must print ${figure} km`).toContain(`${figure} ${YEAR_SCRUB.unit}`);
            }
            for (const race of w.races) {
                const word = {finished: YEAR_SCRUB.finished, booked: PATCHES.booked_label,
                    dnf: PATCHES.dnf_result, cancelled: PATCHES.cancelled_label}[race.state];
                expect(readout, `${race.event.name} must print its own state word`).toContain(`${race.event.name}, ${word}`);
            }
            const trained = w.ride_metres + w.run_metres > 0;
            if (w.races.length === 0 && !trained) {
                expect(readout).toContain(w.current ? YEAR_SCRUB.nothing_yet : YEAR_SCRUB.rest_week);
            }
        });
    });

    it("marks a race week on the lane, filled only for a finish", () => {
        const raced = weeks.filter((w) => w.races.length > 0);
        expect(raced.length, "no race week in the last 52 — this assertion would be vacuous").toBeGreaterThan(0);
        weeks.forEach((w, i) => {
            const mark = document.querySelector(`label[for="week-${i}"].c .rm`);
            if (w.races.length === 0) {
                expect(mark, `${w.key} has no race and must draw no mark`).toBeNull();
                return;
            }
            const finished = w.races.some((r) => r.state === "finished");
            expect(mark?.classList.contains(finished ? "fin" : "out"), `${w.key}'s mark`).toBe(true);
        });
    });

    it("draws a step chip only where it has somewhere to go", () => {
        const chips = [...scrub.querySelectorAll(".step label")];
        const target = (cls: string) => chips.find((c) => c.classList.contains(cls))?.getAttribute("for") ?? null;
        expect(target("p0"), "the oldest week has no earlier week").toBeNull();
        expect(target("n51"), "this week has no later week").toBeNull();
        expect(target("n0")).toBe("week-1");
        const raced = weeks.flatMap((w, i) => (w.races.length > 0 ? [i] : []));
        expect(target(`rp${raced[0]}`), "the first race week has no earlier race").toBeNull();
        expect(target(`rn${raced[raced.length - 1]}`), "the last race week has no later race").toBeNull();
        if (raced.length > 1) expect(target(`rn${raced[0]}`)).toBe(`week-${raced[1]}`);
        expect(scrub.querySelector(".step")?.getAttribute("aria-hidden"), "the radios already do what the chips do").toBe("true");
    });

    it("states each sport's scale in the legend before any bar", () => {
        const legend = text(scrub.querySelector(".legend"));
        const max = (pick: (w: (typeof weeks)[number]) => number) => Math.ceil(kmFromMetres(Math.max(...weeks.map(pick))));
        expect(legend).toContain(YEAR_SCRUB.legend_ride.replace("{max}", String(max((w) => w.ride_metres))));
        expect(legend).toContain(YEAR_SCRUB.legend_run.replace("{max}", String(max((w) => w.run_metres))));
    });
});
