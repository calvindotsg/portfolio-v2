import {parseHTML} from "linkedom";
import {describe, expect, it} from "vitest";

import {switchTheme} from "../src/lib/theme";

/**
 * WHAT THIS SUITE IS FOR: a switch between light and dark changes the whole page as one. Each element that
 * eased its own colours did it on its own curve, so the buttons stayed light while the page went dark. Now
 * no element eases during a switch, and where the browser can, one cross-fade covers the whole page.
 */
function page(viewTransitions: boolean, reduced = false) {
    const {document} = parseHTML("<html data-theme=\"light\"><body></body></html>");
    const root = document.documentElement;
    Object.defineProperty(document, "defaultView", {value: {matchMedia: () => ({matches: reduced})}});
    const seen: string[] = [];
    let finish = () => {};
    const note = (what: string) => seen.push(`${what}:${root.hasAttribute("data-switching") ? "still" : "easing"}`);
    if (viewTransitions) {
        Object.assign(document, {startViewTransition: (update: () => void) => {
            seen.push("fade");
            update();
            return {ready: Promise.resolve(), finished: new Promise<void>((done) => finish = done)};
        }});
    }
    switchTheme(document as unknown as Document, () => note("apply"));
    return {seen, root, finish: async () => {
        finish();
        await new Promise((done) => setTimeout(done));
    }};
}

describe("a switch between light and dark", () => {
    it("cross-fades the whole page once, with every element's own easing off until the fade ends", async () => {
        const {seen, root, finish} = page(true);
        expect(seen).toEqual(["fade", "apply:still"]);
        expect(root.hasAttribute("data-switching")).toBe(true);
        await finish();
        expect(root.hasAttribute("data-switching")).toBe(false);
    });

    it.each([["without view transitions", false, false], ["for a reader who asks for less motion", true, true]])(
        "changes everything at once %s", (_, viewTransitions, reduced) => {
            const {seen, root} = page(viewTransitions, reduced);
            expect(seen).toEqual(["apply:still"]);
            expect(root.hasAttribute("data-switching")).toBe(false);
        });
});
