import {parseHTML} from "linkedom";
import {describe, expect, it} from "vitest";

import {nearest, onSlide} from "../src/lib/scrub";

/**
 * WHAT THIS SUITE IS FOR: the gesture both sliding charts share (`src/lib/scrub.ts`), step by step, on a bare rail.
 * `year-scrub.test.ts` runs the 52 weeks' whole script; an event's splits had no test of a press at all, and a second
 * finger used to take their thumb from the first. Each case is what a hand does and the places it picks, so a change
 * to the gesture shows here for both charts at once.
 */
type Step = [type: string, x: number, over?: {y?: number, id?: number, kind?: string, button?: number, buttons?: number}];

function slide(steps: Step[]) {
    const {document, Event} = parseHTML("<html><body><i></i></body></html>");
    const rail = document.querySelector("i")! as unknown as HTMLElement;
    rail.setPointerCapture = () => {};
    const picks: number[] = [], idle: number[] = [];
    const shut = onSlide([rail], {pick: (x) => picks.push(x), idle: (e) => idle.push(e.clientX)});
    for (const [type, x, {y = 0, id = 1, kind = "touch", button = 0, buttons = 1} = {}] of steps) {
        rail.dispatchEvent(Object.assign(new Event(`pointer${type}`, {bubbles: true, cancelable: true}),
            {clientX: x, clientY: y, pointerId: id, pointerType: kind, button, buttons}));
    }
    return {picks, idle, shut: [...shut]};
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

    it("hands on a move that belongs to no slide", () => {
        expect(slide([["move", 5, mouse], ["down", 10, mouse], ["move", 20, mouse]]).idle).toEqual([5]);
    });

    it("means the bar whose middle is nearest", () => {
        const bars = [0, 10, 20].map((left) => ({getBoundingClientRect: () => ({left, width: 10})}) as Element);
        expect([-50, 9, 11, 24, 400].map((x) => nearest(bars, x))).toEqual([0, 0, 1, 2, 2]);
    });
});

/**
 * A `touchmove` after each pointer step, as the browser sends it, and whether the page was stopped from
 * scrolling. WebKit lets a slide that drifts down scroll the page under `pan-y` (bugs.webkit.org 232545).
 */
function held(steps: Step[], fingers = 1): boolean[] {
    const {document, Event} = parseHTML("<html><body><i></i></body></html>");
    const rail = document.querySelector("i")! as unknown as HTMLElement;
    rail.setPointerCapture = () => {};
    onSlide([rail], {pick: () => {}});
    return steps.map(([type, x, {y = 0, id = 1, kind = "touch"} = {}]) => {
        rail.dispatchEvent(Object.assign(new Event(`pointer${type}`, {bubbles: true, cancelable: true}),
            {clientX: x, clientY: y, pointerId: id, pointerType: kind, button: 0, buttons: 1}));
        const touch = Object.assign(new Event("touchmove", {bubbles: true, cancelable: true}), {touches: Array(fingers)});
        rail.dispatchEvent(touch);
        return touch.defaultPrevented;
    });
}

describe("a slide that drifts down", () => {
    it("keeps the page still from the move that makes it a slide until the lift", () => {
        expect(held([["down", 10], ["move", 30], ["move", 36, {y: 80}], ["up", 40, {y: 90}]])).toEqual([false, true, true, false]);
    });

    it("leaves a move that starts downward to scroll the page", () => {
        expect(held([["down", 10], ["move", 12, {y: 40}], ["move", 60, {y: 60}]])).toEqual([false, false, false]);
    });

    it("leaves two fingers to pinch", () => {
        expect(held([["down", 10], ["move", 30], ["move", 60]], 2)).toEqual([false, false, false]);
    });

    it("gives the page back when the browser takes the gesture", () => {
        expect(held([["down", 10], ["move", 30], ["cancel", 30], ["move", 60]])).toEqual([false, true, false, false]);
    });
});
