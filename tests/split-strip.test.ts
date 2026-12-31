import {readFileSync} from "node:fs";
import {Event as DomEvent, parseHTML} from "linkedom";
import {describe, expect, it} from "vitest";
import {decl, pageCss, parseRules} from "./helpers/css";

/**
 * WHAT THIS SUITE IS FOR: an event's splits as they ship, its own script run over its own markup out of `dist/`. A finisher
 * patch and the 52 weeks are read by one hover rule (`src/lib/scrub.ts`); what differs is what the splits do with it, a
 * slider whose value a hover must not change.
 *
 * The one strip under test is laid out 10px a bar from x = 0: its figures' row from y = 0, its bars under them, its rail
 * to y = 60, and the words of its axis below that.
 */
// A finished year, by its own address: /training/ itself holds no event from 1 January until the new year has one.
const PAGE = "dist/training/2026/index.html";

const visit = () => {
    const html = readFileSync(PAGE, "utf8");
    const src = [...html.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)]
        .map((m) => m[1]).find((s) => s.includes("[data-scrub]"));
    if (src === undefined) throw new Error("the splits' script is not inlined in the training page");
    const {document, window} = parseHTML(html);
    const strips = [...document.querySelectorAll<HTMLElement>("[data-scrub]")];
    const strip = strips.find((s) => s.querySelectorAll("[data-reads]").length >= 8)!;
    const box = strip.parentElement!;
    const bars = [...strip.querySelectorAll<HTMLElement>("[data-reads]")];
    let barW = 10;
    const width = bars.length * barW;
    let top = 0;
    const rects = (el: Element) => {
        const at = bars.indexOf(el as HTMLElement);
        if (at >= 0) return {left: at * barW, width: barW};
        if (el.classList.contains("tags")) return {left: 0, width, top, bottom: top + 10};
        if (el.classList.contains("rail")) return {left: 0, width, top: top + 50, bottom: top + 60};
        return {left: 0, width, top: top + 10, bottom: top + 45};
    };
    const lay = <T extends Element>(el: T): T => Object.assign(el, {getBoundingClientRect: () => rects(el) as DOMRect});
    for (const el of document.querySelectorAll("*")) lay(el);
    const make = document.createElement.bind(document);
    document.createElement = ((tag: string) => lay(make(tag))) as typeof document.createElement;
    let active: Element | null = null;
    let visible = false;
    Object.defineProperty(document, "activeElement", {get: () => active, configurable: true});
    const own = strip.matches.bind(strip);
    Object.defineProperty(strip, "matches", {value: (s: string) => (s === ":focus-visible" ? active === strip && visible : own(s))});
    for (const s of strips) Object.assign(s, {setPointerCapture: () => {}});
    const resized: (() => void)[] = [];
    class Quiet {
        constructor(cb: () => void) {
            resized.push(cb);
        }

        observe() {}
    }
    // the text a drag has selected, where a test says one has
    let selected = false;
    (document as unknown as {getSelection: () => unknown}).getSelection = () => ({
        isCollapsed: !selected, anchorNode: box.querySelector(".tags"), getRangeAt: () => ({getClientRects: () => []}),
    });
    new Function("document", "window", "ResizeObserver", "Event", src)(document, window, Quiet, DomEvent);
    const rail = box.querySelector<HTMLElement>(".rail")!;
    Object.assign(rail, {setPointerCapture: () => {}});

    const fire = (el: Element, type: string, x: number, y = 30, {kind = "mouse", buttons = 0, button = 0} = {}) => {
        const e = new DomEvent(type, {bubbles: true, cancelable: true});
        Object.assign(e, {clientX: x, clientY: y, pointerType: kind, pointerId: 1, button, buttons, detail: 1});
        return el.dispatchEvent(e as unknown as Event);
    };
    /** Focus taken off the strip, where it has it. */
    const blur = () => {
        if (active !== strip) return;
        active = null;
        strip.dispatchEvent(new DomEvent("blur") as unknown as Event);
    };
    /** The part of the strip's box drawn at a height: the figures' row, the bars, the gap under them, or the rail. */
    const partAt = (y: number) => y < 10 ? box.querySelector(".tags")! : y < 45 ? strip : y < 50 ? box : rail;
    /** A mouse resting at a place in the strip's own box, on whatever part is drawn there. */
    const hover = (bar: number, y = 30) => fire(partAt(y), "pointermove", bar * barW + 5, y);
    const leave = () => fire(box, "pointerleave", -5, -5);
    /** Focus as the keys give it, or as a pointer's press does (`byKeys` false). */
    const focus = (byKeys = true) => {
        active = strip;
        visible = byKeys;
        strip.dispatchEvent(new DomEvent("focus") as unknown as Event);
    };
    /** The window changes size: every bar is `w` wide now. */
    const resize = (w: number) => {
        barW = w;
        resized.forEach((cb) => cb());
    };
    const select = (on: boolean) => {
        selected = on;
    };
    const key = (name: string) => {
        const e = new DomEvent("keydown", {bubbles: true, cancelable: true});
        Object.assign(e, {key: name});
        strip.dispatchEvent(e as unknown as Event);
    };
    const scroll = (to: number) => {
        top = to;
        window.dispatchEvent(new DomEvent("scroll") as unknown as Event);
    };
    /** The bar the caption's line reads, or "caption" when the caption has its own words. */
    const reads = () => {
        const readout = box.querySelector<HTMLElement>(".readout")!;
        return readout.hidden ? "caption" : bars.findIndex((b) => b.dataset.reads === readout.textContent);
    };
    const thumb = () => (parseFloat(box.querySelector<HTMLElement>(".thumb")!.style.left) - 5) / 10;
    const value = () => Number(strip.getAttribute("aria-valuenow")) - 1;
    const lit = () => bars.findIndex((b) => b.hasAttribute("data-on"));
    return {strip, box, rail, fire, partAt, hover, leave, focus, blur, resize, select, key, scroll, reads, thumb, value, lit};
};

describe("an event's splits under a mouse", () => {
    it.each([["the figures above the bars", 5], ["the bars' box", 30], ["the rail", 55]])("reads the bar nearest in x over %s", (_, y) => {
        const v = visit();
        v.hover(3, y);
        expect([v.reads(), v.thumb(), v.lit()]).toEqual([3, 3, 3]);
    });

    it("reads nothing below the rail", () => {
        const v = visit();
        v.hover(3, 80);
        expect(v.reads()).toBe("caption");
    });

    it("previews without changing the slider's value, and puts the pick back as the mouse leaves", () => {
        const v = visit();
        v.hover(3);
        expect(v.value(), "a hover is a preview").toBe(0);
        v.leave();
        expect([v.reads(), v.thumb(), v.value()]).toEqual(["caption", 0, 0]);
    });

    /** A mouse press and lift at a bar, at a height in the strip's box, and the click that follows it. */
    const click = (v: ReturnType<typeof visit>, bar: number, y = 30) => {
        v.hover(bar, y);
        const [el, x] = [v.partAt(y), bar * 10 + 5];
        v.fire(el, "pointerdown", x, y, {buttons: 1});
        v.fire(el, "pointerup", x, y);
        v.fire(el, "click", x, y);
    };
    const press = (v: ReturnType<typeof visit>, on: "Escape" | "elsewhere", {kind = "mouse", button = 0} = {}) => {
        const doc = v.strip.ownerDocument;
        const e = new DomEvent(on === "Escape" ? "keydown" : "pointerdown", {bubbles: true, cancelable: true});
        Object.assign(e, on === "Escape" ? {key: on} : {pointerType: kind, button, buttons: 1, clientX: 5000, clientY: 5000});
        doc.body.dispatchEvent(e as unknown as Event);
    };

    it("leaves nothing on Escape, though the mouse still rests on another bar", () => {
        const v = visit();
        click(v, 4);
        v.hover(6);
        press(v, "Escape");
        expect([v.reads(), v.thumb(), v.lit()]).toEqual(["caption", 4, -1]);
        v.hover(7);
        expect(v.reads(), "and the next move reads again").toBe(7);
    });

    it.each([["the figures' row", 5], ["the gap above the rail", 47]])("keeps the bar it is showing on a click in %s", (_, y) => {
        const v = visit();
        click(v, 2);
        click(v, 6, y);
        v.leave();
        expect([v.reads(), v.thumb(), v.value()]).toEqual([6, 6, 6]);
    });

    it("neither picks nor clears on a press that selects text there", () => {
        const v = visit();
        click(v, 2);
        v.hover(6, 5);
        const tags = v.partAt(5);
        v.fire(tags, "pointerdown", 65, 5, {buttons: 1});
        v.fire(tags, "pointermove", 105, 5, {buttons: 1});
        v.select(true);
        v.fire(tags, "pointerup", 105, 5);
        v.fire(tags, "click", 105, 5);
        v.select(false);
        v.leave();
        expect([v.reads(), v.value()]).toEqual([2, 2]);
    });

    it.each([2, 1])("changes nothing on a press of button %i, in the strip or elsewhere", (button) => {
        const fresh = visit();
        fresh.hover(5);
        fresh.fire(fresh.strip, "pointerdown", 55, 30, {button, buttons: 2});
        fresh.focus(false);
        expect([fresh.reads(), fresh.thumb()]).toEqual([5, 5]);
        fresh.leave();
        expect(fresh.reads()).toBe("caption");
        const held = visit();
        click(held, 4);
        press(held, "elsewhere", {button});
        expect(held.reads()).toBe(4);
    });

    /** Focus where a press leaves it, as a browser moves it: onto the strip, or off it. */
    const moveFocus = (v: ReturnType<typeof visit>, to: Element) => {
        if (to === v.strip) v.focus(false);
        else v.blur();
    };
    /**
     * A press and lift on a part of the chart or on the page, with the focus it moves: a mouse moves it as the button
     * lands, unless the press was cancelled; a finger moves it after the lift.
     */
    const tap = (v: ReturnType<typeof visit>, el: Element, {kind = "mouse", button = 0, x = 65, y = 30} = {}) => {
        const cancelled = !v.fire(el, "pointerdown", x, y, {kind, button, buttons: 1});
        if (kind === "mouse" && !cancelled) moveFocus(v, el);
        v.fire(el, "pointerup", x, y, {kind, button});
        if (kind === "touch") moveFocus(v, el);
    };
    const keptBy = {
        "a mouse": (v: ReturnType<typeof visit>) => {
            click(v, 4);
            v.leave();
        },
        "the keys": (v: ReturnType<typeof visit>) => {
            v.focus();
            for (let i = 0; i < 4; i++) v.key("ArrowRight");
        },
        "a finger": (v: ReturnType<typeof visit>) => tap(v, v.strip, {kind: "touch", x: 45}),
    };

    describe.each(Object.keys(keptBy) as (keyof typeof keptBy)[])("a bar kept by %s", (by) => {
        it.each([2, 1])("outlives a press of button %i on the bars and then one off them", (button) => {
            const v = visit();
            keptBy[by](v);
            tap(v, v.strip, {button, x: 45});
            tap(v, v.partAt(5), {button, y: 5});
            tap(v, v.strip.ownerDocument.body, {button, x: 5000, y: 5000});
            v.leave();
            expect(v.reads()).toBe(4);
        });

        it("outlives a mouse drag on the figures' row", () => {
            const v = visit();
            keptBy[by](v);
            const tags = v.partAt(5);
            v.fire(tags, "pointerdown", 15, 5, {buttons: 1});
            moveFocus(v, tags);
            v.fire(tags, "pointermove", 65, 5, {buttons: 1});
            v.select(true);
            v.fire(tags, "pointerup", 65, 5);
            v.fire(tags, "click", 65, 5);
            v.leave();
            expect(v.reads()).toBe(4);
        });
    });

    it("keeps the bar a finger taps on the rail while the strip has focus", () => {
        const v = visit();
        keptBy["a finger"](v);
        tap(v, v.rail, {kind: "touch", x: 75, y: 55});
        expect(v.reads()).toBe(7);
    });

    it("lets a held bar go as the keys leave the strip, after a press too", () => {
        const v = visit();
        keptBy["a finger"](v);
        const e = new DomEvent("keydown", {bubbles: true});
        Object.assign(e, {key: "Tab"});
        v.strip.dispatchEvent(e as unknown as Event);
        v.blur();
        expect(v.reads()).toBe("caption");
    });

    it("picks nothing on a click below the rail, on the words of its axis", () => {
        const v = visit();
        click(v, 4);
        v.hover(6, 80);
        v.fire(v.box, "pointerdown", 65, 80, {buttons: 1});
        v.fire(v.box, "pointerup", 65, 80);
        v.fire(v.box, "click", 65, 80);
        v.leave();
        expect([v.reads(), v.value()]).toEqual(["caption", 4]);
    });

    it("still lets a held bar go on a finger's tap on the figures' row, as before", () => {
        const v = visit();
        click(v, 4);
        v.fire(v.partAt(5), "pointerdown", 65, 5, {kind: "touch", buttons: 1});
        expect(v.reads()).toBe("caption");
    });

    it("reads the slid bar during a slide that began on a previewed one", () => {
        const v = visit();
        v.hover(2);
        v.fire(v.strip, "pointerdown", 25, 30, {buttons: 1});
        v.fire(v.strip, "pointermove", 65, 30, {buttons: 1});
        expect([v.reads(), v.thumb(), v.value()]).toEqual([6, 6, 6]);
    });

    it("shows the picked bar when the keys arrive", () => {
        const v = visit();
        v.focus();
        expect([v.reads(), v.thumb()]).toEqual([0, 0]);
    });

    it("reads the bar now under a still mouse when the strip changes size", () => {
        const v = visit();
        v.hover(6);
        v.resize(20);
        expect([v.reads(), v.thumb()]).toEqual([3, (3 * 20 + 10 - 5) / 10]);
    });

    it("says no short month on any ride strip's slider", () => {
        const {strip} = visit();
        const spoken = [...strip.ownerDocument.querySelectorAll("[data-spoken]")].map((b) => b.getAttribute("data-spoken")!);
        expect(spoken.some((s) => /\b(January|July|August|October|December)\b/.test(s)), "a dated ride is read").toBe(true);
        expect(spoken.filter((s) => /\b(Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\b/.test(s))).toEqual([]);
        expect(spoken.filter((s) => /,\S/.test(s)), "a comma is followed by a space").toEqual([]);
    });

    it("holds a clicked bar after the mouse has left, and previews another over it", () => {
        const v = visit();
        click(v, 4);
        v.leave();
        expect([v.reads(), v.thumb(), v.lit(), v.value()]).toEqual([4, 4, 4, 4]);
        v.hover(6);
        expect([v.reads(), v.value()]).toEqual([6, 4]);
        v.leave();
        expect([v.reads(), v.thumb()]).toEqual([4, 4]);
    });

    it.each(["Escape", "elsewhere"] as const)("lets a held bar go on %s, with no keyboard focus on the strip", (on) => {
        const v = visit();
        click(v, 4);
        v.leave();
        press(v, on);
        expect([v.reads(), v.value()]).toEqual(["caption", 4]);
    });

    it("says the slider's value in full words, and shows it short", () => {
        const v = visit();
        v.hover(3);
        click(v, 3);
        expect(v.strip.getAttribute("aria-valuetext")).toMatch(/^kilometres? \d|, kilometres? \d/);
        expect(v.strip.getAttribute("aria-valuetext")).not.toMatch(/\bkm\b|\//);
        expect(v.box.querySelector(".readout")!.textContent).toMatch(/\bkm\b/);
    });

    it("lets the keys win while they hold a bar", () => {
        const v = visit();
        v.focus();
        v.key("ArrowRight");
        v.hover(5);
        expect([v.reads(), v.thumb(), v.value()]).toEqual([1, 1, 1]);
    });

    it("stays right when the page scrolls under a still mouse", () => {
        const v = visit();
        v.hover(3);
        v.scroll(200);
        expect(v.reads()).toBe("caption");
        v.scroll(0);
        expect([v.reads(), v.thumb()]).toEqual([3, 3]);
    });

    it("keeps a finger's reading after the finger has gone", () => {
        const v = visit();
        v.fire(v.strip, "pointerdown", 35, 30, {kind: "touch", buttons: 1});
        v.fire(v.strip, "pointerup", 35, 30, {kind: "touch"});
        v.fire(v.box, "pointerleave", 35, 30, {kind: "touch"});
        expect([v.reads(), v.thumb(), v.value()]).toEqual([3, 3, 3]);
    });
});

describe("an event's splits while one is read", () => {
    it("fades the other bars to 0.35, so each still stands against the patch", () => {
        const faded = parseRules(pageCss(PAGE))
            .filter((r) => r.selectors.some((s) => /data-reading/.test(s) && /\.bar(\[[^\]]*\])?$/.test(s)))
            .map((r) => decl(r.body, "opacity"));
        expect(faded).toEqual([".35"]);
    });
});
