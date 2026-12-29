import {readFileSync} from "node:fs";
import {Event as DomEvent, parseHTML} from "linkedom";
import postcss from "postcss";
import {describe, expect, it} from "vitest";

import {YEAR_SCRUB} from "../src/content/home";
import {PATCHES} from "../src/content/races";
import {kmFromMetres} from "../src/lib/race";
import {eventSteps, scrubOpening, scrubWeeks, weekSpan} from "../src/lib/season";
import {pageCss} from "./helpers/css";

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
 * IT READS THE PAGE'S OWN `<meta name="build-date">`, for one reason: a page built yesterday compared against today's calendar is a red suite on correct code.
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
                const word = {finished: YEAR_SCRUB.finished, booked: race.event.date < buildDate() ? YEAR_SCRUB.under_way : PATCHES.booked_label,
                    dnf: PATCHES.dnf_result, cancelled: PATCHES.cancelled_label}[race.state];
                // a tour's legs that ended alike are one event under the tour's name
                const legs = w.races.filter((r) => race.event.tour !== undefined && r.event.tour === race.event.tour);
                const name = legs.every((r) => r.state === race.state) ? race.event.tour ?? race.event.name : race.event.name;
                expect(readout.split(`${name}, ${word}`).length - 1, `${name} must print its own state word, once`).toBe(1);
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
        // a step with nowhere to go is not drawn at all, not greyed
        const chips = [...scrub.querySelectorAll(".step label")];
        expect([...scrub.querySelector(".step")!.children].filter((c) => c.tagName !== "LABEL"), "only chips stand in the row").toEqual([]);
        expect(new Set(chips.map(text))).toEqual(new Set([YEAR_SCRUB.step_week, YEAR_SCRUB.step_event]));
        const target = (cls: string) => chips.find((c) => c.classList.contains(cls))?.getAttribute("for") ?? null;
        expect(target("p0"), "the oldest week has no earlier week").toBeNull();
        expect(target("n51"), "this week has no later week").toBeNull();
        expect(target("n0")).toBe("week-1");
        const raced = weeks.flatMap((w, i) => (w.races.length > 0 ? [i] : []));
        expect(target(`rp${raced[0]}`), "the first race week has no earlier race").toBeNull();
        expect(target(`rn${raced[raced.length - 1]}`), "the last race week has no later race").toBeNull();
        // an event of two weeks is one stop, so the chips go where `eventSteps` says
        eventSteps(weeks).forEach(({earlier, later}, i) => {
            expect(target(`rp${i}`), `week ${i}, earlier`).toBe(earlier === undefined ? null : `week-${earlier}`);
            expect(target(`rn${i}`), `week ${i}, later`).toBe(later === undefined ? null : `week-${later}`);
        });
        expect(scrub.querySelector(".step")?.getAttribute("aria-hidden"), "the radios already do what the chips do").toBe("true");
    });

    // Calvin's pick, "Names on bars" (record 1198fa51): the scale is on the bar that sets it, the race key under the chart.
    it("names each sport and its scale on that sport's own tallest bar, and nowhere else", () => {
        for (const [cell, words, pick] of [
            ["up", YEAR_SCRUB.peak_ride, (w: (typeof weeks)[number]) => w.ride_metres],
            ["dn", YEAR_SCRUB.peak_run, (w: (typeof weeks)[number]) => w.run_metres],
        ] as const) {
            const max = Math.max(...weeks.map(pick));
            expect(max, "no training drawn: this assertion would be vacuous").toBeGreaterThan(0);
            const at = weeks.findIndex((w) => pick(w) === max);
            const named = [...scrub.querySelectorAll(`.${cell}[data-peak]`)];
            expect(named.length, `one .${cell} bar is named`).toBe(1);
            expect(named[0].closest("label")?.getAttribute("for"), "the tallest bar is the one named").toBe(`week-${at}`);
            const top = Math.ceil(max / 1000);
            expect(named[0].getAttribute("data-peak")).toBe(words.replace("{max}", String(top)));
            // one top value: every bar of the sport is drawn against the figure its name prints (#412)
            expect([...scrub.querySelectorAll(`.${cell}`)].map((bar) => bar.getAttribute("style")))
                .toEqual(weeks.map((w) => `--h:${(pick(w) / (top * 1000) * 100).toFixed(1)}%`));
            // the words run toward the wider half of the chart, so they never leave it
            expect(named[0].getAttribute("data-side")).toBe(at < weeks.length / 2 ? "after" : "before");
        }
    });

    it("keeps the race key under the chart, just before the step buttons, and says no scale in it", () => {
        const key = scrub.querySelector(".legend")!;
        expect([...key.children].map((c) => text(c))).toEqual([YEAR_SCRUB.legend_finished, YEAR_SCRUB.legend_not_earned]);
        expect(key.nextElementSibling?.classList.contains("step"), "the key stands just before the buttons").toBe(true);
        expect(scrub.querySelector("legend")?.nextElementSibling?.classList.contains("ch"), "the week comes straight after the heading").toBe(true);
    });

    it("stands the readout and the sweep on the bars, above the room the run label takes", () => {
        const found: Record<string, string[]> = {};
        postcss.parse(pageCss()).walkRules((r) => {
            for (const [name, sel, prop] of [["cols", /^\.cols\[[^\]]+\]$/, "margin-bottom"], ["rdo", /^\.rdo\[[^\]]+\]$/, "bottom"], ["sweep", /\.drawn .*\.sweep\[[^\]]+\]$/, "bottom"]] as const) {
                if (r.selectors.some((s) => sel.test(s))) r.walkDecls(prop, (d) => void (found[name] ??= []).push(d.value));
            }
        });
        for (const name of ["cols", "rdo", "sweep"]) {
            expect(found[name]?.length, `.${name} has no rule: this assertion would be vacuous`).toBe(1);
            expect(found[name][0], `.${name} must allow for the run label's line`).toContain("var(--peak-room)");
        }
    });
});

/**
 * THE READOUT SAYS WHICH WEEK IS PICKED, so nothing may make it disagree with the radios (Codex,
 * PR 405 at 4f7622f, two findings). A mouse resting on a column while the reader steps with the
 * arrow keys must not keep the hovered week's figures up; and a press on the readout, which sits
 * above the bars at the chart's full width, must not pick whatever week lies under the pointer's x.
 */
describe("the week readout follows the picked week, whatever the pointer does", () => {
    it("leaves the preview to the script, so no sheet rule can outvote it or the arrow keys", () => {
        const rules: string[] = [];
        postcss.parse(pageCss()).walkRules((rule) => {
            if (/\.c(ols)?\b[^,]*:hover/.test(rule.selector)) rules.push(rule.selector);
        });
        expect(rules).toEqual([]);
        const drawn: string[] = [];
        postcss.parse(pageCss()).walkRules((rule) => {
            if (rule.selector.includes("[data-preview]")) drawn.push(rule.selector);
        });
        expect(drawn.join(), "the previewed week draws its readout").toMatch(/\.rdo/);
    });

    // Codex, PR 405 at fcb0a14: with no script nothing measures the readout, and a long one rose over the legend.
    it("leaves a page with no script room for its longest readout, at every narrow width", () => {
        const {document} = parseHTML(read(PAGE));
        const longest = Math.max(...[...document.querySelectorAll("#scrub .rdo .race")].map((r) => text(r).length));
        const bands: {w: number; room: number}[] = [];
        postcss.parse(pageCss()).walkRules((rule) => {
            if (!rule.selectors.includes(".scrub:not(.slide) .ch")) return;
            const at = rule.parent?.type === "atrule" ? (rule.parent as postcss.AtRule) : undefined;
            const w = Number(/max-width:\s*([\d.]+)rem/.exec(at?.params ?? "")?.[1]);
            rule.walkDecls("--room", (d) => {
                const rems = [...d.value.matchAll(/([\d.]+)rem/g)].map((m) => Number(m[1]));
                if (w) bands.push({w, room: Math.max(...rems)});
            });
        });
        expect(bands.length, "no room for a page with no script").toBeGreaterThan(0);
        expect(Math.min(...bands.map((b) => b.w)), "the narrowest band must reach a 320px phone at 200% text").toBeLessThanOrEqual(10);
        for (const {w, room} of bands) {
            // an independent floor: the race line alone at a narrow sans's 0.45em a character, 1.2 lines
            const floor = Math.ceil((longest * 0.45) / w) * 1.2;
            expect(room, `${w}rem: room for ${longest} characters`).toBeGreaterThanOrEqual(floor);
        }
    });

    // Codex, PR 405 at a95db7b: `pan-y` alone stopped a pinch begun on the chart from zooming the page.
    // Codex, PR 405 at 5bb401c (issue 409): at 320 a week is about 5px and the race mark 8px; an
    // implicit `auto` column inside a week grows to the mark, and that week's bars spill over its neighbours
    it("keeps a race week as narrow as every other week, whatever its mark", () => {
        const decls = (sel: RegExp) => {
            const found: postcss.Declaration[] = [];
            postcss.parse(pageCss()).walkRules((r) => {
                if (r.selectors.some((s) => sel.test(s))) found.push(...r.nodes.filter((n): n is postcss.Declaration => n.type === "decl"));
            });
            return found;
        };
        const c = decls(/^\.c\[data-astro-cid-\w+\]$/);
        expect(c.length, "no week rule found: this assertion would be vacuous").toBeGreaterThan(0);
        expect(c.find((d) => d.prop === "grid-template-columns")?.value.replace(/\s/g, ""), "a week's own column sizes to its widest child").toBe("minmax(0,1fr)");
        const rm = decls(/^\.rm\[data-astro-cid-\w+\]$/);
        expect(rm.find((d) => d.prop === "width")?.value, "the race mark is wider than a week on a phone").toMatch(/^min\(.*100%.*\)$/);
    });

    it("leaves pinch zoom to the browser wherever it takes a touch's pan", () => {
        const found: string[] = [];
        postcss.parse(pageCss()).walkDecls("touch-action", (d) => {
            const sel = (d.parent as postcss.Rule).selector ?? "";
            if (/\.(cols|rail)\b/.test(sel)) found.push(`${sel} { ${d.value} }`);
        });
        expect(found.length, "the chart and the rail both set touch-action").toBeGreaterThanOrEqual(2);
        for (const f of found) expect(f, "a touch-action that blocks pinch zoom").toMatch(/pinch-zoom/);
    });

    /*
     * Runs the shipped module against the shipped markup, as tests/build-output.test.ts does for the
     * theme toggle. Each column is laid out 10px wide from x = 0; the rail starts at 0 too.
     */
    const visit = ({motion = false, hoverable = true, heights = {} as Record<number, number>} = {}) => {
        let colW = 10;
        // where the chart's top stands in the window: a scrolled page moves it
        let top = 0;
        const html = read(PAGE);
        const src = [...html.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)]
            .map((m) => m[1]).find((s) => s.includes("getElementById(`scrub`)"));
        if (src === undefined) throw new Error("the chart's script is not inlined in dist/index.html");
        const {document, window} = parseHTML(html);
        const labels = [...document.querySelectorAll<HTMLLabelElement>("#scrub label.c")];
        // linkedom reflects neither `htmlFor` nor `checked` as a property; give it a radio group's.
        const radios = [...document.querySelectorAll<HTMLInputElement>("#scrub input[name=week]")];
        for (const r of radios) {
            Object.defineProperty(r, "checked", {
                get: () => r.hasAttribute("checked"),
                set: (v: boolean) => {
                    if (!v) return r.removeAttribute("checked");
                    for (const o of radios) o.removeAttribute("checked");
                    r.setAttribute("checked", "");
                },
            });
        }
        // each readout's own height as laid out with nothing reserved for it; `tall` sets one
        const rdoH = new Map<number, number>(Object.entries(heights).map(([k, h]) => [Number(k), h]));
        labels.forEach((l, k) => {
            Object.defineProperty(l, "htmlFor", {value: l.getAttribute("for")});
            l.getBoundingClientRect = () => ({left: k * colW, width: colW}) as DOMRect;
            const r = l.querySelector<HTMLElement>(".rdo")!;
            r.getBoundingClientRect = () => ({left: 0, width: 520, height: r.style.minHeight === "0px" || r.style.minHeight === "0"
                ? rdoH.get(k) ?? 40 : Math.max(rdoH.get(k) ?? 40, 90)}) as DOMRect;
        });
        const captured = new Set<number>();
        for (const el of document.querySelectorAll<HTMLElement>("#scrub .cols, #scrub .rail")) {
            const rail = el.classList.contains("rail");
            el.getBoundingClientRect = () => ({left: 0, width: 520, top: top + (rail ? 200 : 40), bottom: top + (rail ? 220 : 190)}) as DOMRect;
            el.setPointerCapture = (id: number) => void captured.add(id);
            el.hasPointerCapture = (id: number) => captured.has(id);
        }
        // the band above the bars: the top of the chart, where the readout stands
        document.querySelector<HTMLElement>("#scrub .ch")!.getBoundingClientRect = () => ({left: 0, width: 520, top, bottom: top + 190}) as DOMRect;
        let resized: (() => void) | undefined;
        class Quiet {
            constructor(cb: () => void) {
                resized = cb;
            }

            observe() {}
        }
        /*
         * An IntersectionObserver that keeps the real one's promise: the callback runs only when the
         * visible ratio crosses one of the thresholds the script asked for. `view` scrolls it.
         */
        let seen: {cb: (e: unknown[]) => void; thresholds: number[]; ratio: number} | undefined;
        class Watch {
            constructor(cb: (e: unknown[]) => void, opts: {threshold: number[]}) {
                seen = {cb, thresholds: opts.threshold, ratio: 0};
            }
            observe() {}
            disconnect() {}
        }
        const view = (chart: number, viewport: number, visible: number) => {
            if (seen === undefined) throw new Error("the script armed no IntersectionObserver");
            const ratio = visible / chart;
            const [lo, hi] = [Math.min(seen.ratio, ratio), Math.max(seen.ratio, ratio)];
            const crossed = seen.thresholds.some((t) => t > lo && t <= hi);
            seen.ratio = ratio;
            if (crossed) {
                seen.cb([{intersectionRatio: ratio, isIntersecting: visible > 0, intersectionRect: {height: visible},
                    boundingClientRect: {height: chart}, rootBounds: {height: viewport}}]);
            }
        };
        if (motion) Object.assign(window, {IntersectionObserver: Watch, innerHeight: 800});
        new Function("document", "window", "matchMedia", "requestAnimationFrame", "ResizeObserver", "Event",
            "IntersectionObserver", "innerHeight", src)(
            document, window, (q: string) => ({matches: q.includes("(hover") ? hoverable : !motion}),
            (f: () => void) => f(), Quiet, DomEvent, Watch, 800);
        const fire = (el: Element, type: string, x: number, pointerType = "mouse", y = 0, button = 0, buttons = 1, pointerId = 1) => {
            // The browser's OWN capture: a touch or pen is captured, unasked, by the element it
            // lands on (MDN, Pointer events: implicit pointer capture). Landing on the rail or in a
            // gap, that element is the one whose hasPointerCapture the script can read.
            if (type === "pointerdown" && pointerType !== "mouse" && el.matches("#scrub .cols, #scrub .rail")) captured.add(1);
            const e = new DomEvent(type, {bubbles: true});
            Object.assign(e, {clientX: x, clientY: y, pointerType, pointerId, isPrimary: pointerId === 1, button, buttons});
            el.dispatchEvent(e as unknown as Event);
            if (type === "pointerup" || type === "pointercancel") captured.clear();
        };
        const picked = () => labels.findIndex((l) => (document.getElementById(l.htmlFor) as HTMLInputElement).checked);
        const thumb = () => document.querySelector<HTMLElement>("#scrub .thumb")!.style.left;
        // linkedom does not know :focus-visible; this stands in for the keys
        let active: Element | null = null;
        // the browser's modality: focus a pointer gave is not :focus-visible until a key is pressed
        let visible = true;
        Object.defineProperty(document, "activeElement", {get: () => active, configurable: true});
        for (const el of [...labels, ...radios]) {
            const own = el.matches.bind(el);
            Object.defineProperty(el, "matches", {value: (s: string) =>
                (s === ":focus-visible" ? el === active && visible : own(s))});
        }
        const moved: Element[] = [];
        for (const r of radios) {
            r.focus = () => {
                moved.push(r);
                active = r;
            };
        }
        // a mouse (or a hovering pen) resting on week `i`, or gone from the chart
        const hover = (i: number | null, y = 100, pointerType = "mouse") => {
            if (i === null) fire(document.getElementById("scrub")!, "pointerleave", -5, pointerType, -5, -1, 0);
            else fire(labels[i].querySelector(".up")!, "pointermove", i * colW + colW / 2, pointerType, y, -1, 0);
        };
        // the week whose readout is drawn: the previewed one where there is one, else the picked one
        const shown = () => {
            const i = labels.findIndex((l) => l.hasAttribute("data-preview"));
            return i >= 0 ? i : picked();
        };
        // a click on a step chip: its week is checked and its radio focused, not :focus-visible
        const chip = (i: number) => {
            const r = document.getElementById(labels[i].htmlFor) as HTMLInputElement;
            visible = false;
            active = r;
            r.dispatchEvent(new DomEvent("focusin", {bubbles: true}) as unknown as Event);
            r.checked = true;
            r.dispatchEvent(new DomEvent("change", {bubbles: true}) as unknown as Event);
        };
        // a key pressed with focus kept: the same radio turns :focus-visible, no focusin, no change
        const press = () => {
            visible = true;
            (active ?? document).dispatchEvent(new DomEvent("keydown", {bubbles: true}) as unknown as Event);
        };
        // the browser's own click on a label (linkedom has no label activation): unless something
        // cancels it, it checks the label's radio. `detail` is 0 for a click a key made. A click is
        // a PointerEvent (MDN, Element: click event) and carries the pointer's id where it has one
        const nativeClick = (i: number, detail = 1, pointerId?: number) => {
            const e = new DomEvent("click", {bubbles: true, cancelable: true});
            Object.assign(e, {detail}, pointerId === undefined ? {} : {pointerId});
            labels[i].querySelector(".up")!.dispatchEvent(e as unknown as Event);
            if (e.defaultPrevented) return;
            const r = document.getElementById(labels[i].htmlFor) as HTMLInputElement;
            if (r.checked) return;
            r.checked = true;
            r.dispatchEvent(new DomEvent("change", {bubbles: true}) as unknown as Event);
        };
        // a pointer pressed outside the chart with focus kept: the modality turns back to the pointer
        const poke = () => {
            visible = false;
            document.body.dispatchEvent(new DomEvent("pointerdown", {bubbles: true}) as unknown as Event);
        };
        const key = (i: number | null) => {
            visible = true;
            const was = active;
            active = i === null ? null : document.getElementById(labels[i].htmlFor);
            if (was) was.dispatchEvent(new DomEvent("focusout", {bubbles: true}) as unknown as Event);
            if (active) active.dispatchEvent(new DomEvent("focusin", {bubbles: true}) as unknown as Event);
        };
        const scrub = document.getElementById("scrub")!;
        // the window changes size: every column is `w` wide now, and the observer reports it
        const resize = (w: number) => {
            colW = w;
            resized?.();
        };
        const focused = () => labels.findIndex((l) => document.getElementById(l.htmlFor) === active);
        const tall = (k: number, h: number) => rdoH.set(k, h);
        const room = () => document.querySelector<HTMLElement>("#scrub .ch")!.style.getPropertyValue("--rdo-h");
        const scroll = (to = top) => {
            top = to;
            window.dispatchEvent(new DomEvent("scroll") as unknown as Event);
        };
        // a page event with no pointer, key or focus in it (pageshow)
        const page = (type: string) => window.dispatchEvent(new DomEvent(type) as unknown as Event);
        return {document, labels, fire, picked, thumb, hover, shown, key, view, scrub, resize, focused, moved, tall, room, scroll, src,
            chip, press, page, poke, nativeClick};
    };

    it("lets a press on the bars pick the week under it (the harness drives the real handlers)", () => {
        const {labels, fire, picked, thumb} = visit();
        fire(labels[3].querySelector(".up")!, "pointerdown", 35);
        expect(picked()).toBe(3);
        expect(thumb()).toBe("35px");
    });

    it("takes no finger's tap on the readout for a week, and holds the reading while a mouse drags along it", () => {
        const {labels, fire, picked, thumb} = visit();
        const before = picked();
        const left = thumb();
        const far = before > 26 ? 5 : 45;
        const readout = labels[before].querySelector(".rdo .wk")!;
        fire(readout, "pointerdown", far * 10 + 5, "touch", 10);
        expect(picked(), "a tap on the readout picked an unrelated week").toBe(before);
        fire(readout, "pointercancel", far * 10 + 5, "touch", 10);
        fire(readout, "pointermove", far * 10 + 5, "mouse", 10, -1, 1);
        expect(thumb(), "a drag with the button down moved the reading").toBe(left);
        fire(readout, "pointermove", far * 10 + 5, "mouse", 10, -1, 0);
        expect(thumb(), "with no button down the words read like the rest of the band").toBe(`${far * 10 + 5}px`);
    });

    /** A mouse press and lift over week `i` at a height, and the click that follows it. */
    const click = (v: ReturnType<typeof visit>, el: Element, i: number, y = 10) => {
        const x = i * 10 + 5;
        v.fire(el, "pointermove", x, "mouse", y, -1, 0);
        v.fire(el, "pointerdown", x, "mouse", y);
        v.fire(el, "pointerup", x, "mouse", y, 0, 0);
        const e = new DomEvent("click", {bubbles: true, cancelable: true});
        Object.assign(e, {clientX: x, clientY: y, detail: 1});
        el.dispatchEvent(e as unknown as Event);
        return e;
    };

    it("keeps the week it is showing on a mouse's click in the band above the bars", () => {
        const v = visit();
        click(v, v.document.querySelector("#scrub .ch")!, 20);
        v.hover(null);
        expect([v.picked(), v.shown(), v.thumb()]).toEqual([20, 20, "205px"]);
    });

    it("picks nothing on a click below the rail, on the words of the chart's axis", () => {
        const v = visit();
        const before = v.picked();
        click(v, v.document.querySelector("#scrub")!, 20, 240);
        expect(v.picked()).toBe(before);
    });

    it("neither picks nor clears on a press that selects the readout's words", () => {
        const v = visit();
        const before = v.picked();
        (v.document as unknown as {getSelection: () => unknown}).getSelection = () => ({
            isCollapsed: false, anchorNode: v.labels[20].querySelector(".rdo"), getRangeAt: () => ({getClientRects: () => []}),
        });
        const e = click(v, v.document.querySelector("#scrub .ch")!, 20);
        expect([v.picked(), e.defaultPrevented], "the label's own click must not check its week either").toEqual([before, true]);
    });

    it("keeps the thumb on the picked week while a week has keyboard focus and the mouse moves", () => {
        const {labels, fire, thumb, key} = visit();
        const left = thumb();
        key(10);
        fire(labels[20].querySelector(".up")!, "pointermove", 205, "mouse", 100, -1, 0);
        expect(thumb(), "the hover moved the thumb away from the week the keys picked").toBe(left);
    });

    // Codex, PR 405 at add430b: focus entering the group fires no `change`, so nothing moved the thumb.
    it("brings the thumb back to the picked week when the keys arrive, and back to the hover when they leave", () => {
        const {labels, fire, picked, thumb, hover, key} = visit();
        const left = thumb();
        hover(20);
        expect(thumb(), "the hover previews week 20").toBe("205px");
        key(picked());
        expect(thumb(), "Tab into the group left the thumb on the hovered week").toBe(left);
        key(null);
        expect(thumb(), "with the keys gone, the thumb follows the column still under the mouse").toBe("205px");
    });

    it.each([["the band above the bars", 10], ["the bars", 100], ["the rail", 210]])("previews the week nearest in x over %s", (_, y) => {
        const {hover, thumb, shown, picked} = visit();
        const before = picked();
        hover(20, y);
        expect([shown(), thumb(), picked()]).toEqual([20, "205px", before]);
        hover(null);
        expect([shown(), thumb()]).toEqual([before, `${before * 10 + 5}px`]);
    });

    it("previews nothing below the rail, over the axis words", () => {
        const {hover, shown, picked} = visit();
        hover(20, 240);
        expect(shown()).toBe(picked());
    });

    it("previews the nearest week in the gap between two", () => {
        const {document, fire, shown} = visit();
        fire(document.querySelector("#scrub .cols")!, "pointermove", 309, "mouse", 100, -1, 0);
        expect(shown()).toBe(30);
    });

    // Codex, PR 405 at 9d9cd1c: a resize moves the columns under a still mouse.
    it("works the preview out again when the chart resizes, rather than reusing the last one", () => {
        const {picked, thumb, hover, key, resize} = visit();
        hover(20);
        expect(thumb()).toBe("205px");
        resize(20);
        expect(thumb(), "the mouse now rests on week 10, whose middle is at 210px").toBe("210px");
        key(picked());
        resize(10);
        expect(thumb(), "with the keys on the pick, a resize keeps the thumb there").toBe(`${picked() * 10 + 5}px`);
    });

    it("previews by the pointer that moves, not by what the device calls its primary input", () => {
        const {hover, shown} = visit({hoverable: false});
        hover(20);
        expect(shown()).toBe(20);
    });

    it("takes Home and End to the first and last week, as the splits' slider does", () => {
        const v = visit();
        v.key(v.picked());
        const press = (name: string) => {
            const e = new DomEvent("keydown", {bubbles: true, cancelable: true});
            Object.assign(e, {key: name});
            v.document.getElementById(v.labels[v.focused()].htmlFor)!.dispatchEvent(e as unknown as Event);
            return e.defaultPrevented;
        };
        expect(press("Home"), "the page must not scroll too").toBe(true);
        expect([v.picked(), v.focused(), v.thumb()]).toEqual([0, 0, "5px"]);
        press("End");
        expect([v.picked(), v.focused(), v.thumb()]).toEqual([51, 51, "515px"]);
    });

    // Codex, PR 405 at 9d9cd1c: the chart is pan-y, so a touch that starts a vertical scroll is not a pick.
    it("picks by touch only on a tap or a sideways drag, never as a scroll begins", () => {
        const {labels, fire, picked, thumb} = visit();
        const before = picked();
        const left = thumb();
        const bar = labels[20].querySelector(".up")!;
        fire(bar, "pointerdown", 205, "touch", 300);
        expect(picked(), "the finger has only landed; it may yet scroll").toBe(before);
        fire(bar, "pointermove", 206, "touch", 330);
        fire(bar, "pointercancel", 206, "touch", 330);
        expect(picked(), "a vertical scroll picked a week").toBe(before);
        expect(thumb()).toBe(left);

        fire(bar, "pointerdown", 205, "touch", 300);
        fire(bar, "pointerup", 205, "touch", 300);
        expect(picked(), "a tap picks the week under it").toBe(20);

        fire(bar, "pointerdown", 205, "touch", 300);
        fire(bar, "pointermove", 235, "touch", 302);
        expect(picked(), "a sideways drag picks as it goes").toBe(23);
    });

    // Codex, PR 405 at f180ea2: the browser's own touch capture is not a drag the script started.
    it("lets a scroll begin on the rail or in a gap, where the browser has already captured the touch", () => {
        const {document, fire, picked, thumb} = visit();
        const before = picked();
        const left = thumb();
        for (const sel of ["#scrub .rail", "#scrub .cols"]) {
            const el = document.querySelector(sel)!;
            fire(el, "pointerdown", 205, "touch", 300);
            fire(el, "pointermove", 206, "touch", 330);
            expect(picked(), `a vertical scroll from ${sel} picked a week`).toBe(before);
            fire(el, "pointercancel", 206, "touch", 330);
            expect(thumb()).toBe(left);
        }
    });

    // Codex, PR 405 at f180ea2: a right or middle press is for a menu or a new tab, never a pick.
    it("scrubs with the primary mouse button only", () => {
        const {labels, fire, picked} = visit();
        const before = picked();
        for (const button of [1, 2]) {
            fire(labels[20].querySelector(".up")!, "pointerdown", 205, "mouse", 0, button);
            expect(picked(), `mouse button ${button} picked a week`).toBe(before);
        }
        fire(labels[20].querySelector(".up")!, "pointerdown", 205, "mouse", 0, 0);
        expect(picked(), "the primary button still picks").toBe(20);
    });

    // Codex, PR 405 at ae01f54: a pen's barrel button is a secondary press too.
    it("lets no pen barrel-button press tap or drag", () => {
        const {document, fire, picked} = visit();
        const before = picked();
        const rail = document.querySelector("#scrub .rail")!;
        fire(rail, "pointerdown", 205, "pen", 300, 2, 2);
        fire(rail, "pointerup", 205, "pen", 300, 2, 0);
        expect(picked(), "a barrel-button tap picked a week").toBe(before);
        fire(rail, "pointerdown", 205, "pen", 300, 2, 2);
        fire(rail, "pointermove", 305, "pen", 300, -1, 2);
        expect(picked(), "a barrel-button drag picked a week").toBe(before);
    });

    // Codex, PR 405 at ae01f54: pointerup waits for the LAST button, so a drag must watch the primary bit.
    it("ends a mouse drag when the primary button lifts, though another is still held", () => {
        const {labels, fire, picked} = visit();
        const bar = labels[20].querySelector(".up")!;
        fire(bar, "pointerdown", 205, "mouse", 0, 0, 1);
        fire(bar, "pointermove", 255, "mouse", 0, -1, 1);
        expect(picked(), "the primary button drags").toBe(25);
        fire(bar, "pointermove", 305, "mouse", 0, -1, 2);
        expect(picked(), "only the secondary button is down, and the drag went on").toBe(25);
    });

    // Codex, PR 405 at 9cdc8d2: a mouse press takes no focus, so the keys stayed on the old week.
    it("moves focus to the dragged week when the keys held one, and takes it from nothing else", () => {
        const keyed = visit();
        keyed.key(10);
        const bar = keyed.labels[20].querySelector(".up")!;
        keyed.fire(bar, "pointerdown", 205);
        keyed.fire(bar, "pointermove", 255, "mouse", 0, -1, 1);
        keyed.fire(bar, "pointerup", 255, "mouse", 0, 0, 0);
        expect(keyed.picked()).toBe(25);
        expect(keyed.focused(), "the next arrow key would step from the week the keys left").toBe(25);

        const unkeyed = visit();
        unkeyed.fire(unkeyed.labels[20].querySelector(".up")!, "pointerdown", 205);
        expect(unkeyed.picked()).toBe(20);
        expect(unkeyed.moved, "a drag took focus that was on no week").toEqual([]);
    });

    // Codex, PR 405 at 9cdc8d2: a long race name wrapped past a fixed room and over the bars.
    it("reserves room above the bars for the tallest readout, at every width", () => {
        const big = visit({heights: {30: 300}});
        expect(big.room(), "the room is sized from the tallest readout").toBe("300px");
        big.tall(30, 40);
        big.tall(31, 180);
        big.resize(6);
        expect(big.room(), "a new width re-measures every readout, not the room it last set").toBe("180px");
    });

    it("hangs the readout from the top of the bars, so text past its room rises rather than covers them", () => {
        const rules = (sel: RegExp) => {
            const found: postcss.Declaration[][] = [];
            postcss.parse(pageCss()).walkRules((r) => {
                if (r.selectors.some((s) => sel.test(s))) found.push(r.nodes.filter((n): n is postcss.Declaration => n.type === "decl"));
            });
            return found;
        };
        const rdo = rules(/^\.rdo\[data-astro-cid-\w+\]$/).flat();
        expect(rdo.find((d) => d.prop === "top")?.value, "anchored to the top of the chart, a long readout runs down over the bars").not.toBe("0");
        expect(rdo.find((d) => d.prop === "bottom")?.value, "the readout's foot is the bars' top").toBeTruthy();
        const rooms = rules(/^\.ch\[data-astro-cid-\w+\]$/).flat().filter((d) => d.prop === "--room");
        expect(rooms.length, "no room declared — this assertion would be vacuous").toBeGreaterThan(0);
        for (const d of rooms) expect(d.value, "a fixed room ignores what the readout holds").toContain("var(--rdo-h");
    });

    /*
     * EVERY INPUT THAT CAN CHANGE THE WEEK THE READOUT SHOWS MOVES THE THUMB WITH IT (Codex, PR 405,
     * seven rounds of one class). The readout is drawn from three facts, the checked radio, the
     * pointer's place and `:focus-visible`; the thumb must follow every event that can change one of
     * them. One row per input and event that can; each sets up what the browser would hold, fires only
     * that event, and names the week both must show. The cells that cannot change any of the three:
     *   keyboard x move, down, up    a key has no pointer
     *   any input x fonts loading    moves no week; it only re-measures the readout's room
     *   touch x over, out             a finger previews nothing
     */
    type Cell = {input: string; event: string; hoverable?: boolean; run: (v: ReturnType<typeof visit>, o: number, k: number, j: number) => number};
    const up = (v: ReturnType<typeof visit>, i: number) => v.labels[i].querySelector(".up")!;
    const cells: Cell[] = [
        {input: "mouse", event: "move", run: (v, o, k) => (v.hover(k), k)},
        {input: "mouse", event: "over, with no move (the page moved)", run: (v, o, k) => (v.fire(up(v, k), "pointerover", k * 10 + 5, "mouse", 100, -1, 0), k)},
        {input: "mouse", event: "out, with no move", run: (v, o, k) => (v.hover(k), v.hover(null), o)},
        {input: "mouse", event: "down", run: (v, o, k) => (v.fire(up(v, k), "pointerdown", k * 10 + 5), k)},
        {input: "mouse", event: "up, after a drag", run: (v, o, k, j) => {
            // a mouse rests on a third week before the press, so a preview is there for the drag to end
            v.hover(j + 3);
            v.fire(up(v, k), "pointerdown", k * 10 + 5);
            v.fire(up(v, k), "pointermove", j * 10 + 5);
            v.fire(up(v, k), "pointerup", j * 10 + 5, "mouse", 0, 0, 0);
            return j;
        }},
        {input: "mouse", event: "page scrolls the chart away", run: (v, o, k) => (v.hover(k), v.scroll(-500), o)},
        {input: "mouse", event: "page scrolls the chart back under it", run: (v, o, k) => (v.hover(k), v.scroll(-500), v.scroll(0), k)},
        {input: "mouse", event: "resize, pointer still", run: (v, o, k) => (v.hover(k), v.resize(12), Math.floor((k * 10 + 5) / 12))},
        {input: "mouse", event: "focus in, then out", run: (v, o, k, j) => {
            v.hover(k);
            v.key(j);
            if (v.thumb() !== centre(v, o)) return -1;
            v.key(null);
            return k;
        }},
        {input: "pen", event: "move, hovering", run: (v, o, k) => (v.hover(k, 100, "pen"), k)},
        {input: "pen", event: "out, hovering", run: (v, o, k) => (v.hover(k, 100, "pen"), v.hover(null, 100, "pen"), o)},
        {input: "pen", event: "down, up (a tap)", run: (v, o, k) => {
            v.hover(k, 100, "pen");
            v.fire(up(v, k), "pointerdown", k * 10 + 5, "pen");
            v.fire(up(v, k), "pointerup", k * 10 + 5, "pen", 0, 0, 0);
            return k;
        }},
        {input: "pen", event: "page scroll, pen still", run: (v, o, k) => (v.hover(k, 100, "pen"), v.scroll(), k)},
        {input: "touch", event: "down", hoverable: false, run: (v, o, k) => (v.fire(up(v, k), "pointerdown", k * 10 + 5, "touch"), o)},
        {input: "touch", event: "up (a tap)", hoverable: false, run: (v, o, k) => {
            v.fire(up(v, k), "pointerdown", k * 10 + 5, "touch");
            v.fire(up(v, k), "pointerup", k * 10 + 5, "touch", 0, 0, 0);
            return k;
        }},
        {input: "touch", event: "move sideways", hoverable: false, run: (v, o, k, j) => {
            v.fire(up(v, k), "pointerdown", k * 10 + 5, "touch");
            v.fire(up(v, k), "pointermove", j * 10 + 5, "touch");
            return j;
        }},
        // Codex, PR 405 at c27eecb: a drag's lift can land past its last move, and the lift is the pick
        {input: "touch", event: "drag lifting past its last move", hoverable: false, run: (v, o, k, j) => {
            v.fire(up(v, k), "pointerdown", k * 10 + 5, "touch");
            v.fire(up(v, k), "pointermove", j * 10 + 5, "touch");
            v.fire(up(v, k), "pointerup", (j + 2) * 10 + 5, "touch", 0, 0, 0);
            return v.picked() === j + 2 ? j + 2 : -4;
        }},
        // Codex, PR 405 at 5bb401c (issue 409): a second finger's tap took the first finger's drag
        {input: "touch", event: "a second finger taps during a drag", hoverable: false, run: (v, o, k, j) => {
            v.fire(up(v, k), "pointerdown", k * 10 + 5, "touch", 0, 0, 1, 1);
            v.fire(up(v, k), "pointermove", j * 10 + 5, "touch", 0, 0, 1, 1);
            v.fire(up(v, j + 3), "pointerdown", (j + 3) * 10 + 5, "touch", 0, 0, 1, 2);
            v.fire(up(v, j + 3), "pointerup", (j + 3) * 10 + 5, "touch", 0, 0, 0, 2);
            // Codex, PR 410 at 0604a78: the ignored pointer's own click must not check its week either
            v.nativeClick(j + 3);
            if (v.picked() !== j) return -5;
            v.fire(up(v, k), "pointermove", (j + 1) * 10 + 5, "touch", 0, 0, 1, 1);
            v.fire(up(v, k), "pointerup", (j + 1) * 10 + 5, "touch", 0, 0, 0, 1);
            return v.picked() === j + 1 ? j + 1 : -5;
        }},
        // Codex, PR 410 at 0604a78: on a hybrid device, a mouse click on another week during a touch drag
        {input: "touch", event: "a mouse clicks another week during a drag", hoverable: false, run: (v, o, k, j) => {
            v.fire(up(v, k), "pointerdown", k * 10 + 5, "touch", 0, 0, 1, 1);
            v.fire(up(v, k), "pointermove", j * 10 + 5, "touch", 0, 0, 1, 1);
            v.fire(up(v, j + 3), "pointerdown", (j + 3) * 10 + 5, "mouse", 0, 0, 1, 2);
            v.fire(up(v, j + 3), "pointerup", (j + 3) * 10 + 5, "mouse", 0, 0, 0, 2);
            v.nativeClick(j + 3);
            if (v.picked() !== j) return -5;
            v.fire(up(v, k), "pointermove", (j + 1) * 10 + 5, "touch", 0, 0, 1, 1);
            v.fire(up(v, k), "pointerup", (j + 1) * 10 + 5, "touch", 0, 0, 0, 1);
            return v.picked() === j + 1 ? j + 1 : -5;
        }},
        // Codex, PR 410 at 35ef859: the same two pointers, released the other way round. The touch's
        // own click came first and freed the mouse's click, which then undid the touch's pick
        {input: "touch", event: "a mouse presses another week, and the touch lifts first", hoverable: false, run: (v, o, k, j) => {
            v.fire(up(v, k), "pointerdown", k * 10 + 5, "touch", 0, 0, 1, 1);
            v.fire(up(v, j), "pointerdown", j * 10 + 5, "mouse", 0, 0, 1, 2);
            v.fire(up(v, k), "pointerup", k * 10 + 5, "touch", 0, 0, 0, 1);
            v.nativeClick(k, 1, 1);
            v.fire(up(v, j), "pointerup", j * 10 + 5, "mouse", 0, 0, 0, 2);
            v.nativeClick(j, 1, 2);
            return v.picked() === k ? k : -5;
        }},
        // #415: the same, on a browser whose clicks carry no pointer id
        {input: "touch", event: "a mouse presses another week, and the touch lifts first, with no ids", hoverable: false, run: (v, o, k, j) => {
            v.fire(up(v, k), "pointerdown", k * 10 + 5, "touch", 0, 0, 1, 1);
            v.fire(up(v, j), "pointerdown", j * 10 + 5, "mouse", 0, 0, 1, 2);
            v.fire(up(v, k), "pointerup", k * 10 + 5, "touch", 0, 0, 0, 1);
            v.nativeClick(k);
            v.fire(up(v, j), "pointerup", j * 10 + 5, "mouse", 0, 0, 0, 2);
            v.nativeClick(j);
            return v.picked() === k ? k : -5;
        }},
        // #413: a key's click must not free the pointer that is still shut out
        {input: "keyboard", event: "a key's click while a second finger is held (its own click stays cancelled)", hoverable: false, run: (v, o, k, j) => {
            v.fire(up(v, k), "pointerdown", k * 10 + 5, "touch", 0, 0, 1, 1);
            v.fire(up(v, k), "pointermove", j * 10 + 5, "touch", 0, 0, 1, 1);
            v.fire(up(v, j + 3), "pointerdown", (j + 3) * 10 + 5, "touch", 0, 0, 1, 2);
            v.fire(up(v, k), "pointerup", j * 10 + 5, "touch", 0, 0, 0, 1);
            v.nativeClick(j, 1, 1);
            v.nativeClick(j, 0, -1);
            v.fire(up(v, j + 3), "pointerup", (j + 3) * 10 + 5, "touch", 0, 0, 0, 2);
            v.nativeClick(j + 3, 1, 2);
            return v.picked() === j ? j : -5;
        }},
        // Codex, PR 410 at a331a8e: a shut-out pointer the browser cancels sends no click, so its id
        // stayed shut, and a later click with no pointer id (an older browser's) was cancelled
        {input: "touch", event: "a second finger is cancelled during a drag, then a click with no pointer id", hoverable: false, run: (v, o, k, j) => {
            v.fire(up(v, k), "pointerdown", k * 10 + 5, "touch", 0, 0, 1, 1);
            v.fire(up(v, k), "pointermove", j * 10 + 5, "touch", 0, 0, 1, 1);
            v.fire(up(v, j + 3), "pointerdown", (j + 3) * 10 + 5, "touch", 0, 0, 1, 2);
            v.fire(up(v, j + 3), "pointercancel", (j + 3) * 10 + 5, "touch", 0, 0, 0, 2);
            v.fire(up(v, k), "pointerup", (j + 1) * 10 + 5, "touch", 0, 0, 0, 1);
            v.nativeClick(j + 1, 1, 1);
            if (v.picked() !== j + 1) return -5;
            v.nativeClick(j + 3);
            return v.picked() === j + 3 ? j + 3 : -2;
        }},
        {input: "mouse", event: "drag lifting past its last move", run: (v, o, k, j) => {
            v.fire(up(v, k), "pointerdown", k * 10 + 5);
            v.fire(up(v, k), "pointermove", j * 10 + 5);
            v.fire(up(v, k), "pointerup", (j + 2) * 10 + 5, "mouse", 0, 0, 0);
            return v.picked() === j + 2 ? j + 2 : -4;
        }},
        // Codex, PR 405 at fcb0a14: on a narrow phone a week is narrower than the slop, and the
        // browser's click, held on the label the touch landed on, checked that week again
        {input: "touch", event: "tap lifting on a neighbour week (then the browser's own click)", hoverable: false, run: (v, o, k) => {
            v.resize(5);
            v.fire(up(v, k), "pointerdown", k * 5 + 2, "touch");
            v.fire(up(v, k), "pointerup", (k + 1) * 5 + 2, "touch", 0, 0, 0);
            v.nativeClick(k);
            if (v.focused() !== k + 1) return -3;
            return v.picked() === k + 1 ? k + 1 : -2;
        }},
        {input: "keyboard", event: "a key's click after a tap (never cancelled)", hoverable: false, run: (v, o, k, j) => {
            v.fire(up(v, k), "pointerdown", k * 10 + 5, "touch");
            v.fire(up(v, k), "pointerup", k * 10 + 5, "touch", 0, 0, 0);
            v.nativeClick(k);
            v.nativeClick(j, 0);
            return v.picked() === j ? j : -2;
        }},
        {input: "touch", event: "page scroll after a finger moved over", hoverable: false, run: (v, o, k) => (v.hover(k, 100, "touch"), v.scroll(), o)},
        {input: "keyboard", event: "arrow (change)", run: (v, o, k, j) => {
            v.key(o);
            const r = v.document.getElementById(v.labels[j].htmlFor) as HTMLInputElement;
            r.checked = true;
            v.key(j);
            r.dispatchEvent(new DomEvent("change", {bubbles: true}) as unknown as Event);
            return j;
        }},
        // Codex, PR 405 at a95db7b: a chip click focuses a radio without :focus-visible; a key turns it on
        {input: "keyboard", event: "modality switch with focus kept (a chip click, then Space)", run: (v, o, k, j) => {
            v.chip(j);
            v.hover(k);
            if (v.thumb() !== centre(v, k)) return -1;
            v.press();
            return j;
        }},
        {input: "mouse", event: "press outside the chart, focus kept (modality back to the pointer)", run: (v, o, k) => {
            v.key(o);
            v.hover(k);
            v.poke();
            return k;
        }},
        {input: "touch", event: "cancel, a hybrid device's hover dropped", run: (v, o, k) => {
            v.hover(k);
            v.fire(up(v, k), "pointerdown", k * 10 + 5, "touch");
            v.fire(up(v, k), "pointercancel", k * 10 + 5, "touch");
            return o;
        }},
        {input: "page", event: "pageshow (restored with another week checked)", run: (v, o, k) => {
            // a browser restores a radio with no `change`
            (v.document.getElementById(v.labels[k].htmlFor) as HTMLInputElement).checked = true;
            v.page("pageshow");
            return k;
        }},
        {input: "keyboard", event: "page scroll under a hovering pointer", run: (v, o, k) => (v.key(o), v.hover(k), v.scroll(), o)},
        {input: "keyboard", event: "resize under a hovering pointer", run: (v, o, k) => (v.key(o), v.hover(k), v.resize(12), o)},
    ];
    const centre = (v: ReturnType<typeof visit>, i: number) => {
        const r = v.labels[i].getBoundingClientRect();
        return `${r.left + r.width / 2}px`;
    };
    for (const c of cells) {
        it(`moves the thumb with the readout: ${c.input} x ${c.event}`, () => {
            const v = visit({hoverable: c.hoverable ?? true});
            const o = v.picked();
            const k = o > 26 ? 10 : 40;
            const want = c.run(v, o, k, k + 5);
            expect(want, "the thumb left the picked week while the keys arrived").not.toBe(-1);
            expect(want, "the browser's click checked another week than the one picked").not.toBe(-2);
            expect(want, "a cancelled click must still give the picked week the focus the label would have").not.toBe(-3);
            expect(want, "a drag's lift left the week under it unpicked").not.toBe(-4);
            expect(want, "a second pointer took over the gesture the first one owns").not.toBe(-5);
            expect(v.thumb(), `the thumb is under week ${want}`).toBe(centre(v, want));
            expect(v.shown(), `the readout shows week ${want}`).toBe(want);
        });
    }

    it("writes the thumb in one place, so no handler can place it by a rule of its own", () => {
        const {src} = visit();
        expect(src.match(/\.style\.left\s*=/g)?.length, "more than one write to the thumb").toBe(1);
    });

    // Codex, PR 405 at add430b: half of a chart taller than twice the viewport is never in view at once.
    it("draws the bars in once a chart taller than the screen fills half of it", () => {
        const tall = visit({motion: true});
        expect(tall.scrub.classList.contains("armed"), "motion allowed: the draw-in is armed").toBe(true);
        for (const seen of [50, 150, 320]) tall.view(1000, 320, seen);
        expect(tall.scrub.classList.contains("drawn"), "a 1000px chart in a 320px screen stayed at zero").toBe(true);

        const short = visit({motion: true});
        short.view(200, 800, 40);
        expect(short.scrub.classList.contains("drawn"), "a short chart waits for half of itself").toBe(false);
        short.view(200, 800, 120);
        expect(short.scrub.classList.contains("drawn")).toBe(true);
    });
});
