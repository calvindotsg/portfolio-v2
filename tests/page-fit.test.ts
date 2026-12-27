import {describe, expect, it} from "vitest";
import {readFileSync} from "node:fs";
import {parseHTML} from "linkedom";

import {decl, isKeyframeStep, minWidthOf, pageCss, parseRules, ROW_TEMPLATE_PROPS, rowTracks, structuralSelector, widthConditions} from "./helpers/css";

/**
 * The page must be allowed to be taller than the viewport, and nothing on it may cap
 * a block's height.
 *
 * THE DEFECT THIS PINS, from the bento grid, and why it still matters on C2. `<body>`
 * once carried an exact viewport height from the medium breakpoint up, so a page taller
 * than the screen was compressed to fit it and every card's `overflow-hidden` ate the
 * difference: at 768x900 four of the eight cards lost content, one of them its whole
 * second row of controls, and `document.scrollHeight` never exceeded the viewport so
 * none of it could be scrolled to. A `<main>` floor taller than a short viewport, under
 * a body that centres its children, also put the top of the page above the scroll
 * origin, unreachable. The page is now C2, which scrolls by design and has no height
 * budget, so the invariants that remain are the ones that keep it that way:
 *
 *  - `<body>` has a viewport-height FLOOR (so a short page still centres) and never a
 *    definite height or maximum;
 *  - no inline `style` attribute caps a height, which is the one channel the cascade
 *    reader below cannot see;
 *  - `<main>`, the two column wrappers and the four blocks have no definite height,
 *    maximum, fixed row template or absolute-length height, and none clips its overflow;
 *  - every width bound in the sheet is in the reader's text size (rem/em), so the
 *    layout tier is chosen by how much text fits rather than by device pixels;
 *  - `<html>` and `<body>` never clip, so a page that does grow can be scrolled.
 *
 * WHAT THIS FILE CANNOT DO. There is no layout engine here: linkedom parses, it does
 * not lay out, so nothing below measures a rendered box. It polices the structural
 * precondition each defect needed, which is a DEFINITE size on a box that holds content
 * of its own. Definiteness is the invariant, not the unit it is written in: an earlier
 * revision policed only viewport-relative values and an exact `height: 900px` walked
 * straight through it. See `isDefiniteSize`. The figures measured on the bento grid are
 * gone with it; a C2 height or reflow regression has to be re-measured in a browser.
 */
describe("the page may grow taller than the viewport", () => {
    const css = pageCss();
    const {document} = parseHTML(readFileSync("dist/index.html", "utf8"));
    const rules = parseRules(css);

    /**
     * Every rule that can reach `el`, at any at-rule depth and from any source
     * including an Astro scoped `<style>`. Not wrapped in try/catch on purpose: a
     * selector this cannot parse must go red rather than be silently skipped,
     * which is how a guard like this stops being able to fail.
     *
     * EACH SELECTOR IS RUN ONCE and its answer kept: run again for every box, one test here took
     * 4 seconds, and passed its 30 on a busy Mac.
     */
    const matched = new Map<string, Set<Element>>();
    const matching = (structural: string): Set<Element> => {
        const known = matched.get(structural) ?? new Set<Element>(document.querySelectorAll(structural) as never);
        matched.set(structural, known);
        return known;
    };
    const rulesMatching = (el: Element) => rules.filter((rule) =>
        !isKeyframeStep(rule) && rule.selectors.some((selector) => {
            const structural = structuralSelector(selector);
            if (!structural) return false;
            return matching(structural).has(el);
        }));

    /**
     * A block-size value that ties the box to the viewport or its parent. Used
     * only for the FLOOR, where being viewport-relative is the point: the floor
     * exists so a short page still fills the screen, which a length cannot do.
     */
    const isViewportBound = (value: string | undefined) =>
        Boolean(value) && /(?:^|[\s(])-?[\d.]+(?:vh|dvh|svh|lvh|%)/.test(value!);

    /**
     * A block-size value that makes the box DEFINITE, i.e. able to cap its
     * content — any length or percentage, in any unit, at any depth inside
     * `calc()`/`min()`/`max()`/`clamp()`.
     *
     * This is deliberately much wider than `isViewportBound`, and the width is
     * the whole point. An earlier revision policed only viewport-relative
     * values, which let the defect straight back in: keeping the floor and
     * adding an exact `height: 900px` beside it reproduced the original symptom
     * — 37 overflowing elements at 768x600 and 102.45px sheared off the intro
     * card's second row of controls — with the whole suite green. What
     * compresses the grid is *definiteness*, not the unit it is written in, so
     * that is what this matches.
     */
    const isDefiniteSize = (value: string | undefined) => {
        if (value === undefined) return false;
        const v = value.trim().toLowerCase();
        if (v === "") return false;
        // INVERTED on purpose: everything is definite except the keywords that
        // leave a box free to size to its content. Enumerating units instead was
        // tried and leaks by construction — a list containing `dvh` and `vh` still
        // let `100dvb`, `100vb` and `50vi` through green, and CSS keeps adding
        // units. This way a value nobody anticipated is treated as capping, which
        // is the safe direction: the cost of a false positive is one deliberate
        // keyword added here, and the cost of a false negative is shipping the
        // defect through a green deploy gate.
        //
        // `auto` and `none` must stay exempt for a second reason beyond being
        // correct: the preflight ships `img,video{height:auto}` and
        // `::-webkit-inner-spin-button{height:auto}`, and a pseudo-element
        // selector reduces to `*`, which reaches <body> and <main>. Keying on
        // "is the property declared at all" reds the clean build for that reason.
        return !/^(auto|none|inherit|initial|unset|revert|revert-layer|fit-content|max-content|min-content|stretch|-webkit-fill-available)$/.test(v);
    };

    /**
     * Split a track list at the TOP level, on commas or whitespace, without
     * cutting inside `repeat()`/`minmax()`/`fit-content()`.
     */
    const trackTokens = (value: string) => {
        const out: string[] = [];
        let depth = 0, cur = "";
        for (const ch of value) {
            if (ch === "(") depth++;
            if (ch === ")") depth--;
            if (depth === 0 && (ch === "," || /\s/.test(ch))) {
                if (cur) out.push(cur);
                cur = "";
                continue;
            }
            cur += ch;
        }
        if (cur) out.push(cur);
        return out;
    };

    /**
     * Is ONE track function free to grow to its content?
     *
     * INVERTED for the same reason `isDefiniteSize` is: an allowlist of the
     * things that are safe, so anything unanticipated is red. Policing the
     * spelling `fr` instead leaks by construction — `repeat(8,4.75rem)` has no
     * `fr` in it and reproduces the whole defect (243.1px of ink deleted at
     * 1024x600) with the suite green.
     *
     * `fit-content(limit)` is deliberately NOT here, and the reason is caution
     * rather than measurement: it is the one track function that both names a
     * length and usually ignores it. Measured, `repeat(8,fit-content(4.75rem))`
     * deletes 0.8px and `repeat(8,fit-content(1rem))` 5px — the automatic
     * minimum wins, so it is a false-positive risk here, not a missed defect.
     * Add the keyword if a template ever legitimately wants it; that costs one
     * line, where the leak this list replaced cost 243.1px of deleted ink.
     */
    const isGrowableTrack = (t: string): boolean => {
        if (/^(min-content|max-content|auto)$/.test(t)) return true;
        // A BARE FRACTION IS `minmax(auto, <n>fr)`, so its floor is its own content and it
        // grows from there. The home grid's `auto 1fr` (signed mockup v12b) is this: the second
        // row takes whatever the spanning year column leaves, so the who block keeps its own
        // height. `minmax(0,1fr)` stays red below, because its floor is zero.
        if (/^\d*\.?\d+fr$/.test(t)) return true;
        const mm = /^minmax\((.*)\)$/.exec(t);
        if (mm) {
            const parts = trackTokens(mm[1]);
            // A fraction maximum grows only from its floor, so `minmax(0,1fr)` can clip and
            // `minmax(auto,1fr)`, which is what a bare `1fr` means, cannot.
            if (parts.length === 2 && /fr$/.test(parts[1])) return isGrowableTrack(parts[0]) && parts[0] !== parts[1];
            return parts.length === 2 && isGrowableTrack(parts[1]);
        }
        return false;
    };

    /** Every track in a template that cannot grow for its content. */
    const fixedTracksIn = (value: string) => {
        const bad: string[] = [];
        // A shorthand's area strings name cells and carry no size, and `none` is no tracks.
        const tracks = value.replace(/"[^"]*"/g, " ").trim().toLowerCase();
        if (tracks === "none") return bad;
        for (const tok of trackTokens(tracks)) {
            if (/^\[.*\]$/.test(tok)) continue; // line names carry no size
            const rep = /^repeat\((.*)\)$/.exec(tok);
            if (rep) {
                const inner = trackTokens(rep[1]);
                inner.shift(); // the count, or auto-fill/auto-fit
                bad.push(...inner.filter((t) => !isGrowableTrack(t)));
                continue;
            }
            if (!isGrowableTrack(tok)) bad.push(tok);
        }
        return bad;
    };

    const body = document.body;
    const main = document.querySelector("main")!;
    const html = document.documentElement;

    const describeRule = (r: {at: string, selectors: string[]}, prop: string, value: string) =>
        `${r.at ? r.at + " " : ""}${r.selectors.join(",")} { ${prop}: ${value} }`;

    it("finds the elements and the height floor at all, so nothing below is vacuous", () => {
        expect(body, "no <body> in the built page").toBeTruthy();
        expect(main, "no <main> in the built page").toBeTruthy();

        // The floor itself must exist. Deleting it outright would satisfy every
        // negative assertion in this file, so this is the one that fails when the
        // fix is simply reverted to nothing.
        const floors = rulesMatching(body)
            .flatMap((r) => {
                const value = decl(r.body, "min-height");
                return isViewportBound(value) ? [{r, value: value!}] : [];
            });
        expect(
            floors.map(({r, value}) => describeRule(r, "min-height", value)),
            "<body> must carry a viewport-height FLOOR, so a short page still fills the screen and centres",
        ).not.toEqual([]);

        // And it must be gated at the breakpoint where the grid starts, not below
        // it: on a phone the page is one column and a 100vh floor there would
        // stretch the last card for no reason.
        // Two bounds, and they belong at different scopes.
        //
        // PER RULE, a lower bound: no floor may reach below the medium breakpoint,
        // where the page is one column and a viewport floor would stretch the last
        // card for no reason.
        const MD = 768;
        for (const {r} of floors) {
            const gate = minWidthOf(r);
            expect(gate, `the body height floor in "${r.at || "top level"}" must be width-gated`).not.toBeNull();
            expect(gate!, "the body height floor must not apply below the medium breakpoint").toBeGreaterThanOrEqual(MD);
        }

        // ACROSS THE SET, an upper bound: some floor must start AT the medium
        // breakpoint, so the whole md range is covered. The per-rule check alone
        // is one-sided — moving the only floor to the large breakpoint left every
        // md viewport with no floor at all and the suite green.
        //
        // Asserted on the set rather than per rule on purpose: per rule it also
        // forbids a redundant second floor at a higher breakpoint, which renders
        // identically to one floor and is not a defect.
        const gates = floors.map(({r}) => minWidthOf(r)!).filter((g) => g !== null);
        expect(
            Math.min(...gates),
            `a body height floor must start exactly at the medium breakpoint (${MD}px), or the md range — where the clipping was — has no floor; found floors gated at ${JSON.stringify(gates)}`,
        ).toBe(MD);

        // The rule walker must actually reach the elements, or every negative
        // assertion below passes for the wrong reason.
        expect(rulesMatching(body).length, "no rule in the sheet matches <body> — the selector walker has drifted").toBeGreaterThan(0);
        expect(rulesMatching(main).length, "no rule in the sheet matches <main> — the selector walker has drifted").toBeGreaterThan(0);
    });

    it("never fixes the body's height to the viewport", () => {
        // THE defect, in the one place it did the most damage. A floor lets the
        // page grow; an exact height forbids it, and combined with the cards'
        // overflow-hidden that destroys content rather than scrolling it.
        const offenders = rulesMatching(body).flatMap((r) => {
            const found = (["height", "max-height", "block-size", "max-block-size"] as const)
                .flatMap((prop) => {
                    const value = decl(r.body, prop);
                    return isDefiniteSize(value) ? [describeRule(r, prop, value!)] : [];
                });
            return found;
        });
        expect(
            [...new Set(offenders)],
            "<body> must state a height MINIMUM and never a definite height or maximum, in any unit: at 768-1023px the content is ~1160px tall, and a body that cannot exceed the space it is given compressed the grid's auto rows until four of the eight cards clipped, with no scrollbar to recover any of it",
        ).toEqual([]);
    });

    /**
     * THE CHANNEL THE CASCADE READER STRUCTURALLY CANNOT SEE.
     *
     * Every other assertion in this file reads `pageCss()` — the `<link>`ed sheets
     * and the `<style>` blocks. A `style` attribute is in neither, is unconditional
     * (no media query can gate it) and beats every non-`!important` author rule, so
     * it is at once the highest-specificity way to put a ceiling back and the only
     * one nothing above can read.
     *
     * Measured, not argued. `style="max-height:50rem"` on `<main>` at this revision,
     * with the SC 1.4.12 metrics applied: 858.2px of ink past a clip edge at 1024x600
     * and at 1024x768, 215.6px from 1280x800 up, against 0 on the clean build. The
     * defect this file's budget assertions close measures 1157.7px at 1024x600, so the
     * attribute restores about three quarters of it — and the whole suite stayed green.
     */
    it("lets no inline style attribute cap the page either", () => {
        const props = ["height", "max-height", "block-size", "max-block-size"] as const;
        // <body> and <main> are the two the cascade assertions above name, and they
        // are NOT the whole channel. The same attribute on the right-hand column's
        // flex wrapper — an element no assertion in this file mentions — measures
        // 105.5px of deleted ink at the DEFAULT text size and 860.4px under the SC
        // 1.4.12 metrics, worse than capping <main>. So the sweep is over every
        // element that carries the attribute at all, which is also the only version
        // that cannot rot when a card or a wrapper is added.
        const carriers: [string, Element][] = [["<body>", body], ["<main>", main],
            ...[...main.querySelectorAll("[style]")].map((el): [string, Element] =>
                [`<${el.tagName.toLowerCase()} class="${el.getAttribute("class") ?? ""}">`, el])];
        const inlineOffenders = carriers.flatMap(([name, el]) => {
            const style = el.getAttribute("style");
            if (!style) return [];
            return props.flatMap((prop) => {
                const value = decl(style, prop);
                return isDefiniteSize(value) ? [`${name} style="${style}" — ${prop}: ${value}`] : [];
            });
        });
        expect(
            [...new Set(inlineOffenders)],
            "no element on this page may carry a definite height or maximum in a style attribute: it is unconditional, it outranks every rule the assertions above read, and none of them can see it — measured at 858.2px of deleted ink at 1024x600 on <main>, and 860.4 on the right-hand stack wrapper, with the whole suite green",
        ).toEqual([]);

        // Non-vacuity: the reader has to be able to SEE an attribute at all, or the
        // assertion above passes because `getAttribute` drifted rather than because
        // the page is clean. Proven against a fixture, since the page is forbidden
        // from carrying the real thing.
        const fixture = parseHTML(`<main style="max-height:50rem"></main>`).document.querySelector("main")!;
        expect(isDefiniteSize(decl(fixture.getAttribute("style")!, "max-height"))).toBe(true);
        // And the same reader must not red a harmless attribute, or the guard gets
        // deleted the first time someone sets a custom property inline.
        const benign = parseHTML(`<main style="--x:3;min-height:46rem"></main>`).document.querySelector("main")!;
        expect(props.some((p) => isDefiniteSize(decl(benign.getAttribute("style")!, p)))).toBe(false);
    });

    /**
     * NOTHING ON THE HOME PAGE MAY HAVE A CEILING, AT ANY WIDTH.
     *
     * The bento grid had a measured height budget on `<main>` and a lock to the
     * viewport at lg; C2 has neither, because the page scrolls by design and every
     * block is as tall as its content. What survives of those assertions is their
     * NEGATIVE half, now unconditional: `<main>`, the two column wrappers and the
     * four blocks (.who, .deck, .year, .work) declare no definite height or
     * maximum at any width, and no fixed row template. Either would turn the
     * growth a reader's text spacing (SC 1.4.12) asks for into deleted ink.
     */
    const blockSelector = "main .home, main .home-top, main .home-col, main .home-below, main .who, main .deck, main .year, main .work";
    const homeBoxes = [main, ...document.querySelectorAll(blockSelector)];

    it("finds <main> and all four blocks, so the ceiling checks below are not vacuous", () => {
        for (const cls of ["who", "deck", "year", "work", "home-top", "home-col", "home-below"]) {
            expect(document.querySelector(`main .${cls}`), `no .${cls} under <main>`).toBeTruthy();
        }
        for (const el of homeBoxes) {
            expect(
                rulesMatching(el).filter((r) => r.selectors.some((s) => s.includes("."))).length,
                `no class-keyed rule reaches <${el.tagName.toLowerCase()} class="${el.getAttribute("class")}"> — the selector walker has drifted`,
            ).toBeGreaterThan(0);
        }
    });

    it("gives no home box a definite height or maximum, at any width", () => {
        const offenders = homeBoxes.flatMap((el) => rulesMatching(el).flatMap((r) =>
            (["height", "max-height", "block-size", "max-block-size"] as const).flatMap((prop) => {
                const value = decl(r.body, prop);
                return isDefiniteSize(value) ? [`<${el.tagName.toLowerCase()} class="${el.getAttribute("class")}"> from ${describeRule(r, prop, value!)}`] : [];
            })));
        expect(
            [...new Set(offenders)],
            "<main>, the column wrappers and the blocks size to their content at every width: a definite height or maximum is a ceiling, and a reader who raises line-height and letter-spacing (SC 1.4.12) then loses the difference as clipped or overlapping text",
        ).toEqual([]);
    });

    it("gives no home box a fixed row template", () => {
        // A fixed row track is the other way to cap a block: equal fractions or a
        // length round every row to something other than what it holds.
        const offenders = homeBoxes.flatMap((el) => rulesMatching(el).flatMap((r) =>
            ROW_TEMPLATE_PROPS.flatMap((prop) => {
                const raw = decl(r.body, prop);
                if (!raw) return [];
                return fixedTracksIn(rowTracks(prop, raw)).map((t) => `${describeRule(r, prop, raw)} — track ${t}`);
            })));
        expect(
            [...new Set(offenders)],
            "a home box's row template may only hold tracks that grow to their content (auto, min-content, max-content, minmax with such a maximum)",
        ).toEqual([]);

        // The checker must be able to see a bad track at all: proven on fixtures,
        // because the page is forbidden from carrying one.
        expect(fixedTracksIn("repeat(8,4.75rem)")).toEqual(["4.75rem"]);
        expect(fixedTracksIn("repeat(8,minmax(0,1fr))")).toEqual(["minmax(0,1fr)"]);
        expect(fixedTracksIn("auto minmax(0,auto) min-content")).toEqual([]);
        expect(fixedTracksIn(`"who year""ev year"1fr`)).toEqual([]);
        expect(fixedTracksIn(`"a""b"4rem`)).toEqual(["4rem"]);
        expect(fixedTracksIn("none")).toEqual([]);
    });

    /**
     * THE BOXES' HEIGHT FLOORS, IF ANY, ARE IN THE READER'S OWN TEXT SIZE.
     *
     * Nothing on the page needs a minimum height today, so this is a ban rather than a
     * requirement: a `min-height` or `height` written in a device length on `<main>`, a
     * wrapper or a block does not move when the reader asks for larger text, while
     * everything inside the block does. (The same ban reaches every element inside a
     * block in card-fill.test.ts.)
     */
    it("spells any height on a home box in a unit the reader's text size can move", () => {
        const hasAbsoluteLength = (value: string) =>
            [...value.matchAll(/(?:^|[\s(,])(-?[\d.]+)(px|pt|pc|in|cm|mm|q)\b/gi)]
                .some((m) => parseFloat(m[1]) !== 0);
        const offenders = homeBoxes.flatMap((el) => rulesMatching(el).flatMap((r) =>
            (["height", "min-height", "max-height", "block-size", "min-block-size", "max-block-size"] as const).flatMap((prop) => {
                const value = decl(r.body, prop);
                return value && hasAbsoluteLength(value) ? [describeRule(r, prop, value)] : [];
            })));
        expect(
            [...new Set(offenders)],
            "a height in px on <main>, a wrapper or a block is a budget the reader's font size cannot move, while the type inside it can",
        ).toEqual([]);
        // The detector itself, on a fixture the page may not carry.
        expect(hasAbsoluteLength("calc(100vh - 48px)")).toBe(true);
        expect(hasAbsoluteLength("46rem")).toBe(false);
        expect(hasAbsoluteLength("0")).toBe(false);
    });

    /**
     * AND SO MUST EVERY BREAKPOINT.
     *
     * The height budget above is only half of it. The four-column grid needs a
     * certain amount of TEXT across the viewport, not a certain number of device
     * pixels: at a 24px root a 1024px viewport carries about 42 characters where the
     * layout wants 64, and the page was still being handed four columns there. Every
     * line wrapped, and with the budget fixed the cards lost 846px of ink at
     * 1024x800 even after the budget itself was freed. Keying the breakpoints to the
     * reader's text instead drops that viewport to the two-column layout, which
     * flows, and takes the loss to 0.
     *
     * This polices the whole SHEET rather than one rule, because the property is a
     * property of the sheet: a single absolute bound left among the rest — most
     * likely a hand-written media query in an .astro `<style>` block, of which there
     * is now exactly one — does not fail loudly. It simply parts company with its
     * variant siblings the moment a reader enlarges the text, and every other
     * assertion in this suite stays green.
     *
     * Do not restate that count anywhere it can rot: uno.config.ts owns it, and the
     * assertion below deliberately derives its own floor from the sheet instead.
     */
    /**
     * The width parser must fail LOUDLY on a unit it cannot read.
     *
     * Against a FIXTURE, not against the page, because the page is not allowed to
     * contain such a bound — the assertion below forbids it — so there is nothing
     * real left to prove this on. The property is still worth pinning: a bound the
     * helper reads as "not width-gated" turns `appliesAt`, `appliesBelow` and every
     * cascade assertion built on them into a no-op that passes. This file has been
     * bitten twice by that shape already, once on the SYNTAX (range vs `min-width:`)
     * and once on the UNIT (px vs rem). Third time it should shout.
     */
    it("refuses to read a width bound whose unit it does not understand", () => {
        const fixture = {selectors: [".x"], body: "color:red", nested: true, at: "@media (min-width: 60ch)"};
        expect(() => minWidthOf(fixture)).toThrow(/unreadable unit/);
        // And the readable ones still resolve, so the throw is not just "throws on
        // everything" — which would pass the line above and break the whole suite.
        expect(minWidthOf({...fixture, at: "@media (width>=64rem)"})).toBe(1024);
        expect(minWidthOf({...fixture, at: "@media (min-width: 768px)"})).toBe(768);
        expect(minWidthOf({...fixture, at: ""})).toBeNull();
    });

    it("decides every breakpoint in the reader's text size too", () => {
        const conditions = widthConditions(css);

        /**
         * NON-VACUITY, counted a second and independent way rather than compared against
         * a literal.
         *
         * This used to require at least five conditions, described as "five breakpoints
         * plus two hand-written bounds". Both halves of that number were wrong. A
         * breakpoint only emits a query if some variant actually uses it, so the five are
         * never all present; and the hand-written count moved twice — this row's own bounds
         * went two, then three, then none — at which point the sheet held four conditions and
         * a correct sheet failed a non-vacuity floor. (uno.config.ts counts the same history
         * as "it was four", because it counts every hand-written query in the codebase and
         * this counts only the control row's. Neither is wrong; both are why a literal here
         * was the wrong instrument.)
         *
         * A literal is simply the wrong instrument for "did the scan find everything". So
         * the sheet is scanned again here, by a DELIBERATELY LOOSER pattern — any at-rule
         * prelude mentioning a width at all — and every prelude that scan sees has to be
         * accounted for by `widthConditions`. It self-calibrates as the sheet changes, and
         * it catches the failure the literal was aiming at and could not express: a bound
         * whose SYNTAX the numeric patterns do not recognise (an interval like
         * `(400px <= width <= 800px)` matches neither `min-width:` nor `width>=`) reads as
         * "not width-gated", which turns every assertion built on it into a green no-op.
         */
        const mentionsWidth = new Set([...css.matchAll(/@(?:media|container)[^{]*/g)]
            .map((m) => m[0].trim())
            .filter((at) => /\bwidth\b/.test(at)));
        expect(
            mentionsWidth.size,
            "no at-rule in the sheet mentions a width at all, so this assertion has nothing to check — either "
            + "the page has stopped being responsive or the scan below is reading the wrong thing",
        ).toBeGreaterThan(0);
        const accounted = new Set(conditions.map((c) => c.at));
        expect(
            [...mentionsWidth].filter((at) => !accounted.has(at)),
            "an at-rule prelude mentions a width that widthConditions() did not report. It is gating layout on "
            + "a viewport width in a spelling the helper cannot read, and an unreadable bound reads as "
            + "unconditional — silently, and green, for every assertion built on it",
        ).toEqual([]);

        const absolute = conditions.filter((c) => !/^r?em$/.test(c.unit));
        expect(
            [...new Set(absolute.map((c) => `${c.value}${c.unit} in "${c.at}"`))],
            "every width bound must be font-relative, so the layout tier is chosen by how much text fits rather than by device pixels. A px bound here keeps the four-column grid on a viewport that can no longer hold four columns of the reader's type",
        ).toEqual([]);
    });

    it("lets the page scroll when it does grow", () => {
        // Growing is only a fix if the overflow is reachable. Clipping it at the
        // root restores the original symptom — content that exists, occupies
        // layout, and can never be seen — while every assertion above stays green.
        for (const [name, el] of [["html", html], ["body", body]] as const) {
            const offenders = rulesMatching(el).flatMap((r) =>
                (["overflow", "overflow-y", "overflow-block"] as const).flatMap((prop) => {
                    const value = decl(r.body, prop);
                    return value && /\b(hidden|clip)\b/.test(value) ? [describeRule(r, prop, value)] : [];
                }));
            expect(
                [...new Set(offenders)],
                `<${name}> must not clip its own overflow: the page is taller than the viewport between 768px and 1023px, and clipping here makes that content unreachable instead of scrollable`,
            ).toEqual([]);
        }
    });

    it("does not let a home block opt out of growth by clipping its overflow", () => {
        // The tempting cheap way to hold a block to a size is `overflow: hidden`: the
        // block stops growing for its content and deletes what does not fit. Asked as
        // "does ANY rule reaching this box declare a clipping overflow, on either axis,
        // at any width", which is stricter than the cascade's winner on purpose: no
        // home box has a reason to clip, so a declaration that happens to lose today
        // is one reorder from winning. (A bar's TRACK clips its own fill, inside the
        // year block; that is a drawing, not a block, and is not a home box.)
        const offenders = homeBoxes.flatMap((el) => rulesMatching(el).flatMap((r) =>
            (["overflow", "overflow-x", "overflow-y", "overflow-block", "overflow-inline"] as const).flatMap((prop) => {
                const value = decl(r.body, prop);
                return value && /\b(hidden|clip)\b/.test(value)
                    ? [`<${el.tagName.toLowerCase()} class="${el.getAttribute("class")}"> from ${describeRule(r, prop, value)}`]
                    : [];
            })));
        expect(
            [...new Set(offenders)],
            "a home block must grow with its content instead of clipping it: nothing here is a card any more, and `overflow: hidden` would delete the text a reader's spacing settings add",
        ).toEqual([]);
    });
});
