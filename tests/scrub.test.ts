import {parseHTML} from "linkedom";
import {afterEach, describe, expect, it, vi} from "vitest";

import {nearest, onHover, onSlide} from "../src/lib/scrub";

/**
 * WHAT THIS SUITE IS FOR: the gesture both sliding charts share (`src/lib/scrub.ts`), step by step, on a bare rail.
 * `year-scrub.test.ts` runs the 52 weeks' whole script; an event's splits had no test of a press at all, and a second
 * finger used to take their thumb from the first. Each case is what a hand does and the places it picks, so a change
 * to the gesture shows here for both charts at once.
 */
type Step = [type: string, x: number, over?: {y?: number, id?: number, kind?: string, button?: number, buttons?: number}];

function slide(steps: Step[], fingers = 1) {
    const {document, Event} = parseHTML("<html><body><i></i></body></html>");
    const rail = document.querySelector("i")! as unknown as HTMLElement;
    rail.setPointerCapture = () => {};
    const picks: number[] = [], held: boolean[] = [];
    const shut = onSlide([rail], {pick: (x) => picks.push(x)});
    for (const [type, x, {y = 0, id = 1, kind = "touch", button = 0, buttons = 1} = {}] of steps) {
        rail.dispatchEvent(Object.assign(new Event(`pointer${type}`, {bubbles: true, cancelable: true}),
            {clientX: x, clientY: y, pointerId: id, pointerType: kind, button, buttons}));
        // the touchmove the browser sends beside each step
        const touch = Object.assign(new Event("touchmove", {bubbles: true, cancelable: true}), {touches: Array(fingers)});
        rail.dispatchEvent(touch);
        held.push(touch.defaultPrevented);
    }
    return {picks, shut: [...shut], held};
}
const mouse = {kind: "mouse"};

describe("a slide along a chart", () => {
    it.each<[string, Step[], number[]]>([
        ["a mouse picks where it is pressed, as it moves and where it lifts", [["down", 10, mouse], ["move", 40, mouse], ["up", 50, mouse]], [10, 40, 50]],
        ["a mouse whose button came up elsewhere stops picking", [["down", 10, mouse], ["move", 40, {...mouse, buttons: 0}], ["move", 60, mouse]], [10]],
        ["a right press picks nothing", [["down", 10, {...mouse, button: 2}], ["up", 10, {...mouse, button: 2}]], []],
        ["a tap picks where it lifts", [["down", 10], ["up", 12]], [12]],
        ["a finger picks once it has gone sideways", [["down", 10], ["move", 15], ["move", 30], ["up", 45]], [30, 45]],
        ["a finger that goes up or down scrolls the page", [["down", 10], ["move", 12, {y: 20}], ["move", 60, {y: 40}], ["up", 60, {y: 40}]], []],
        ["a gesture the browser took back is over", [["down", 10], ["move", 30], ["cancel", 30], ["move", 60]], [30]],
        ["a second finger cannot take it over", [["down", 10], ["move", 30], ["down", 90, {id: 2}], ["move", 95, {id: 2}], ["up", 95, {id: 2}], ["move", 40]], [30, 40]],
    ])("%s", (_, steps, picks) => {
        expect(slide(steps).picks).toEqual(picks);
    });

    it("says which pointers it shut out, and forgets one that is cancelled", () => {
        expect(slide([["down", 10], ["down", 90, {id: 2}]]).shut).toEqual([2]);
        expect(slide([["down", 10], ["down", 90, {id: 2}], ["cancel", 90, {id: 2}]]).shut).toEqual([]);
    });

    it("means the bar whose middle is nearest", () => {
        const bars = [0, 10, 20].map((left) => ({getBoundingClientRect: () => ({left, width: 10})}) as Element);
        expect([-50, 9, 11, 24, 400].map((x) => nearest(bars, x))).toEqual([0, 0, 1, 2, 2]);
    });
});

/**
 * The chart is 30px wide, three bars of 10px, from the top of its first part (y 0) to the foot of its last (y 40).
 */
function chart() {
    const {document, window, Event} = parseHTML("<html><body><div><i></i><b></b></div></body></html>");
    vi.stubGlobal("window", window);
    const box = document.querySelector("div")! as unknown as HTMLElement;
    const [top, foot] = [box.querySelector("i")!, box.querySelector("b")!];
    top.getBoundingClientRect = () => ({left: 0, width: 30, top: 0}) as DOMRect;
    foot.getBoundingClientRect = () => ({bottom: 40}) as DOMRect;
    const bars = [0, 10, 20].map((left) => ({getBoundingClientRect: () => ({left, width: 10})}) as Element);
    let selection: {inside: boolean, rect: object} | undefined;
    (document as unknown as {getSelection: () => unknown}).getSelection = () => selection === undefined ? {isCollapsed: true} : {
        isCollapsed: false, anchorNode: selection.inside ? top : document.body,
        getRangeAt: () => ({getClientRects: () => [selection!.rect]}),
    };
    const hover = onHover(box, top, foot, bars, () => {}, () => {});
    /** A button lifting anywhere on the page. */
    const release = () => document.dispatchEvent(new Event("pointerup", {bubbles: true}));
    const fire = (type: string, x: number, y = 5, {kind = "mouse", buttons = 0} = {}) =>
        box.dispatchEvent(Object.assign(new Event(`pointer${type}`, {bubbles: true}), {clientX: x, clientY: y, pointerType: kind, buttons}));
    const select = (rect: {left: number, right: number, top: number, bottom: number} | undefined, inside = true) => {
        selection = rect === undefined ? undefined : {inside, rect};
    };
    return {hover, fire, select, release};
}

describe("a hover over a chart", () => {
    afterEach(() => vi.unstubAllGlobals());

    it("reads the bar nearest in x anywhere from the top of its first part to the foot of its last", () => {
        const {hover, fire} = chart();
        for (const [x, y, bar] of [[2, 0, 0], [10, 20, 0], [11, 39, 1], [25, 1, 2]]) {
            fire("move", x, y);
            expect(hover.bar(), `${x},${y}`).toBe(bar);
        }
        fire("move", 25, 41);
        expect(hover.bar(), "below the chart").toBeUndefined();
    });

    it.each(["mouse", "pen"])("reads nothing once a %s has left", (kind) => {
        const {hover, fire} = chart();
        fire("move", 25, 5, {kind});
        expect(hover.bar()).toBe(2);
        fire("leave", 25, 90, {kind});
        expect(hover.bar()).toBeUndefined();
    });

    it("reads nothing from a finger", () => {
        const {hover, fire} = chart();
        fire("over", 25, 5, {kind: "touch"});
        fire("move", 25, 5, {kind: "touch"});
        expect(hover.bar()).toBeUndefined();
    });

    it("holds the reading while a mouse button is down", () => {
        const {hover, fire} = chart();
        fire("move", 2);
        fire("down", 2, 5, {buttons: 1});
        fire("move", 25, 5, {buttons: 1});
        fire("leave", 45, 5, {buttons: 1});
        expect(hover.bar()).toBe(0);
        fire("up", 25);
        fire("move", 25);
        expect(hover.bar(), "the button is up again").toBe(2);
    });

    it("holds the reading while the pointer is inside selected text, and reads again once it is cleared", () => {
        const {hover, fire, select} = chart();
        fire("move", 2);
        select({left: 0, right: 30, top: 0, bottom: 10});
        fire("move", 25, 5);
        expect(hover.bar(), "moving over the selection").toBe(0);
        fire("move", 25, 30);
        expect(hover.bar(), "below the selection the chart still reads").toBe(2);
        fire("move", 2);
        select(undefined);
        fire("move", 25);
        expect(hover.bar(), "the selection is cleared").toBe(2);
    });

    it("is not held by text selected somewhere else on the page", () => {
        const {hover, fire, select} = chart();
        select({left: 0, right: 30, top: 0, bottom: 10}, false);
        fire("move", 25);
        expect(hover.bar()).toBe(2);
    });

    // `drop` then `refresh` asks whether the module still takes a button to be down, with no move to tell it
    it.each<[string, (c: ReturnType<typeof chart>) => void, number | undefined]>([
        ["a press holds it before any move", ({fire}) => fire("down", 2, 5, {buttons: 1}), undefined],
        ["the lift ends the hold before any move", ({fire}) => {
            fire("down", 2, 5, {buttons: 1});
            fire("up", 2);
        }, 0],
    ])("knows the button: %s", (_, act, bar) => {
        const c = chart();
        c.fire("move", 2);
        act(c);
        c.hover.drop();
        c.hover.refresh();
        expect(c.hover.bar()).toBe(bar);
    });

    it("puts the reading away when the button lifts, after being dragged out of the chart", () => {
        const {hover, fire, release} = chart();
        fire("move", 25);
        fire("leave", 45, 5, {buttons: 1});
        expect(hover.bar(), "still held while the button is down").toBe(2);
        release();
        expect(hover.bar()).toBeUndefined();
    });
});

/**
 * WebKit lets a slide that drifts down scroll the page under `pan-y` (bugs.webkit.org 232545), so `held` says which of
 * the `touchmove`s that follow each step were stopped from scrolling.
 */
describe("a slide that drifts down", () => {
    it("keeps the page still from the move that makes it a slide until the lift", () => {
        expect(slide([["down", 10], ["move", 30], ["move", 36, {y: 80}], ["up", 40, {y: 90}]]).held).toEqual([false, true, true, false]);
    });

    it("leaves a move that starts downward to scroll the page", () => {
        expect(slide([["down", 10], ["move", 12, {y: 40}], ["move", 60, {y: 60}]]).held).toEqual([false, false, false]);
    });

    it("leaves two fingers to pinch", () => {
        expect(slide([["down", 10], ["move", 30], ["move", 60]], 2).held).toEqual([false, false, false]);
    });

    it("gives the page back when the browser takes the gesture", () => {
        expect(slide([["down", 10], ["move", 30], ["cancel", 30], ["move", 60]]).held).toEqual([false, true, false, false]);
    });
});
