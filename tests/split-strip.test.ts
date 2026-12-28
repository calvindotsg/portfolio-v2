import {readFileSync} from "node:fs";
import {Event as DomEvent, parseHTML} from "linkedom";
import {describe, expect, it} from "vitest";

/**
 * WHAT THIS SUITE IS FOR: an event's splits as they ship, its own script run over its own markup out of `dist/`. A finisher
 * patch and the 52 weeks are read by one hover rule (`src/lib/scrub.ts`); what differs is what the splits do with it, a
 * slider whose value a hover must not change.
 *
 * The one strip under test is laid out 10px a bar from x = 0: its figures' row from y = 0, its bars under them, its rail
 * to y = 60, and the words of its axis below that.
 */
const PAGE = "dist/training/index.html";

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
    const width = bars.length * 10;
    let top = 0;
    const rects = (el: Element) => {
        const at = bars.indexOf(el as HTMLElement);
        if (at >= 0) return {left: at * 10, width: 10};
        if (el.classList.contains("tags")) return {left: 0, width, top, bottom: top + 10};
        if (el.classList.contains("rail")) return {left: 0, width, top: top + 50, bottom: top + 60};
        return {left: 0, width, top: top + 10, bottom: top + 50};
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
    class Quiet {
        observe() {}
    }
    new Function("document", "window", "ResizeObserver", "Event", src)(document, window, Quiet, DomEvent);
    const rail = box.querySelector<HTMLElement>(".rail")!;
    Object.assign(rail, {setPointerCapture: () => {}});

    const fire = (el: Element, type: string, x: number, y = 30, {kind = "mouse", buttons = 0} = {}) => {
        const e = new DomEvent(type, {bubbles: true, cancelable: true});
        Object.assign(e, {clientX: x, clientY: y, pointerType: kind, pointerId: 1, button: 0, buttons});
        el.dispatchEvent(e as unknown as Event);
    };
    /** A mouse resting at a place in the strip's own box, on whatever part is drawn there. */
    const hover = (bar: number, y = 30) => fire(y >= 50 && y <= 60 ? rail : strip, "pointermove", bar * 10 + 5, y);
    const leave = () => fire(box, "pointerleave", -5, -5);
    const focus = () => {
        active = strip;
        visible = true;
        strip.dispatchEvent(new DomEvent("focus") as unknown as Event);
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
    return {strip, box, rail, fire, hover, leave, focus, key, scroll, reads, thumb, value, lit};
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

    const click = (v: ReturnType<typeof visit>, bar: number) => {
        v.hover(bar);
        v.fire(v.strip, "pointerdown", bar * 10 + 5, 30, {buttons: 1});
        v.fire(v.strip, "pointerup", bar * 10 + 5);
    };
    const press = (v: ReturnType<typeof visit>, on: "Escape" | "elsewhere") => {
        const doc = v.strip.ownerDocument;
        const e = new DomEvent(on === "Escape" ? "keydown" : "pointerdown", {bubbles: true, cancelable: true});
        Object.assign(e, on === "Escape" ? {key: on} : {pointerType: "mouse", button: 0, buttons: 1});
        doc.body.dispatchEvent(e as unknown as Event);
    };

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
