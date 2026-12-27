import {describe, expect, it} from "vitest";
import {readFileSync} from "node:fs";
import {parseHTML} from "linkedom";

import {LINKS} from "../src/content/site";
import {latestFinishes} from "../src/lib/finishes";
import {bookedEvents} from "../src/lib/projection";
import {SHORTCUTS} from "../src/lib/shortcuts";
import {appliesAt, decl, effectiveDecl, isKeyframeStep, pageCss, parseRules, px, ROOT_PX, type Rule, structuralSelector} from "./helpers/css";

/**
 * TWO PURE READINGS OF A RULE, SHARED BY EVERY ROUTE BELOW rather than copied into each.
 *
 * They are hoisted because they are functions of a rule body and a selector STRING and of
 * nothing else — no page, no document, no describe's state. That distinction is the one this
 * file cares about: hoisting anything that reads a built page would let one route's artifact
 * silently answer another route's question, which is how a per-page gate goes vacuous. These
 * two cannot, so three copies of them were only ever three places to fix a bug.
 */

/** The class a bare single-class selector names, un-escaped; `undefined` for anything else. */
const classOf = (selector: string) =>
    selector.match(/^\.((?:\\.|[\w-])+)$/)?.[1]?.replace(/\\(.)/g, "$1");

/** Horizontal padding in px, whichever spelling the sheet used. UnoCSS emits
 *  `px-*` as padding-left/right longhands, never the shorthand — an earlier
 *  version read only the shorthand and scored a 14px content box as 62px. */
const horizontalPadding = (body: string): number => {
    const one = (prop: string) => px(decl(body, prop));
    const shorthand = decl(body, "padding");
    const fromShorthand = shorthand
        ? (() => {
            const parts = shorthand.trim().split(/\s+/).map((p) => px(p));
            return parts.length > 1 ? parts[1] : parts[0];
        })()
        : null;
    const candidates = [
        one("padding-left"), one("padding-right"),
        one("padding-inline"), one("padding-inline-start"), one("padding-inline-end"),
        fromShorthand,
    ].filter((n): n is number => n !== null);
    return candidates.length ? Math.max(...candidates) : 0;
};

/**
 * EVERY CONTROL IS ONE BOX, DECLARED ONCE, IN ITS SHORTCUT. Nine controls once rendered as five sizes,
 * because one let its width follow its icon and another capped its height below its content. So the
 * routes below walk every rule in the sheet that can reach a control, at any at-rule depth, and not
 * only the one that is meant to.
 *
 * WHAT THIS FILE CANNOT PROVE: there is no layout engine here, so nothing measures a drawn box. A
 * control squeezed by its row, or cut by an ancestor's overflow, needs a browser.
 *
 * THREE ROUTES. This one holds what is true of the whole sheet. The next is the chip, the quiet
 * surface. The last is the who block's row of links (`.who-links`), which is about a ROW: whether it
 * wraps, and whether it can hold its column open.
 *
 * A NOTE BELOW THAT SPEAKS OF A PLATE means the raised button the site had until December 2026.
 */
describe("what every control stands on", () => {
    const rules: Rule[] = parseRules(pageCss());

    /**
     * The raised button is retired (December 2026): every way on is a text link or a card. A shortcut
     * that casts a shadow brings it back.
     */
    it("draws no raised button", () => {
        expect(Object.entries(SHORTCUTS).filter(([, value]) => /(^|[\s:])shadow(-|$|\s)/.test(value)).map(([name]) => name))
            .toEqual([]);
        expect(rules.filter((r) => /--un-shadow:/.test(r.body)).flatMap((r) => r.selectors).filter(classOf)).toEqual([]);
    });

    /**
     * THE ROOT IS THE READER'S.
     *
     * Every assertion above about the box being "font-relative" reads the DECLARED UNIT and
     * stops there. That is a claim about the stylesheet, not about the rendered page, and one
     * declaration collapses the difference: `html { font-size: 16px }` freezes every `rem`
     * LENGTH on the page while every `rem` MEDIA QUERY keeps re-resolving against the reader's
     * own default (which is per spec — a media-query `rem` never consults any element).
     *
     * So the page would pick its layout tier by the reader's text and then render every box in
     * device pixels — the exact mismatch the text-relative box exists to prevent, and the gate
     * stays green because the declared unit is still `rem`. Measured at 414px with a 40px
     * browser default: the control renders 160x120 with the reader's root, and 64x48 with this
     * one declaration added, while the breakpoints still move.
     *
     * `%`, `em` and `rem` on the root all resolve against the reader's default and keep
     * tracking it, so they are allowed; an absolute length or a keyword replaces it.
     */
    it("leaves the root font-size to the reader, so a declared rem IS the reader's text", () => {
        for (const r of rules) {
            const root = r.selectors.filter((s) => /^(html|:root)\b/.test(structuralSelector(s).trim()));
            if (!root.length) continue;
            const fs = decl(r.body, "font-size");
            if (fs === undefined) continue;
            expect(
                fs,
                `${root.join(", ")}${r.at ? ` inside ${r.at}` : ""} sets font-size: ${fs} — an absolute root `
                + `font-size freezes every rem LENGTH on the page while every rem media query still moves, so `
                + `the layout tier tracks the reader's text and the boxes inside it do not`,
            ).toMatch(/^[\d.]+(%|r?em)$/);
        }
    });

    it("keeps every icon utility at its declared aspect, height 1em", () => {
        // Guards the icon side of the contract the assertion above relies on, and
        // catches a presetIcons `scale`/`customizations` change that shrinks every
        // glyph uniformly (aspect preserved, so no other assertion here notices).
        const iconRules = rules.filter((r) => !r.nested && r.selectors.some((s) => /^\.i-/.test(s)));
        expect(iconRules.length, "no icon utilities in the sheet — the parser has drifted").toBeGreaterThan(0);
        for (const r of iconRules) {
            const w = decl(r.body, "width"), h = decl(r.body, "height");
            expect(h, `${r.selectors[0]} must be 1em tall`).toBe("1em");
            const em = parseFloat(w?.match(/^([\d.]+)em$/)?.[1] ?? "0");
            expect(em, `${r.selectors[0]} width ${w} must be an em fraction of at most 1`).toBeGreaterThan(0);
            expect(em, `${r.selectors[0]} width ${w} must not exceed 1em`).toBeLessThanOrEqual(1);
        }
    });
});

/**
 * THE CHIP.
 *
 * The chip is found by its surface and not by its name: a hairline mixed from the ink, on an opaque page
 * ground. A hard-coded `.chip` would certify a renamed shortcut by finding nothing. A booked race's bib
 * has the same hairline and no ground, so it is not one, and an assertion below checks that.
 *
 * IT READS THE TRAINING PAGE rather than the home page, and that stopped being the only place chips are
 * worn without becoming the wrong choice. When this route was written the home page carried
 * none, so pointing it at `dist/index.html` would have made every assertion below vacuous on
 * day one; the home page's row of destinations wears the same surface now, and it gets a route
 * of its own further down because what is asked of it is different — that route is about a ROW
 * inside a card that clips, and everything here is about the surface itself and resolves out of
 * the sheet, which is one document whichever page loads it.
 */
describe("every chip declares its box, and casts no shadow", () => {
    const read = (p: string) => readFileSync(p, "utf8");
    const PAGE = "dist/training/index.html";
    const css = pageCss();
    const {document} = parseHTML(read(PAGE));
    const rules: Rule[] = parseRules(css);

    /**
     * The quiet surface: a hairline mixed from the ink, on an opaque page ground.
     *
     * BOTH CLAUSES EARN THEIR PLACE. `.bib--booked` and `.bib--dnf` carry the identical
     * `border-color` — the outline of a race not yet earned is drawn in the same hairline on
     * purpose — and declare no background, so the second clause is what keeps a bib out of a
     * set of controls. The plate's own surface satisfies the second and not the first, since
     * its border is `--accent` rather than a mix of the ink.
     *
     * THE ABSENCE OF A PLATE IS DELIBERATELY *NOT* IN THE SIGNATURE, and that is the one
     * subtle thing here. Adding `!/--un-shadow/` reads as a tightening and is the opposite: it
     * would make "wears no plate" below unfalsifiable, because a chip that grew a plate would
     * stop matching and simply vanish from the set. Measured — with that clause in, plating
     * the chip failed the vacuity floor instead of the assertion written for it. Discover on
     * what the surface IS; assert what it must not have.
     */
    const isChipRule = (r: Rule) =>
        !r.nested
        && /border-color:\s*color-mix\([^)]*var\(--text\)/.test(r.body)
        && /background-color:\s*var\(--background\)/.test(r.body);

    const chipClasses = [...new Set(
        rules.filter(isChipRule)
            .flatMap((r) => r.selectors)
            .map(classOf)
            .filter((s): s is string => Boolean(s)),
    )];

    const canonicalRule = (cls: string) =>
        rules.find((r) => !r.nested && r.selectors.includes(`.${cls}`))!;

    const boxOf = (cls: string) => {
        const r = canonicalRule(cls);
        return {
            cls,
            width: decl(r.body, "width"),
            height: decl(r.body, "height"),
            minWidth: decl(r.body, "min-width"),
            minHeight: decl(r.body, "min-height"),
            maxWidth: decl(r.body, "max-width"),
            maxHeight: decl(r.body, "max-height"),
            shadow: decl(r.body, "box-shadow") ?? decl(r.body, "--un-shadow"),
        };
    };

    const allBoxes = () => chipClasses.map(boxOf);
    /** A glyph box PINS, because its content is one mark the design picked the size of. */
    const pinned = () => allBoxes().filter((b) => b.width !== undefined || b.height !== undefined);
    /** A labelled box FLOORS, because its label comes from data and has to be free to grow. */
    const floored = () => allBoxes().filter((b) => b.width === undefined && b.height === undefined);

    const chipElements = () =>
        [...document.querySelectorAll(chipClasses.map((c) => `.${c}`).join(",") || "\\:none")];

    it("finds the chip surface at all, and does not mistake a bib for one", () => {
        expect(chipClasses.length, "no rule carries the quiet-surface signature").toBeGreaterThan(0);
        // The calibration this whole route turns on. `.bib--booked` and `.bib--dnf` carry the
        // same hairline; if the signature ever widened to catch them, every box assertion
        // below would start failing on an element that is not a control at all — which reads
        // as a real defect and is not one.
        for (const cls of chipClasses) {
            expect(cls, `${cls} is not a control — the chip signature has widened to catch a bib`)
                .not.toMatch(/^bib/);
        }
        expect(chipElements().length, `${PAGE} wears no chip, so every assertion here would be vacuous`)
            .toBeGreaterThan(0);
        // Belt and braces, as the plate route does it: the two kinds must ACCOUNT for every
        // chip class, or a third box could exist and be measured by neither group.
        expect(pinned().length + floored().length, "every chip class must fall into exactly one kind")
            .toBe(chipClasses.length);
    });

    it("casts no shadow, which is what keeps it quiet", () => {
        for (const box of allBoxes()) {
            expect(box.shadow, `.${box.cls} casts a shadow. A chip is chrome and stays quiet`)
                .toBeUndefined();
        }
    });

    it("declares its own box on both axes, flooring a label and pinning a mark", () => {
        expect(floored().length, "no labelled chip — this assertion would be vacuous").toBeGreaterThan(0);
        for (const box of floored()) {
            expect(box.minWidth, `.${box.cls} holds a label from data, so it must FLOOR its width`).toBeDefined();
            expect(box.minHeight, `.${box.cls} holds a label from data, so it must FLOOR its height`).toBeDefined();
        }
        for (const box of pinned()) {
            expect(box.width, `.${box.cls} holds one mark, so it must PIN its width`).toBeDefined();
            expect(box.height, `.${box.cls} holds one mark, so it must PIN its height`).toBeDefined();
            // A pin and a floor together are two declared boxes sized by whichever wins —
            // the "declared twice" defect the plate route names one property along.
            expect(box.minWidth, `.${box.cls} pins its width and must not also floor it`).toBeUndefined();
            expect(box.minHeight, `.${box.cls} pins its height and must not also floor it`).toBeUndefined();
        }
        // A cap instead of a real size is the original defect this whole file exists for: it
        // leaves the box content-sized, and it deforms the content when the cap bites.
        for (const box of allBoxes()) {
            expect(box.maxWidth, `.${box.cls} must not cap its width; declare it`).toBeUndefined();
            expect(box.maxHeight, `.${box.cls} must not cap its height; declare it`).toBeUndefined();
        }
    });

    it("sizes that box in the reader's text, not in device pixels", () => {
        for (const box of allBoxes()) {
            for (const [axis, value] of [
                ["width", box.width ?? box.minWidth],
                ["height", box.height ?? box.minHeight],
            ] as const) {
                expect(value, `.${box.cls} declares no ${axis}`).toBeDefined();
                expect(
                    value!.trim(),
                    `.${box.cls} declares its ${axis} as "${value}". A box pinned in device pixels `
                    + "stops growing when the reader enlarges the type, which is a target that "
                    + "shrinks in the reader's own terms",
                ).toMatch(/rem$/);
            }
        }
    });

    /**
     * 44 AND NOT 24, AND THE DIFFERENCE IS A DECISION RATHER THAN A SPECIFICATION.
     *
     * SC 2.5.8 (Minimum, AA) asks 24x24 and the chip cleared it for as long as it existed at
     * 29.59px tall. SC 2.5.5 (Enhanced, AAA) asks 44, which every plated control on this site
     * already met and this kind never had. The maintainer chose to floor the chip at 44 so the
     * whole vocabulary clears the enhanced criterion — which made the wall's filter row visibly
     * taller, and is the one visible cost of publishing this kind.
     *
     * SO THE GATE ASSERTS THE DECISION, NOT THE SPECIFICATION. At 24 this would pass a silent
     * return to 30px and the decision would be unguarded — which is the same shape as a gate
     * that certifies a rule nobody wears. Both axes, for both boxes, because a row mixing a
     * labelled chip with a glyph chip has to sit level and that is the other half of why 44
     * was chosen over 30.
     */
    it("meets the enhanced target size on both axes", () => {
        for (const box of allBoxes()) {
            for (const [axis, value] of [
                ["width", box.width ?? box.minWidth],
                ["height", box.height ?? box.minHeight],
            ] as const) {
                expect(px(value)!, `.${box.cls} declares a ${axis} of ${value}`).toBeGreaterThanOrEqual(44);
            }
        }
    });

    /**
     * THE INVARIANT THE CHIP HAS NEVER HAD, and the one the plate route calls central: exactly
     * one rule in the whole stylesheet may declare a control's box. While the chip was
     * `.patch-filter a`, its box was declared in a component `<style>` and any other rule in
     * that same file could have resized it with nothing to notice.
     */
    it("lets no other rule anywhere in the sheet touch a chip's box", () => {
        const BOX_PROPS = [
            "width", "height", "min-width", "min-height", "max-width", "max-height",
            "padding", "padding-left", "padding-right", "padding-top", "padding-bottom",
            "padding-inline", "padding-inline-start", "padding-inline-end", "padding-block",
            "border-width", "border-left-width", "border-right-width", "border-top-width", "border-bottom-width",
            "display", "flex", "flex-shrink", "flex-basis", "flex-grow", "aspect-ratio", "font-size", "zoom",
            "box-sizing", "justify-content", "align-items", "place-items", "place-content",
            "flex-wrap", "flex-flow", "flex-direction", "scale",
        ];
        const canonical = new Set(chipClasses.map((c) => canonicalRule(c)));
        const chips = new Set(chipElements());
        const offenders: string[] = [];

        for (const rule of rules) {
            if (canonical.has(rule)) continue;
            if (isKeyframeStep(rule)) continue;
            const declared = BOX_PROPS.filter((p) => decl(rule.body, p) !== undefined);
            if (!declared.length) continue;
            for (const selector of rule.selectors) {
                // Only specific selectors: the preflight's universal and element-only reset
                // rules legitimately set padding and border-width on everything.
                if (!/[.#[]/.test(selector)) continue;
                const structural = structuralSelector(selector);
                if (!structural) continue;
                for (const el of document.querySelectorAll(structural)) {
                    if (!chips.has(el as Element)) continue;
                    offenders.push(`${rule.at ? rule.at + " " : ""}${selector} {${declared.join(", ")}}`);
                }
            }
        }
        // An inline style attribute outranks every rule above and no amount of stylesheet
        // reading can see it.
        for (const el of chips) {
            expect(
                (el as Element).getAttribute("style"),
                `a chip carries an inline style attribute, which wins over the shortcut and is `
                + "invisible to every stylesheet assertion in this file",
            ).toBeNull();
        }
        expect(
            [...new Set(offenders)],
            "only the chip shortcut may declare a chip's box — a media-query variant, an extra "
            + "utility on the element, or a page's scoped <style> all reintroduce the local "
            + "override that publishing this kind was meant to remove",
        ).toEqual([]);
    });
});

/**
 * THE SHEET READER'S OWN CONTRACT, held here because this is the file `helpers/css.ts`
 * was extracted from and the invariant above is what pays for it: every assertion in this
 * suite is "no rule anywhere may do X", and a rule the parser cannot see reads as a rule
 * that does not exist — a silent pass.
 *
 * Both directions are asserted, because a nested block gets two different answers on
 * purpose. A nested AT-RULE is descended into: its declarations belong to the enclosing
 * selector under the accumulated prelude, which is what the browser does. Folding them
 * into the parent's body text instead is what let four lines of nested
 * `@media (max-width:40rem)` on the control row shear 266px of control box at 320 wide
 * and the default text size, with the whole suite green. A nested STYLE rule is refused:
 * its subject is relative to the parent and a `Rule` here is a selector list with nothing
 * to relativise against, so its declarations would be attributed to the wrong elements.
 */
/**
 * THE INTRO CARD'S STRIP OF DESTINATIONS, AND WHY IT NEEDS A ROUTE OF ITS OWN.
 *
 * The two routes above are about a SURFACE: what a plate must declare, and what a chip must
 * declare. This one is about a ROW — whether it wraps, and whether it can hold a card's copy
 * column open past what that card can show. That is a property of a layout rather than of a
 * vocabulary, and it belongs to neither surface: it lived in the plate route for as long as
 * the strip was made of plates, and it moved here with its contents rather than being
 * rewritten, because the argument never depended on which surface the boxes wore.
 *
 * IT READS THE HOME PAGE, where the chips are worn in a row inside a card that clips. The
 * chip route reads the wall, where the same surface is worn in a filter row that is not
 * inside a copy column; both are real and neither substitutes for the other. Every assertion
 * below was measured against a wrapping row of icon-sized boxes in the intro card, and the
 * only thing this plan changed about it is which shortcut draws the box.
 *
 * THE DEFECT IT EXISTS FOR IS UNCHANGED AND IS WORTH RESTATING, because it is the reason the
 * block is long. A box that is text-relative and a card that is not part company past some
 * reader text size: the row's minimum content width becomes the copy column's minimum width,
 * and the card's clipping shears the hero copy and the boxes both. Measured on the revision
 * that shipped it: 136.84px of hero copy lost at 320px wide and a 40px root, 47.44 at a 32px
 * root — inside the WCAG 1.4.4 bracket — and up to 142px of control box, which no text-node
 * sweep can see at all.
 */
describe("the intro card's strip fits its column, whatever the reader's text size", () => {
    const css = pageCss();
    const html = readFileSync("dist/index.html", "utf8");
    const {document} = parseHTML(html);
    const rules: Rule[] = parseRules(css);

    /**
     * The quiet surface, discovered exactly as the chip route discovers it and for the same
     * reason: a hard-coded `.chip-icon` would certify a renamed shortcut by finding nothing.
     * The absence of a plate is deliberately NOT in the signature — see the chip route, which
     * measured that adding it makes "wears no plate" unfalsifiable.
     */
    const isChipRule = (r: Rule) =>
        !r.nested
        && /border-color:\s*color-mix\([^)]*var\(--text\)/.test(r.body)
        && /background-color:\s*var\(--background\)/.test(r.body);

    const chipClasses = [...new Set(
        rules.filter(isChipRule)
            .flatMap((r) => r.selectors)
            .map(classOf)
            .filter((s): s is string => Boolean(s)),
    )];

    const canonicalRule = (cls: string) =>
        rules.find((r) => !r.nested && r.selectors.includes(`.${cls}`))!;

    const boxOf = (cls: string) => {
        const r = canonicalRule(cls);
        return {
            cls,
            width: decl(r.body, "width"),
            height: decl(r.body, "height"),
            padding: horizontalPadding(r.body),
            borderWidth: decl(r.body, "border-width"),
            fontSize: decl(r.body, "font-size"),
            display: decl(r.body, "display"),
            justify: decl(r.body, "justify-content"),
            align: decl(r.body, "align-items"),
            placeItems: decl(r.body, "place-items"),
            flexShrink: decl(r.body, "flex-shrink"),
        };
    };

    const allBoxes = () => chipClasses.map(boxOf);
    /** A glyph box PINS both axes, because its content is one mark the design picked. */
    const pinned = () => allBoxes().filter((b) => b.width !== undefined && b.height !== undefined);

    const elementsOf = (boxes: ReturnType<typeof boxOf>[]) =>
        [...document.querySelectorAll(boxes.map((b) => `.${b.cls}`).join(",") || "\\:none")];

    const chipElements = () =>
        [...document.querySelectorAll(chipClasses.map((c) => `.${c}`).join(",") || "\\:none")];

    const iconSpansOf = (control: Element) =>
        [...control.querySelectorAll("span")]
            .filter((s) => (s.getAttribute("class") ?? "").split(/\s+/).some((t) => /^i-/.test(t)));

    it("finds a pinned chip on the home page at all, so the assertions below are not vacuous", () => {
        expect(chipClasses.length, "no rule carries the quiet-surface signature").toBeGreaterThan(0);
        expect(pinned().length, "no chip class pins both axes, so there is no box for the strip's "
            + "minimum-width argument to be about").toBeGreaterThan(0);
        expect(elementsOf(pinned()).length, "the home page wears no pinned chip — this whole route "
            + "would be vacuous, which is exactly what it was before the plate was retired")
            .toBeGreaterThan(1);
    });

    /**
     * THE STRIP HOLDS THE DESTINATIONS AND NOTHING ELSE, AND THIS IS THE ASSERTION THAT
     * NUMBER WAS ALWAYS MISSING.
     *
     * In C2 the strip is the Who block's `.who-links`, a wrapping row of `chip-icon` links, and
     * the theme control moved BESIDE THE NAME (his "A) Beside your name"), so it is the one
     * pinned chip that is not in the strip. Seven boxes at the target-size floor ask for more
     * than a phone column holds, which is why the row wraps; the preference was never a
     * destination, and its position beside the name, in a row of its own, is what says so now
     * that "last in the strip" cannot.
     *
     * BOTH HALVES ARE NEEDED AND NEITHER IMPLIES THE OTHER. The count catches a destination
     * added to `LINKS` or a foreign cell added to the strip; naming the toggle catches it being
     * moved back into the strip, which leaves a wrapping row correct at any length, so nothing
     * else here notices.
     */
    it("holds one cell per destination, and the preference sits beside the name instead", () => {
        const NOT_RENDERED = new Set(["script", "style", "template", "link", "meta", "title"]);
        const rowEl = chipStrip();
        const cells = [...rowEl.children].filter((c) => !NOT_RENDERED.has(c.tagName.toLowerCase()));

        // ONE CELL PER DESTINATION. Derived from `LINKS` so a destination added or removed
        // moves both sides at once.
        expect(
            cells.map((el) => `<${el.tagName.toLowerCase()} class="${el.getAttribute("class")}">`),
            "the strip must hold exactly one cell per entry in `LINKS`, and nothing else",
        ).toHaveLength(LINKS.length);

        const toggle = document.querySelector("#theme-toggle");
        expect(toggle, "the page must still carry a theme control").toBeTruthy();
        expect(
            cells.includes(toggle as Element),
            "the theme control is a preference and not a destination: it sits beside the name, "
            + "and back in the strip nothing but its mark would say it is not a place to go",
        ).toBe(false);

        // BESIDE THE NAME: the toggle shares a parent with the block that holds the h1.
        const head = (toggle as Element).parentElement!;
        expect(
            head.querySelector("h1"),
            "the theme control must sit in the row that holds the name, not in a row of its own",
        ).not.toBeNull();

        // EVERY PINNED CHIP IS ACCOUNTED FOR: the destinations plus the preference, in two rows
        // of the Who block, and outside it only the two decks' buttons: Next event's, drawn
        // with more than one race booked, and Latest finish's.
        const all = elementsOf(pinned());
        expect(
            all.filter((c) => c.closest(".who")).length,
            "a pinned chip sits in the Who block outside both the strip and the name's row",
        ).toBe(LINKS.length + 1);
        expect(
            all.filter((c) => !c.closest(".who")).map((c) => c.closest(".deck") ? "deck button" : `<${c.tagName.toLowerCase()} class="${c.getAttribute("class")}">`),
            "outside the Who block, only the decks' buttons may be pinned chips",
        ).toEqual(Array((bookedEvents().length > 1 ? 2 : 0) + (latestFinishes().length > 0 ? 2 : 0)).fill("deck button"));
    });

    /**
     * ONE BOX ACROSS THE STRIP. Retargeted from the plate route, where it was written for a
     * toggle rendering 60 x 40 beside anchors at 62 x 46 — a second variant is how a control
     * ends up a different size from the row it sits in, and the argument is about a row of
     * icon-sized boxes rather than about which surface draws them.
     */
    it("gives every pinned chip the same box", () => {
        const boxes = pinned();
        const tuples = new Set(boxes.map((b) => `${b.width}/${b.height}/${b.padding}/${b.borderWidth ?? "0"}/${b.fontSize}`));
        expect(
            [...tuples],
            `${boxes.length} pinned-chip classes resolve ${tuples.size} different boxes — a second variant is how the toggle once ended up 6px shorter than the anchors`,
        ).toHaveLength(1);
    });

    it("centres its mark with the box, and leaves room for the largest one", () => {
        // A fixed reference, NOT the sheet's own widest icon: an earlier version took the
        // yardstick from the same rules it was checking, so shrinking every icon shrank the
        // yardstick with it and a 45% global shrink passed. presetIcons' contract for these
        // collections is height 1em with width <= 1em, so 1em is the reference.
        const ICON_REFERENCE_EM = 1;
        for (const box of pinned()) {
            expect(box.display, `.${box.cls} must lay its mark out, not rely on text alignment`).toMatch(/^(inline-)?(flex|grid)$/);
            const centred = box.placeItems === "center" || (box.justify === "center" && box.align === "center");
            expect(centred, `.${box.cls} must centre on both axes (got justify=${box.justify}, align=${box.align})`).toBe(true);

            // THE TYPE IS INHERITED HERE AND THAT IS THE POINT, so the fallback is not a fudge.
            // The plated box it replaced set its own font-size; this one takes the card's, which
            // is what makes it the same mark as the words beside it. 16 is the root every browser
            // ships and the value the page does not override — asserted for real by the sibling
            // route, which refuses an absolute root font-size.
            const fontPx = px(box.fontSize) ?? ROOT_PX;
            const border = px(box.borderWidth) ?? 0;
            const content = px(box.width)! - 2 * border - 2 * box.padding;
            expect(
                content,
                `.${box.cls} leaves ${content}px of content box for a ${ICON_REFERENCE_EM}em (${ICON_REFERENCE_EM * fontPx}px) mark`,
            ).toBeGreaterThanOrEqual(ICON_REFERENCE_EM * fontPx);
            expect(fontPx * ICON_REFERENCE_EM, `.${box.cls} renders its mark at ${fontPx * ICON_REFERENCE_EM}px — too small to read`).toBeGreaterThanOrEqual(16);
        }
    });

    it("pins the box against a flex parent", () => {
        // The strip IS a flex row, so a declared width that can be overridden is not a declared
        // width — measured on the plated boxes this replaced, two of them went 64 -> 47.80px as
        // flex items with the width already in place. A floored chip has no width to defend and
        // is deliberately not asked for this.
        for (const box of pinned()) {
            expect(box.flexShrink, `.${box.cls} must not be shrinkable below its declared width`).toBe("0");
        }
    });

    /**
     * THE SAME ARGUMENT ONE LEVEL DOWN, and it is the plate route's assertion pointed at the
     * boxes that inherited its job rather than a copy for its own sake. That route still runs
     * it over the plated controls; every icon-only control on this page is a chip now, so
     * without this the whole icon-only population — six destinations and the theme control —
     * would have no such guard at all.
     *
     * An allowlist rather than a property scan, because `w-2.5` and `hidden` both defeated the
     * property-free version, and the theme-icon rules legitimately set `display` on these very
     * spans. `shrink-0` is asserted PRESENT as well as permitted: without it the toggle's 1em
     * glyph rendered at 18px inside a correctly-sized box.
     */
    it("gives every mark on a chip nothing but its utility, its pin and its theme selector", () => {
        const ALLOWED = /^(i-[\w-]+|shrink-0|theme-icon-(light|dark))$/;
        const offenders: string[] = [];
        let checked = 0;
        for (const control of elementsOf(pinned())) {
            const icons = iconSpansOf(control);
            expect(icons.length, `a chip renders no mark: ${control.getAttribute("class")}`).toBeGreaterThan(0);
            for (const icon of icons) {
                checked++;
                const tokens = (icon.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
                expect(tokens.some((t) => t === "shrink-0"), `${tokens.join(" ")} must be pinned, as the toggle's 1em icon rendered at 18px without it`).toBe(true);
                for (const token of tokens) {
                    if (!ALLOWED.test(token)) offenders.push(`${token} (on ${tokens.join(" ")})`);
                }
                expect(icon.getAttribute("style"), "an inline style outranks every rule this file reads").toBeNull();
            }
        }
        expect(checked, "no marks found on any chip — this assertion would be vacuous").toBeGreaterThan(1);
        expect(
            [...new Set(offenders)],
            "a chip's mark may carry only its glyph utility, shrink-0, and the theme-icon selector — anything "
            + "else can resize or hide the glyph with the box still measuring correctly",
        ).toEqual([]);
    });

    /**
     * THE STRIP, DISCOVERED FROM THE BOXES IN IT RATHER THAN NAMED.
     *
     * Naming it was a hole twice over in the version this replaces. `.button-grid` as a
     * selector STRING missed the Astro scoped `.button-grid[data-astro-cid-…]`; and the
     * class has since been renamed TWICE, which would have left every assertion keyed on
     * either old name quietly vacuous rather than red. The chips are already discovered
     * from their own surface signature, so deriving the strip from them inherits that and
     * there is no name left to rot.
     *
     * That all of them share ONE parent is the first thing worth asserting rather than
     * assuming: a destination moved out of the strip sits outside everything below it.
     *
     * PINNED CHIPS ONLY, and this is where the two chip kinds part company hardest. A
     * labelled chip declares no width — its label comes from data — so "the largest item"
     * would stop being a single number, and the wall's filter row is a different row in a
     * different page. Narrowing it here keeps the strip's own assertions (wrapping,
     * packing, the minimum-width bound) pointed at the box they were measured against.
     */
    /**
     * EVERY ROW OF QUIET CONTROLS ON THIS PAGE, in document order.
     *
     * The quiet controls are laid out as a BLOCK of rows rather than as one row: the
     * destinations are grouped a fixed number to a row and the preference takes the last
     * cell. So there is no single "the strip" to find any more, and a helper that insisted
     * on one would fail on a correct page — which is what the version this replaces did.
     *
     * Discovered as the parents of pinned chips, in document order, rather than by naming a
     * class: this class has been renamed twice, and a gate keyed on a name certifies whatever
     * it happens to find.
     */
    const chipRows = () => {
        // THE WHO BLOCK'S ROWS ONLY. The Next event deck's two buttons are pinned chips too, in
        // a row of their own, and this route's arguments are about the strip's column.
        const controls = elementsOf(pinned()).filter((c) => c.closest(".who"));
        expect(controls.length, "no pinned-chip elements — every assertion about their rows would be vacuous").toBeGreaterThan(1);
        const perParent = new Map<Element, Element[]>();
        for (const control of controls) {
            const parent = control.parentElement!;
            perParent.set(parent, [...(perParent.get(parent) ?? []), control]);
        }
        const rows = [...perParent.entries()];
        expect(rows.length, "no parent holds a pinned chip — the block has stopped existing").toBeGreaterThan(0);
        return rows;
    };

    /**
     * ONE ROW STANDS FOR ALL OF THEM, AND THAT IS ASSERTED RATHER THAN ASSUMED.
     *
     * The arguments below — the row wraps, and it can never hold the copy column wider than
     * one chip — are read out of the STYLESHEET and out of the chain of ancestors above the
     * row. Both are decided by the row's class and by its parent, so rows that share a class
     * and a parent are indistinguishable to every one of them, and checking each in turn would
     * re-run the same resolution against the same inputs.
     *
     * So this returns the first row and PINS the premise: every row wears exactly the same
     * class list and they are all siblings. Break either and the representative stops
     * representing, and this fails rather than quietly covering one row of several — which is
     * the failure mode the single-row helper this replaces actually shipped.
     */
    const chipStrip = () => {
        // THE STRIP IS THE ROW THAT HOLDS MORE THAN ONE PINNED CHIP. The theme control is a
        // pinned chip too, but it sits alone beside the name; discovered by count rather than by
        // class name, which has been renamed more than once.
        const rows = chipRows().filter(([, chips]) => chips.length > 1).map(([el]) => el);
        expect(
            rows.map((el) => `<${el.tagName.toLowerCase()} class="${el.getAttribute("class")}">`),
            "exactly one row must hold more than one pinned chip, or the row checked below does "
            + "not stand for the strip",
        ).toHaveLength(1);
        return rows[0];
    };

    /**
     * Every rule that can reach each of `elements`, in SHEET ORDER, matched STRUCTURALLY
     * so an Astro scoped selector counts. Built in one pass over the sheet rather than
     * once per element.
     *
     * ELEMENT-ONLY AND UNIVERSAL SELECTORS ARE INCLUDED, unlike in the box guard above.
     * That guard asks "does any rule touch this element", where a preflight reset is
     * noise; this asks "what is the EFFECTIVE value", where a reset is a real declaration
     * that `effectiveDecl` orders correctly. Excluding them left every gutter on `body`
     * and `html` uncharged, and a `padding-inline` on `body` then shipped 192px of sheared
     * copy with the gate green.
     *
     * Deliberately not wrapped in try/catch: a selector this cannot parse must go red
     * rather than be silently skipped.
     */
    const reachingRules = (elements: Element[]): Map<Element, Rule[]> => {
        const wanted = new Set(elements);
        const out = new Map<Element, Rule[]>([...wanted].map((e) => [e, []]));
        for (const rule of rules) {
            if (isKeyframeStep(rule)) continue;
            const matched = new Set<Element>();
            for (const selector of rule.selectors) {
                const structural = structuralSelector(selector);
                if (!structural) continue;
                for (const el of document.querySelectorAll(structural)) {
                    if (wanted.has(el as Element)) matched.add(el as Element);
                }
            }
            for (const el of matched) out.get(el)!.push(rule);
        }
        return out;
    };

    /** The wide sample, for declarations that must resolve the same at every width. */
    const WIDE = 1440;

    /**
     * The row's flow at a width: direction and wrapping, from either the shorthand or the
     * longhands, defaulting to the CSS initial values.
     *
     * Defaulting `flex-wrap` to `nowrap` is the load-bearing half. An ABSENT declaration
     * is the failure this file's whole argument turns on — a row that does not wrap takes
     * its minimum width from the sum of its items — so it has to resolve to something the
     * assertion rejects, not to something it skips.
     */
    const flowOf = (rowRules: Rule[], width: number) => {
        const pick = (won: {value: string} | null, vocab: RegExp) =>
            won === null ? null : (won.value.trim().split(/\s+/).find((t) => vocab.test(t)) ?? null);
        const dir = effectiveDecl(rowRules, ["flex-direction", "flex-flow"], width);
        const wrap = effectiveDecl(rowRules, ["flex-wrap", "flex-flow"], width);
        return {
            display: effectiveDecl(rowRules, ["display"], width),
            direction: pick(dir, /^(row|row-reverse|column|column-reverse)$/) ?? "row",
            wrapping: pick(wrap, /^(nowrap|wrap|wrap-reverse)$/) ?? "nowrap",
        };
    };

    /**
     * THE ROW WRAPS, AND ITS LAYOUT IS DECLARED UNCONDITIONALLY.
     *
     * This replaces an assertion that each rung of a column ladder used content-sized
     * tracks. There are no rungs: three hand-written width queries granted the row
     * 4/3/2/1 columns and all three are gone, because a count of how many controls fit
     * is an approximation that has to be re-tuned whenever either side of it moves, and
     * it was wrong in both directions in turn (uno.config.ts records both).
     *
     * UNCONDITIONAL IS THE POINT, and asserting it is what makes the next test's model
     * small enough to be true. The previous version had to parse each rung's media
     * prelude, because the layout was width-gated by design — and that parsing was itself
     * a hole: `@media (max-width: 13rem) and (pointer: coarse)` looked live to every
     * assertion while the browser never applied it on a desktop, a complete revert of the
     * fix with the gate green. `@layer` was the same defect by another route, since
     * unlayered styles beat layered ones regardless of source order and nothing here can
     * model that.
     *
     * A wrapping row needs no bound at all, so the assertion becomes "no at-rule of any
     * kind may decide this row's layout" — one line that closes `@media`, `@layer`,
     * `@supports` and `@container` together, where the version it replaces needed a
     * prelude grammar plus a separate guard for the other three and still let a
     * non-width condition through.
     */
    it("wraps the strip instead of counting columns into it", () => {
        const rowEl = chipStrip();
        const rowRules = reachingRules([rowEl]).get(rowEl)!;
        expect(rowRules.length, "no rule in the sheet reaches the strip").toBeGreaterThan(0);

        // Resolved as an EFFECTIVE value, not found as a declaration: among rules that all
        // match, source order decides; `flex-flow` is a shorthand that beats both
        // longhands; and Astro emits a scoped rule after the utilities.
        const flow = flowOf(rowRules, WIDE);
        expect(
            flow.display?.value,
            `the strip's display resolves to "${flow.display?.value ?? "(nothing)"}" — every argument in `
            + `this file about its minimum width is an argument about a flex container`,
        ).toMatch(/^(inline-)?flex$/);
        expect(
            flow.wrapping,
            `the strip's flex-wrap resolves to "${flow.wrapping}". A row that does not wrap takes its `
            + `minimum width from ALL of its items at once, which is the defect: seven controls plus their `
            + `separation would hold the intro card's copy column open and the card would clip it`,
        ).toBe("wrap");
        // MAIN-START PACKING IS THE OTHER HALF, and it was neither declared nor asserted. The
        // minimum-width invariant says the row cannot be wider than one control; packing is what
        // decides where a line's items sit inside the row, and centre or end packing pushes a
        // control toward the clip edge whenever the copy column itself overruns the card. The
        // flex initial value already renders main-start — verified identical to the pre-change
        // build at all 56 configurations — so this pins the default rather than declaring one.
        // `space-between` is admitted for C2's `.who-links` and for nothing else that spreads: it
        // only distributes FREE space inside the row's own box and falls back to main-start when
        // there is none, so it can never push a control toward an edge; centre, end and the
        // `space-around`/`space-evenly` pair still fail. Nothing clips the Who block either.
        const packing = effectiveDecl(rowRules, ["justify-content", "place-content"], WIDE);
        const spreadAdmitted = (rowEl.getAttribute("class") ?? "").split(/\s+/).includes("who-links");
        expect(
            packing === null ? "normal" : (packing.value.trim().split(/\s+/).pop() ?? ""),
            `the strip packs its items at "${packing?.value ?? "normal"}". Main-start packing is `
            + `what keeps a control inside the card's clip edge when the copy column overruns it`
            + (spreadAdmitted ? "" : `; space-between is admitted only on .who-links`),
        ).toMatch(spreadAdmitted
            ? /^(normal|flex-start|start|left|space-between)$/
            : /^(normal|flex-start|start|left)$/);

        expect(
            flow.direction,
            `the strip's flex-direction resolves to "${flow.direction}". A reversed or vertical flow `
            + `keeps the minimum width but is a different layout, so it must be an explicit decision rather `
            + `than something this assertion waves through`,
        ).toBe("row");

        // NO AT-RULE MAY DECIDE THIS ROW'S LAYOUT. One assertion for four mechanisms —
        // see the note above. `@media` is the one that shipped a defect; `@layer` is the
        // one `effectiveDecl` cannot model even in principle.
        const LAYOUT_PROPS = [
            "display", "flex-wrap", "flex-flow", "flex-direction", "justify-content", "place-content",
            "grid-template", "grid-template-columns", "grid-auto-flow",
            "columns", "column-count", "column-width",
        ];
        expect(
            [...new Set(rowRules
                .filter((r) => r.at !== "" && LAYOUT_PROPS.some((p) => decl(r.body, p) !== undefined))
                .map((r) => `${r.at} { ${r.selectors.join(",")} }`))],
            "an at-rule decides the strip's layout. The row wraps unconditionally so that nothing has "
            + "to be kept in step with a breakpoint by hand, and a conditional layout here reopens both the "
            + "tuning it removed and the prelude-parsing hole that let a dead rung look live",
        ).toEqual([]);

        // Inert while the row is a flex container, and forbidden anyway: a track list or a
        // column count reappearing here is the ladder coming back, and it would be dead
        // CSS in the meantime.
        for (const prop of ["grid-template", "grid-template-columns", "grid-auto-flow", "columns", "column-count", "column-width"]) {
            const won = effectiveDecl(rowRules, [prop], WIDE);
            expect(
                won ? `${won.prop}: ${won.value}` : null,
                `the strip declares ${prop}, which does nothing to a flex container. Either the row is `
                + `going back to counting columns — see uno.config.ts for why that was deleted — or this is `
                + `dead CSS`,
            ).toBeNull();
        }

        // A chip's width lives in the chip shortcut and nowhere else. The row is the
        // place that would most naturally restate it, and while it was a grid it did so on
        // purpose with content-sized tracks; there is nothing to restate now, so any
        // width-like declaration here is a second source of truth.
        for (const prop of ["width", "min-width", "inline-size", "min-inline-size", "flex-basis"]) {
            const won = effectiveDecl(rowRules, [prop], WIDE);
            if (won && prop === "width" && won.value === "100%") continue; // stretches, does not size
            expect(
                won ? `${won.prop}: ${won.value}` : null,
                `the strip declares ${prop}; a chip's box is declared once, in the chip shortcut, `
                + `and a second declaration here lets the two drift apart`,
            ).toBeNull();
        }
    });

    /**
     * THE STRIP MAY NEVER HOLD THE COPY COLUMN WIDER THAN ONE CONTROL.
     *
     * This is the assertion whose absence shipped a defect. Read the shape before changing
     * it: two method audits between them defeated its predecessor sixteen ways with the
     * whole suite green, and most of the machinery below is one of those holes closed.
     *
     * THE DEFECT. The control's box is text-relative, so N controls plus their separation
     * are a fixed number of REM — but a card's width is not: a card grows vertically with
     * its content and never horizontally, because it is as wide as the viewport allows.
     * Past some reader text size N controls stop fitting, the row's minimum content width
     * becomes the minimum width of the intro card's whole copy column, and the card's
     * clipping shears the hero copy and the controls both. Measured on the revision that
     * shipped it: 136.84 of hero copy lost at 320px wide and a 40px root, 47.44 at a 32px
     * root — inside the WCAG 1.4.4 bracket — and up to 142 of control box, which no
     * text-node sweep can see at all.
     *
     * WHAT IS ASSERTED NOW, and why it is a smaller claim than the one it replaces. The
     * row wraps, so its minimum content width is its LARGEST ITEM rather than the sum of
     * a row of them. Every item is one declared box, so that minimum is exactly one
     * control at every viewport and every text size, and there is no count and no bound
     * to check. What remains checkable — and what this asserts — is that the invariant's
     * three preconditions hold, and that even ONE control still fits:
     *
     *   1. every rendered child of the row IS a control, so "largest item" means one box;
     *   2. nothing reaching an item can raise its minimum contribution above that box;
     *   3. the chain from the viewport down to the row leaves room for one control.
     *
     * The previous version had to prove a per-width inequality between a granted column
     * count and a fitted budget. Four holes in that, all measured, all green: SOURCE ORDER
     * (two `max-width` rungs both match a narrow viewport, so the last declared wins, and
     * reordering them reverted the fix while a rung-walking test saw the same set and
     * passed); THE SHORTHAND (`grid-template` beats the longhand it read, inside the same
     * rule after minification); THE SELECTOR STRING (an Astro scoped rule emits
     * `.button-grid[data-astro-cid-…]`); and THE BUDGET (comparing against the raw
     * viewport width ignored everything between the viewport and the row, and any bound in
     * [9rem, ~11.56rem) passed while re-shipping the defect — 11rem was built and measured
     * shearing 7.44px). `effectiveDecl` plus a structural match closes the first three;
     * charging the real chain closes the fourth, and all four are still needed for
     * precondition 3.
     *
     * THE BUDGET, and why the card's RIGHT padding is not charged. Ink is lost where the
     * card clips, and `overflow: hidden` clips at the PADDING box — so content may extend
     * through the card's right padding without losing a pixel, while its left padding
     * really does push content rightward. Everything else between the viewport and the row
     * is charged on both sides, margins included. Walking the real ancestor chain rather
     * than pinning a constant is what makes `md:pr-8` on the intro row count itself in.
     * That model is not reasoned, it is FITTED TO EIGHT MEASURED OUTCOMES on the unfixed
     * revision, negatives included: it predicts loss at 320/360 at a 32px root and at
     * 320/360/375/414 at a 40px root, and NO loss at 375/414 at a 32px root.
     *
     * WHY THE ARITHMETIC MAY IGNORE THE ROOT FONT-SIZE. Every term is normalised to a 16px
     * root, so a width here means "viewport width in CSS pixels at a 16px root", and a
     * viewport of W at a root of R enters the sweep as W * 16/R. That reindexing is valid
     * only while every term scales with the root together, which is why the unit assertion
     * below is a PRECONDITION and not a tidiness check. It is also exactly what failed
     * before: an absolute control box under text-relative bounds satisfies the inequality
     * at a 16px root and violates it at 40.
     *
     * TWO THINGS THIS DELIBERATELY NO LONGER ASSERTS, both consequences of the change
     * rather than omissions.
     *
     * The GAP, and READ THE WHOLE OF THIS before concluding the gap is now harmless. It is
     * the conclusion the first half invites, and it is wrong.
     *
     * A column gap only separates items that SHARE a line, and a wrapping row's minimum is
     * one item on a line by itself, so the gap can make this row taller and never WIDER.
     * That much is measured under both layouts: `gap: 6rem` clips a control past the card's
     * right edge at 12 of 32 configurations under the column grid, worst 89px, including
     * 12px at 414px and the DEFAULT text size — and 0 at all 32 under this row. So the
     * predecessor's per-width gap resolution genuinely has nothing left to protect on the
     * horizontal axis, which is why it is gone.
     *
     * BUT TALLER IS NOT FREE. Above `md` this card's height comes from its grid row and
     * `overflow: hidden` clips the bottom as well, so the same 6rem widening puts 174px of
     * control box past the BOTTOM clip edge at 1024x768 and hides the résumé control
     * outright there and at 768x1024 and 1024x900. The gate is green throughout, and no
     * assertion in this repo reads a bottom edge — nor can one here, since linkedom does not
     * lay out. The honest statement is therefore narrow: the gap can no longer cost
     * horizontal ink, and a browser sweep at desktop widths is the only thing that sees what
     * it costs vertically. Do not restate this as "a class of change stopped being
     * dangerous"; that generalises one edge to both.
     *
     * And the COLUMN COUNT, which no longer exists.
     *
     * WHAT IT STILL CANNOT PROVE, stated so nobody trusts it further than it goes.
     * `available()` sums horizontal box edges down the ancestor chain, and above the `md`
     * breakpoint one of those ancestors is a flex row that the in-flow portrait shares —
     * so from there up `available()` is an UPPER bound on the room, i.e. permissive. It is
     * tight exactly where the defect lives: below `md` the portrait is out of flow and the
     * copy column has the whole width, which is also where the sweep's floor sits. And
     * nothing here models the copy column's other contents — one long unbreakable hero
     * word overruns the card at large text whatever this row does (BasicLayout.astro names
     * that residual and its size). Browser measurement at every width, theme and root
     * font-size is the other half of this and is not optional.
     */
    it("never lets the strip hold the copy column wider than one chip", () => {
        const rowEl = chipStrip();
        const mainEl = document.querySelector("main");
        expect(mainEl, "no <main> in the built page").not.toBeNull();
        const cardEl = rowEl.closest("[data-grp]");
        expect(cardEl, "the strip must sit inside its block, whose edge is the column's").not.toBeNull();

        // The chain STARTS AT THE ROW and runs to the document root. Both ends were wrong
        // in an earlier version and both were exploited: starting at the parent left the
        // row's own padding, border and margin free, and stopping at <main> left anything
        // on <body> or <html> free. The card is flagged because its right padding is inside
        // its own clip box and therefore usable; everything else costs space on both sides.
        const chain: {el: Element, chargeRight: boolean, label: string}[] = [];
        for (let e: Element | null = rowEl; e; e = e.parentElement) {
            chain.push({
                el: e,
                chargeRight: e !== cardEl,
                label: `<${e.tagName.toLowerCase()} class="${(e.getAttribute("class") ?? "").slice(0, 40)}">`,
            });
        }
        expect(
            chain.some((c) => c.el === cardEl) && chain.some((c) => c.el === mainEl),
            "the walk up from the strip must reach both the card and <main>, or the budget below is missing a term",
        ).toBe(true);

        // THE UA STYLESHEET IS OUTSIDE THE SHEET THIS TEST READS, so a non-rendered child
        // is exempted by TAG NAME and not by any declaration it could find: `script` is
        // `display: none` in every browser's own stylesheet and nothing in dist/*.css says
        // so. ThemeSwitcher's inline module script really is a child of this row, and it
        // has already fooled one instrument — a browser probe that counted it reported
        // every row as a row of one, because a display:none child still returns an all-zero
        // rect at the viewport origin, which became the minimum top.
        const NOT_RENDERED = new Set(["script", "style", "template", "link", "meta", "title"]);
        const items = [...rowEl.children].filter((c) => !NOT_RENDERED.has(c.tagName.toLowerCase()));
        const controls = new Set(chipElements());
        expect(
            items.filter((el) => !controls.has(el))
                .map((el) => `<${el.tagName.toLowerCase()} class="${el.getAttribute("class")}">`),
            "every rendered child of the strip must BE a chip. The row's minimum width is one "
            + "control ONLY because every item in it is that one box — a single wider item restores exactly "
            + "the defect this test exists for, and no column count or wrapping mode would prevent it",
        ).toEqual([]);
        expect(items.length, "the strip must hold more than one item, or wrapping is untested by construction").toBeGreaterThan(1);

        const reaching = reachingRules([...chain.map((c) => c.el), ...items]);

        /**
         * A declared length in px, or a LOUD failure.
         *
         * An earlier version coerced an unreadable value to 0 with `?? 0`, which charges a
         * real gutter as free space and hands the budget slack it does not have. That was
         * exploited: `p-6` respelled `p-[1.5em]` renders byte-identically (the card
         * inherits the root font-size) while the card's 24px of left padding was charged as
         * nothing, and the 24px of phantom budget was exactly enough to accept a bound that
         * had been measured shearing 7.44px. `px()` reads only px and rem, so em, %, calc()
         * and custom properties all arrive here as null — and every one of them is a real
         * length the browser will honour.
         */
        const unreadable: string[] = [];
        const length = (raw: string | undefined, where: string, el?: Element): number => {
            if (raw === undefined) return 0;
            // A UNITLESS ZERO is a valid length and `px()` requires a unit, so the
            // preflight's `margin: 0` / `border-width: 0` would otherwise read as
            // unresolvable. Zero is the one value that needs no unit to be unambiguous.
            if (/^-?0(?:\.0+)?$/.test(raw)) return 0;
            // `auto` MARGINS on <main> are how the page centres, and they only consume
            // space once the viewport exceeds main's own max-width — which is the sweep's
            // ceiling, so inside the swept range they are exactly 0. Anywhere else, an auto
            // margin consumes an amount this budget cannot know, so it stays unreadable.
            if (raw === "auto" && el === mainEl) return 0;
            const n = px(raw);
            if (n === null) {
                unreadable.push(`${where}: "${raw}"`);
                return 0;
            }
            return n;
        };

        /**
         * One side of a box-edge property for an element at a width, shorthand-aware.
         *
         * THE LOGICAL AND PHYSICAL SHORTHANDS PUT THE SIDES IN DIFFERENT PLACES, and reading
         * one as the other is a hole rather than a rounding error. `padding: A B` is
         * block-then-inline, so BOTH horizontal sides are the second token; `padding-inline: A B`
         * is start-then-end, so in LTR the LEFT side is the FIRST token. An earlier version ran
         * both through the physical branch, which charged a real `padding-inline: 8rem 0` — 128px
         * of left padding — as 0, and put 262px of control box past the clip edge at 320 wide and
         * a 40px root with the whole gate green. Found by inspection, then reproduced: it clips at
         * 12 of the 32 configurations, worst 262px.
         *
         * LTR is assumed, consistently with mapping `-inline-start` to the left in `props` below.
         * The page declares `lang="en"` and no `dir`, so that holds; it would need revisiting for
         * an RTL locale, and the assumption is stated rather than buried.
         */
        const edge = (el: Element, prop: "padding" | "margin", side: "left" | "right", width: number): number => {
            const props = [prop, `${prop}-inline`, `${prop}-inline-${side === "left" ? "start" : "end"}`, `${prop}-${side}`];
            const won = effectiveDecl(reaching.get(el)!, props, width);
            if (!won) return 0;
            const parts = won.value.trim().split(/\s+/);
            const where = `${won.prop} on ${el.tagName.toLowerCase()}`;
            let pick: string;
            if (won.prop === `${prop}-inline`) {
                // At most two values are valid here. More than two is something this cannot
                // read, and an unreadable edge must be loud rather than charged as free space.
                if (parts.length > 2) {
                    unreadable.push(`${where}: "${won.value}" — a logical inline shorthand takes at most two values`);
                    return 0;
                }
                pick = parts.length === 1 ? parts[0] : (side === "left" ? parts[0] : parts[1]);
            } else if (won.prop === prop) {
                // top / right / bottom / left, with the usual 1-, 2- and 3-value fallbacks.
                pick = parts.length === 1 ? parts[0]
                    : parts.length === 4 ? (side === "left" ? parts[3] : parts[1])
                        : parts[1];
            } else {
                pick = parts[0]; // a single-side longhand
            }
            // `auto` on a margin is legitimate and centres rather than consuming a knowable
            // amount, so it is reported as unmodelled rather than silently read as zero.
            return length(pick, where, el);
        };
        /**
         * One side's border width, SHORTHANDS INCLUDED.
         *
         * Reading only `border-width` and `border-<side>-width` missed every shorthand
         * spelling — `border`, `border-left`, `border-inline`, `border-inline-start` — each
         * of which sets the used width and any of which a hand-written scoped `<style>` would
         * plausibly use. It also always took `parts[0]`, so the four-value form of
         * `border-width` charged the TOP width for both horizontal sides.
         *
         * In a shorthand like `border: 2rem solid red` the width is the token that reads as a
         * length, so that is what is picked; an unreadable one still reaches `length()` and is
         * reported through `unreadable` rather than charged as zero. Bare `border` is safe to
         * list because `decl()` anchors on `(?:^|;)\s*border\s*:`, so the sheet's
         * `--card-border:` custom properties cannot match it.
         */
        const border = (el: Element, side: "left" | "right", width: number): number => {
            const flow = side === "left" ? "start" : "end";
            const props = [
                "border", "border-width", "border-inline", "border-inline-width",
                `border-${side}`, `border-${side}-width`,
                `border-inline-${flow}`, `border-inline-${flow}-width`,
            ];
            const won = effectiveDecl(reaching.get(el)!, props, width);
            if (!won) return 0;
            const parts = won.value.trim().split(/\s+/);
            const isLength = (t: string) => /^-?0(?:\.0+)?$/.test(t) || px(t) !== null;
            const pick = /(?:^|-)width$/.test(won.prop)
                ? (parts.length === 4 ? (side === "left" ? parts[3] : parts[1])
                    : parts.length >= 2 ? parts[1] : parts[0])
                : (parts.find(isLength) ?? parts[0]);
            return length(pick, `${won.prop} on ${el.tagName.toLowerCase()}`, el);
        };

        /**
         * Space the row may occupy at `width` before the card starts clipping it — the sum
         * of every horizontal box edge between the document root and the row's content.
         * MARGINS are charged as well as padding and border: a `margin-left` on the row
         * shifts its content rightward exactly as the card's padding does, and leaving them
         * out let a 2rem margin push a control 22px past the clip edge with the gate green.
         *
         * WHAT CHARGING THEM BUYS HERE IS NARROWER THAN THAT HISTORY SUGGESTS, and saying so
         * is the point. That 2rem margin is caught by the per-width inequality the ladder
         * needed and this file no longer has. The surviving sweep asks only "does ONE control
         * fit", and `gutters` is derived from `available()` itself at a narrow width — so a
         * margin added to the row raises the chrome and the floor together and the comparison
         * cannot fail below `md` by construction. Margins are still charged because
         * `available()` is also what the zoom-ceiling figure is computed from, and an
         * uncharged margin overstates that; but a margin mutation goes red on the parent
         * commit and green here, and that is a coverage loss the invariant does not replace.
         */
        const available = (width: number): number => width - chain.reduce((spent, c) => spent
            + edge(c.el, "padding", "left", width) + edge(c.el, "margin", "left", width)
            + border(c.el, "left", width) + border(c.el, "right", width)
            + (c.chargeRight ? edge(c.el, "padding", "right", width) + edge(c.el, "margin", "right", width) : 0), 0);

        // --- precondition 1: the row wraps, at every width in the sweep ----------------
        // The sibling test above proves this is declared unconditionally and resolves
        // correctly at one width. It is re-resolved at every swept width here rather than
        // taken on trust, because the two assertions fail for different reasons and this
        // one is the premise of everything below it.
        const rowRules = reaching.get(rowEl)!;

        // --- precondition 2: every item's minimum contribution is one chip -------------
        // PINNED CHIPS ONLY, for the reason `chipStrip()` gives: the strip holds those and
        // nothing else. Reading every chip here would find a floored box with no width at
        // all beside a pinned one, and "the largest item" would stop being a number.
        const boxes = pinned();
        expect(
            [...new Set(boxes.map((b) => b.width))],
            "the row's controls declare more than one width, so \"the largest item\" is not a single number and "
            + "the row's minimum width is whichever of them is biggest",
        ).toHaveLength(1);
        const declaredWidth = boxes[0].width;
        const chipWidth = px(declaredWidth);
        expect(chipWidth, "the chip must declare a readable width").not.toBeNull();

        // PRECONDITION OF THE NORMALISATION. If the control's box stops scaling with the
        // root, every comparison below is a statement about a 16px root only — which is the
        // defect this test exists for — so it refuses to run rather than reporting a pass.
        expect(
            /rem$/.test(declaredWidth ?? ""),
            `the chip's width is "${declaredWidth}"; in device pixels the arithmetic below holds at a `
            + `16px root and breaks at every larger one, which is the shape of the shipped defect`,
        ).toBe(true);

        /**
         * WHAT COULD RAISE AN ITEM'S MINIMUM CONTRIBUTION, refused rather than modelled.
         *
         * An allowlist, not a blocklist, and for the same reason the chain has one below: a
         * blocklist is a list of the mechanisms somebody already thought of. A flex item's
         * minimum contribution comes from its flex basis clamped by its own min and max
         * sizes, so anything that can raise any of those raises the row's minimum width and
         * puts the copy column back where it was.
         *
         * `box-sizing: border-box` is asserted positively rather than allowed, because it is
         * what makes the declared width the OUTER width — with `content-box` the border and
         * any padding would sit outside it and the one number this whole file protects would
         * not be the number that renders.
         */
        const ITEM_DECIDING = [
            "min-width", "min-inline-size", "width", "inline-size", "flex", "flex-basis",
            "margin", "margin-left", "margin-right", "margin-inline", "margin-inline-start", "margin-inline-end",
            "padding", "padding-left", "padding-right", "padding-inline", "padding-inline-start", "padding-inline-end",
            "box-sizing", "display", "position", "float",
            // `order` reorders the row without touching any box: it desynchronises
            // visual reading order from DOM and tab order (WCAG 1.3.2 / 2.4.3) while every
            // geometric assertion here stays green. Measured: `order-last` on the theme
            // toggle moves it from visual position 1/7 to 7/7 at six widths while it
            // remains the first tab stop. Nothing reaching a control declares it today,
            // so no exemption clause is needed. It is a PRE-EXISTING gap, not one this
            // change opened — the same mutation is equally green on the column ladder.
            "order",
        ];
        const itemOffenders: string[] = [];
        for (const el of items) {
            const sizing = effectiveDecl(reaching.get(el)!, ["box-sizing"], WIDE);
            expect(
                sizing?.value,
                `an item of the strip resolves box-sizing to "${sizing?.value ?? "(nothing)"}". The `
                + `control's declared width is only its outer width under border-box, and this test compares `
                + `outer widths`,
            ).toBe("border-box");
            for (const rule of reaching.get(el)!) {
                for (const prop of ITEM_DECIDING) {
                    const value = decl(rule.body, prop);
                    if (value === undefined) continue;
                    // The declarations an item legitimately carries, each harmless for a
                    // stated reason.
                    if (/^(min-)?(width|inline-size)$/.test(prop) && value === declaredWidth) continue;
                    if (prop === "box-sizing" && value === "border-box") continue;
                    if (prop === "display" && /^(inline-)?flex$/.test(value)) continue;
                    if (prop === "position" && /^(relative|static)$/.test(value)) continue;
                    // Zero on every side, whichever spelling: the preflight resets the
                    // button's margin and padding, and border-box makes padding irrelevant
                    // to the outer width anyway. A NON-zero one is a real term and is
                    // reported rather than reasoned about.
                    if (/^(margin|padding)/.test(prop)
                        && value.trim().split(/\s+/).every((t) => length(t, `${prop} on an item of the strip`, el) === 0)) continue;
                    itemOffenders.push(`${rule.at ? rule.at + " " : ""}${rule.selectors[0]} { ${prop}: ${value} } on <${el.tagName.toLowerCase()} class="${(el.getAttribute("class") ?? "").slice(0, 40)}">`);
                }
            }
        }
        expect(
            [...new Set(itemOffenders)].slice(0, 4),
            `${new Set(itemOffenders).size} declaration(s) reaching an item of the strip can raise its `
            + `minimum contribution above the one control box this test compares against. The row's minimum `
            + `width is its largest item, so any of these holds the copy column open exactly as the deleted `
            + `column ladder did`,
        ).toEqual([]);

        // A FLOOR is a second declared box and beats the declared width for the used value,
        // exactly as a cap does. The canonical rule is checked here because the sheet-wide
        // guard above deliberately exempts it.
        //
        // THE PINNED KIND ONLY, AND THE ASYMMETRY IS THE WHOLE POINT OF THE TWO KINDS. A
        // labelled chip is DEFINED by flooring both axes and declaring neither — that is what
        // lets a label from data grow with the reader's text — so running this loop over it
        // would fail correct code. A pinned chip holds one mark the design picked the size of,
        // so a floor or a cap beside its declared box is a second declared box and the width
        // this test compares is not the width that renders.
        //
        // The plate route's version of this loop read the wrong population for one revision
        // and a reviewer proved the hole rather than arguing it: `min-w-[20rem]` on a label
        // control resolved it to 320px inside a 182px card, past the clip edge at every lg
        // width, with the whole suite green. So the population is chosen here on the kind's
        // CONTRACT rather than on which classes happen to be convenient.
        for (const box of pinned()) {
            for (const prop of ["min-width", "min-height", "max-width", "max-height"] as const) {
                expect(
                    decl(canonicalRule(box.cls).body, prop),
                    `.${box.cls} declares ${prop}; a pinned chip's box must be declared once, not floored or `
                    + `capped, or the width this test compares is not the width that renders`,
                ).toBeUndefined();
            }
        }
        // No stylesheet reading can see an inline style, and it outranks all of it. On the
        // row it decides the layout outright — `display: block` alone makes every argument
        // above vacuous — and on an item it decides the box.
        for (const el of [rowEl, ...items]) {
            const inline = el.getAttribute("style") ?? "";
            expect(
                inline.match(/(?:^|;)\s*(flex[\w-]*|display|width|min-width|inline-size|min-inline-size|grid[\w-]*|margin[\w-]*)\s*:/i)?.[1] ?? null,
                `<${el.tagName.toLowerCase()}> in the strip carries an inline style (${inline}) that decides `
                + `its layout or its box, and is invisible to every stylesheet assertion in this file`,
            ).toBeNull();
        }

        /**
         * WHAT THE CHAIN WALK STILL CANNOT MODEL, refused rather than approximated.
         *
         * `available()` sums horizontal box edges. Anything else on the chain that decides
         * the row's used inline size is outside the model, and each of these was exploited
         * with the gate green: `min-width: 20rem` on the row held the copy column open and
         * sheared 334px of prose; `grid-auto-flow: column` made a template irrelevant and
         * put 266px of control box past the clip edge AT THE DEFAULT TEXT SIZE;
         * `transform: scale(1.35)` grew the painted boxes without touching layout.
         *
         * An allowlist of what may appear, not a blocklist of what may not — an earlier
         * version guarded `grid-auto-flow` in the inline style attribute only, and the
         * stylesheet route walked straight past it.
         */
        const LAYOUT_DECIDING = [
            "min-width", "max-width", "width", "min-inline-size", "max-inline-size", "inline-size",
            "grid-auto-flow", "grid-auto-columns", "columns", "column-count", "column-width",
            "transform", "zoom", "scale", "box-sizing", "position", "float", "display", "flex-basis", "flex",
        ];
        const unmodelled: string[] = [];
        for (const c of chain) {
            for (const rule of reaching.get(c.el)!) {
                for (const prop of LAYOUT_DECIDING) {
                    const value = decl(rule.body, prop);
                    if (value === undefined) continue;
                    // The declarations this page legitimately carries, each harmless over
                    // the swept range for a stated reason.
                    if (prop === "display" && /^(grid|flex|block|contents)$/.test(value) && c.el !== rowEl) continue;
                    if (prop === "display" && /^(inline-)?flex$/.test(value) && c.el === rowEl) continue;
                    if (prop === "box-sizing" && value === "border-box") continue;
                    if (prop === "position" && /^(relative|static)$/.test(value)) continue;
                    if (prop === "width" && value === "100%") continue;
                    // `main` is `max-width: 72rem` + auto margins, i.e. it centres once the
                    // viewport exceeds that. The sweep stops below it so the clamp cannot
                    // bind, which is asserted rather than assumed just below.
                    if (prop === "max-width" && c.el === mainEl) continue;
                    // C2's two columns are grid items declaring `min-width: 0`, which can only
                    // let a column SHRINK below its content and so cannot hold the row open. The
                    // grid's own halving of the width at 56rem and up is not modelled either:
                    // half of 56rem less its gutters is still several chips wide, so the
                    // one-chip floor this sweep checks binds at phone widths, where the page is
                    // one column and the chain is exactly what `available()` charges.
                    if (prop === "min-width" && value === "0" && c.el.classList.contains("home-col")) continue;
                    unmodelled.push(`${rule.at ? rule.at + " " : ""}${rule.selectors[0]} { ${prop}: ${value} } on ${c.label}`);
                }
            }
        }
        expect(
            [...new Set(unmodelled)].slice(0, 4),
            `${new Set(unmodelled).size} declaration(s) on the chain from the strip to the document root `
            + `decide its used width in a way this test's budget does not model. Model it or remove it — `
            + `every one of these has shipped a measured defect through a green gate`,
        ).toEqual([]);

        // --- precondition 3: the chain leaves room for one chip -----------------------
        // Below one chip there is nothing left to wrap to: the chip itself is
        // clipped, and no layout on this page can prevent it. So this is the floor, it is
        // a real limitation rather than a fudge, and the zoom assertion after the sweep
        // states which text size it corresponds to.
        // Sampled at a narrow width deliberately: below `md` the chain carries no
        // width-gated padding, so this is the chrome the binding case actually pays.
        const gutters = 300 - available(300);
        expect(gutters, "the card's chrome must resolve to a positive number of pixels").toBeGreaterThan(0);
        const floor = Math.ceil(chipWidth! + gutters);
        // THE SWEEP'S CEILING. Above `main`'s own max-width the page centres and the budget
        // above stops describing it, so the sweep stops there.
        const mainMax = px(effectiveDecl(reaching.get(mainEl!)!, ["max-width"], WIDE)?.value);
        expect(mainMax, "<main> must declare a readable max-width for the sweep to bound itself by").not.toBeNull();
        const ceiling = mainMax!;
        const widths: number[] = [];
        for (let w = floor; w <= Math.min(700, ceiling); w++) widths.push(w);
        for (let w = 704; w <= ceiling; w += 8) widths.push(w);
        expect(
            widths.length,
            `the sweep covers ${widths.length} widths from ${floor} to ${ceiling}; a range this small means the `
            + `floor and the ceiling have collapsed together and every per-width assertion below is near-vacuous`,
        ).toBeGreaterThan(100);

        const offenders: string[] = [];
        for (const width of widths) {
            const flow = flowOf(rowRules, width);
            if (flow.wrapping !== "wrap" || !/^(inline-)?flex$/.test(flow.display?.value ?? "")) {
                offenders.push(
                    `at ${width}px (16px root) the strip resolves to display "${flow.display?.value ?? "(nothing)"}" `
                    + `and flex-wrap "${flow.wrapping}", so at that width its minimum width is not one control`,
                );
                continue;
            }
            const room = available(width);
            if (room < chipWidth!) {
                offenders.push(
                    `at ${width}px (16px root) the chain between the viewport and the strip leaves ${room}px, `
                    + `less than the ${chipWidth}px one chip needs — there is nothing below one item to wrap `
                    + `to, so the control itself is clipped`,
                );
            }
        }
        expect(offenders.slice(0, 4), `${offenders.length} of ${widths.length} widths cannot seat one chip`).toEqual([]);

        // AFTER the sweep, deliberately: `unreadable` is populated by `edge()`, which
        // nothing calls until the sweep runs. Asserted where it was first written — above
        // the sweep — it was empty every time and could not fail, which is how an
        // em-respelled padding charged as zero survived a hardening pass aimed at it.
        expect(
            [...new Set(unreadable)].slice(0, 4),
            "a box edge between the strip and the document root is declared in a unit this test cannot "
            + "resolve, so it was charged as FREE SPACE. That is exactly how respelling the card's `p-6` as "
            + "`p-[1.5em]` — byte-identical rendering — bought back a bound measured shearing 7.44px",
        ).toEqual([]);

        // THE LIMITATION, stated as a number so it cannot rot. A 320px phone reaches this
        // floor at a root of 320 * 16 / floor; below that the single control is clipped and
        // no layout here can prevent it. 200% (a 32px root) is the WCAG 1.4.4 bracket and
        // must stay comfortably clear.
        const zoomCeiling = (320 * ROOT_PX) / floor;
        expect(
            zoomCeiling,
            `one chip plus the card's chrome needs ${floor}px, so on a 320px viewport this layout only `
            + `holds to a ${zoomCeiling.toFixed(1)}px root. SC 1.4.4 asks for 32px (200%)`,
        ).toBeGreaterThanOrEqual(32);
    });
});

describe("parseRules reads a nested block or refuses it, and never folds one away", () => {
    it("gives a nested at-rule's declarations the parent's selectors and the prelude", () => {
        expect(parseRules(".control{width:4rem;@media (max-width:40rem){flex-wrap:nowrap}}")).toEqual([
            {selectors: [".control"], body: "width:4rem", nested: false, at: ""},
            {selectors: [".control"], body: "flex-wrap:nowrap", nested: true, at: "@media (max-width:40rem)"},
        ]);
    });

    /**
     * THE MIRROR ARRANGEMENT, and it is the one that was wrong. Pinning only the shape above
     * reads as though source order were proved in general; it is not, because a declaration
     * written AFTER a nested at-rule is the case a parent-first emitter inverts. The resolved
     * value is asserted as well as the array, because that is the property a reader has: at
     * 320px this control is 3rem, which is what Chromium paints and what the array order has
     * to produce.
     */
    it("keeps a declaration that FOLLOWS a nested at-rule after it, so the cascade resolves", () => {
        const css = ".control{@media (max-width:40rem){width:7rem}width:3rem}";
        expect(parseRules(css)).toEqual([
            {selectors: [".control"], body: "width:7rem", nested: true, at: "@media (max-width:40rem)"},
            {selectors: [".control"], body: "width:3rem", nested: false, at: ""},
        ]);
        expect(effectiveDecl(parseRules(css), "width", 320)).toMatchObject({value: "3rem"});
    });

    it("still yields exactly one empty Rule for a selector that declares nothing itself", () => {
        expect(parseRules(".control{}")).toEqual([{selectors: [".control"], body: "", nested: false, at: ""}]);
        expect(parseRules(".control{@media print{width:1rem}}")).toEqual([
            {selectors: [".control"], body: "width:1rem", nested: true, at: "@media print"},
            {selectors: [".control"], body: "", nested: false, at: ""},
        ]);
    });

    it("refuses a nested style rule rather than mis-attributing it", () => {
        expect(() => parseRules(".control{color:red;& span{width:2px}}")).toThrow(/nested style rule/);
    });
});
