import {describe, expect, it} from "vitest";
import {readFileSync} from "node:fs";
import {parseHTML} from "linkedom";

import {decl, isKeyframeStep, pageCss, parseRules, structuralSelector} from "./helpers/css";

/**
 * A home block takes its content's height, and nothing inside one caps it in a unit the
 * reader's text size cannot move.
 *
 * THE FILE'S NAME IS HISTORY. It guarded the bento grid's cards: at the large breakpoint
 * every card's grid area was taller than its content, a grid item stretches to fill its
 * area, and the difference showed up as an empty band under the last line (63px on a
 * goal card, 111px on a role card). The fix was `align-self: start` and a block-size cap
 * on every card, and this file held both, plus the heading space, the corner marks and the
 * clipping that went with them. The C2 home page has no grid areas of that kind and no
 * cards: two independent flex columns (`.home-col`) hold the blocks (`.who`,
 * `.deck`, `.year`) and `.work` sits under both, each as tall as its content. The
 * band cannot exist, so the stretch and cap assertions went with it, as did the heading,
 * corner-mark and clipping ones that only the cards had.
 *
 * WHAT STAYS IS THE ARGUMENT THE CAP ASSERTION WAS BUILT ON. Everything inside a block is
 * sized in text, so an absolute height inside one is a budget the reader's font size cannot
 * move: the type grows, the box does not, and the difference is overlap or deleted ink.
 * The page-level half (no ceiling on `<main>`, the wrappers or the blocks, no clipping)
 * lives in page-fit.test.ts.
 *
 * WHAT THIS FILE CANNOT DO. linkedom parses, it does not lay out; this reads the emitted
 * sheet and the built markup, nothing more, so a rendered height is not measured here.
 */
describe("nothing inside a home block is capped in a unit the reader's text size cannot move", () => {
    const css = pageCss();
    const {document} = parseHTML(readFileSync("dist/index.html", "utf8"));
    const rules = parseRules(css);

    /**
     * Every rule that can reach `el`, at any at-rule depth. See page-fit.test.ts.
     *
     * Each selector is matched against the document ONCE and the result inverted, as
     * icon-alignment.test.ts does. Asking the document again per element is quadratic in the
     * page: the 52-week chart's markup took this file from seconds to 166s, past the timeout.
     */
    const reach = new Map<Element, Set<(typeof rules)[number]>>();
    for (const rule of rules) {
        if (isKeyframeStep(rule)) continue;
        for (const selector of rule.selectors) {
            const structural = structuralSelector(selector);
            if (!structural) continue;
            for (const hit of document.querySelectorAll(structural)) {
                const set = reach.get(hit as unknown as Element) ?? new Set();
                set.add(rule);
                reach.set(hit as unknown as Element, set);
            }
        }
    }
    const rulesMatching = (el: Element) => rules.filter((rule) => reach.get(el)?.has(rule) ?? false);

    // The blocks, by the classes the components render. The Who block is found by the page's
    // one headline rather than by its class, so a rename of the class cannot make the
    // assertions below find nothing and pass.
    const blocks = [...document.querySelectorAll("main .who, main .deck, main .year, main .work")];
    const label = (el: Element) => `<${el.tagName.toLowerCase()} class="${el.getAttribute("class")?.slice(0, 48)}">`;

    it("finds the five blocks and reaches them from the sheet, so nothing below is vacuous", () => {
        expect(blocks.length, "expected the Who, Next event, Latest finish, Year and Work blocks under <main>").toBe(5);
        expect(
            blocks.find((b) => b.querySelector("h1")),
            "the block holding the page's one headline must be one of the four",
        ).toBeTruthy();
        for (const block of blocks) {
            // Counting every rule that reaches a block proves nothing: the preflight's
            // `*,:before,:after` reaches everything. What matters is that the walker can still
            // reach a block through a CLASS, the route every assertion below depends on.
            const viaClass = rulesMatching(block).filter((r) => r.selectors.some((s) => s.includes(".")));
            expect(
                viaClass.length,
                `no CLASS-keyed rule in the sheet reaches ${label(block)} — the selector walker has drifted, and every assertion below would pass by finding nothing`,
            ).toBeGreaterThan(0);
        }
    });

    it("caps nothing inside a block in a unit the reader's text size cannot move", () => {
        const EXEMPT: {what: string, why: string, matches: (el: Element) => boolean}[] = [
            {
                what: "an image",
                why: "art-directed at a size, it does not reflow with the text; growing it with the type would crowd the copy rather than help anyone read it",
                matches: (el) => el.tagName.toLowerCase() === "img",
            },
            {
                what: "visually-hidden text",
                why: "the 1px box is the clip technique itself, not a box any reader sees ink in",
                matches: (el) => el.classList.contains("sr-only"),
            },
        ];

        const hasAbsoluteLength = (value: string) =>
            [...value.matchAll(/(?:^|[\s(,])(-?[\d.]+)(px|pt|pc|in|cm|mm|q)\b/gi)]
                .some((m) => parseFloat(m[1]) !== 0);

        // The detector, on fixtures the page may not carry: it must see a device length at any
        // depth of a function, and must leave rem, em, a percentage and a bare zero alone.
        expect(hasAbsoluteLength("40px")).toBe(true);
        expect(hasAbsoluteLength("calc(100% - 24px)")).toBe(true);
        expect(hasAbsoluteLength("1.5em")).toBe(false);
        expect(hasAbsoluteLength("2.75rem")).toBe(false);
        expect(hasAbsoluteLength("0")).toBe(false);

        // Every element inside a block, at any depth. The blocks themselves are checked by
        // page-fit.test.ts, which also forbids any definite height on them.
        const inside = blocks.flatMap((block) => [...block.querySelectorAll("*")]);
        expect(inside.length, "no elements inside any block — this assertion would be vacuous").toBeGreaterThan(20);

        const offenders = new Set<string>();
        for (const el of inside) {
            if (EXEMPT.some((e) => e.matches(el))) continue;
            for (const r of rulesMatching(el)) {
                for (const prop of ["height", "min-height", "max-height", "block-size", "min-block-size", "max-block-size"] as const) {
                    const value = decl(r.body, prop);
                    if (!value || !hasAbsoluteLength(value)) continue;
                    offenders.add(`<${el.tagName.toLowerCase()}> from ${r.at ? r.at + " " : ""}${r.selectors.join(",")} { ${prop}: ${value} }`);
                }
            }
        }
        expect(
            [...offenders],
            "an absolute height inside a block turns the reader's text size into overlap or lost ink. Either spell it font-relative, or add the element to EXEMPT with the reason it does not reflow with text",
        ).toEqual([]);

        // The exemptions must not rot into a list of things that no longer exist: a
        // stale entry silently widens what the ban lets through.
        for (const e of EXEMPT) {
            expect(
                inside.some((el) => e.matches(el)),
                `EXEMPT still excuses ${e.what}, which no longer appears inside any block — drop the entry rather than leaving it to excuse something else`,
            ).toBe(true);
        }
    });
});
