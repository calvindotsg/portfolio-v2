import {readFileSync} from "node:fs";

import {describe, expect, it} from "vitest";

import {TOKEN_ROLES} from "../src/content/design";
import {PALETTE} from "../src/lib/palette";
import {contrast, expandHex} from "./helpers/contrast";
import {pageCss} from "./helpers/css";
import {builtPages} from "./helpers/pages";

/**
 * THE VALUES `/design` AND `DESIGN.md` PRINT ARE THE VALUES A BROWSER RESOLVES, OR THIS IS RED.
 *
 * `src/lib/palette.ts` reads the two `:root[data-theme=…]` blocks out of
 * `src/layouts/BasicLayout.astro` as text, so that a page and a spec can publish a token's colour
 * without anybody typing one into a second place. That is only safe while the reading is
 * faithful, and a parser is exactly the kind of thing that is quietly wrong: a regex that
 * captured a trailing comment, a name present in one theme and missing in the other, or a light
 * block read twice would each produce a palette that renders perfectly and says the wrong thing.
 *
 * SO THE SOURCE IS NOT THE AUTHORITY HERE — THE BUILT STYLESHEET IS. The load-bearing assertion
 * below compares this module against the theme blocks in the sheet the site actually ships,
 * names and values, in both directions. Everything above it is a floor that stops that
 * comparison from being satisfied by an empty array, and the two below it hold the surfaces:
 * every value has to reach the markdown rendering.
 *
 * `tests/design-system.test.ts` owns the other end of the same chain — that the module NAMES
 * every token the stylesheet defines — and the page-side gate that each token's row carries its
 * own pair. Read its header for how the two divide.
 */

/** The one form both sides of the stylesheet comparison are reduced to before comparing. */
const canonical = (value: string) => expandHex(value.trim()).toLowerCase();

/** Every `--token: value` declared under a `:root[data-theme=…]` block in the BUILT CSS. */
function builtTheme(css: string, theme: string): Record<string, string> {
    const block = css.match(new RegExp(`:root\\[data-theme=['"]?${theme}['"]?\\]\\s*\\{([^}]*)\\}`))?.[1];
    expect(block, `the built stylesheet ships no ${theme} theme block — this suite would be vacuous`)
        .toBeTruthy();
    // No trailing `;` on the last declaration once the sheet is minified, so stop at `}` too.
    return Object.fromEntries(
        [...block!.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)].map((m) => [m[1]!, canonical(m[2]!)]),
    );
}

describe("the palette read out of the block that declares it", () => {
    it("parsed something at all", () => {
        expect(PALETTE.length,
            "src/lib/palette.ts parsed no tokens, so every assertion below would be satisfied by "
            + "an empty array and the page would print blank cells")
            .toBeGreaterThan(10);
    });

    it("gives every token two values that are colours", () => {
        const hex = /^#[0-9A-Fa-f]{3,8}$/;
        expect(PALETTE.filter(({light, dark}) => !hex.test(light) || !hex.test(dark))
            .map(({token, light, dark}) => `${token}: ${light} / ${dark}`),
            "these parsed to something that is not a hex colour — the capture ran past the `;` "
            + "into a comment, or the stylesheet has stopped declaring plain hex")
            .toEqual([]);
    });

    it("names each token once", () => {
        const names = PALETTE.map(({token}) => token);
        expect(names.length - new Set(names).size,
            "a token was parsed twice, so one of its two rows is a value nothing resolves to")
            .toBe(0);
    });

    /**
     * THE READER AND THE ROLE LIST DESCRIBE THE SAME SET. `TOKEN_ROLES` is what every surface
     * joins these values onto, so a token in one and not the other is a row with a role and no
     * colour, or a colour nothing will draw.
     */
    it("carries exactly the tokens the module gives a role", () => {
        const roled = new Set(TOKEN_ROLES.map(({token}) => token));
        const parsed = new Set(PALETTE.map(({token}) => token));
        expect([...parsed].filter((t) => !roled.has(t)).sort(),
            "src/lib/palette.ts reads values for these and src/content/design.ts gives them no "
            + "role, so nothing would draw them")
            .toEqual([]);
        expect([...roled].filter((t) => !parsed.has(t)).sort(),
            "src/content/design.ts gives these a role and src/lib/palette.ts read no value for "
            + "them, so their row would print a blank cell")
            .toEqual([]);
    });

    /**
     * THE ASSERTION THE WHOLE PLAN RESTS ON: what this module says a token is, and what the
     * shipped stylesheet says it is, agree — names AND values, both themes, both directions.
     * Without it a page could publish a colour the browser has never resolved.
     *
     * COMPARED CANONICALLY, NOT VERBATIM. The minifier lower-cases a hex and folds a six-digit
     * one to three where the pairs repeat, so a literal comparison is red on correct code for
     * nearly every declaration. Both sides are lower-cased and expanded to six digits at the
     * comparison; the module keeps the source spelling, because that is what the surfaces print.
     */
    it("agrees with the built stylesheet, token for token and value for value", () => {
        const css = pageCss();
        for (const theme of ["light", "dark"] as const) {
            const built = builtTheme(css, theme);
            expect(Object.keys(built).length,
                `no declarations parsed out of the built ${theme} block — this gate would be vacuous`)
                .toBeGreaterThan(10);
            const parsed = Object.fromEntries(PALETTE.map((t) => [t.token, canonical(t[theme])]));
            expect(Object.keys(built).filter((t) => !(t in parsed)).sort(),
                `the built stylesheet declares these in ${theme} and src/lib/palette.ts did not `
                + "read them")
                .toEqual([]);
            expect(Object.keys(parsed).filter((t) => !(t in built)).sort(),
                `src/lib/palette.ts reads these and the built stylesheet declares none of them in `
                + `${theme}`)
                .toEqual([]);
            expect(Object.entries(parsed)
                .filter(([token, value]) => token in built && built[token] !== value)
                .map(([token, value]) => `${token}: published ${value}, shipped ${built[token]}`),
                `/design and DESIGN.md would print a ${theme} value the browser does not resolve`)
                .toEqual([]);
        }
    });

    /**
     * A LIGHT BLOCK READ TWICE PASSES EVERY ASSERTION ABOVE. Both themes would parse, both would
     * carry every token, and both would agree with the sheet's light block — so the one property
     * that catches it is that the two are not the same palette. Asserted as a property rather
     * than on a named pair, so a repalette does not have to come back here.
     */
    it("reads two different themes, not one twice", () => {
        expect(PALETTE.filter(({light, dark}) => canonical(light) !== canonical(dark)).length,
            "every token resolves to the same value in both themes, which means one block was "
            + "parsed twice — the site has no dark mode if this is true")
            .toBeGreaterThan(0);
    });
});

/**
 * A TOKEN NOTHING WEARS IS READ AS A COLOUR THE DESIGN USES. "Worn" means a `var(--token)` reference in what ships:
 * every page's HTML and every stylesheet that page loads. The declaration is `--token:` and never a `var(`, so a token
 * does not wear itself. `/design` is left out of the walk, since a specimen there draws a token to show it.
 */
describe("every published token is worn", () => {
    // Each real page's HTML and the CSS that page loads (`pageCss` follows its own links), so a
    // stylesheet only `/design` loads cannot count either.
    const shipped = () => builtPages().filter((page) => page !== "dist/design/index.html")
        .flatMap((page) => [readFileSync(page, "utf8"), pageCss(page)]).join("\n");
    const worn = (text: string, token: string) =>
        new RegExp(`var\\(\\s*${token}\\s*[,)]`).test(text);

    it("publishes no token that no page wears", () => {
        const text = shipped();
        expect(TOKEN_ROLES.filter(({token}) => worn(text, token)).length,
            "no token is worn anywhere, so the walk read nothing").toBeGreaterThan(10);
        expect(TOKEN_ROLES.filter(({token}) => !worn(text, token)).map(({token}) => token),
            "no page wears these, so /design and DESIGN.md present a colour the site does not draw: delete the token")
            .toEqual([]);
    });
});

/**
 * EVERY PAIR THE PICKED PALETTE IS DRAWN IN, MEASURED OUT OF THE BUILT STYLESHEET.
 *
 * These are the gated pairs of the palette canvas Calvin picked on 15 December 2026, for the
 * tokens that canvas added: text at 4.5:1 (WCAG 2.2 SC 1.4.3) and a bar, dot or track edge at 3:1
 * (SC 1.4.11), in both themes, never rounded — 4.499 fails. The values are read from the sheet
 * the site ships rather than typed here, so a re-tone that drops a pair under its floor is red
 * without anyone remembering this list. The pairs the existing tokens are drawn in are gated
 * where they are drawn (`tests/build-output.test.ts`). The ride
 * goal-track row is here too.
 */
describe("the contrast of every pair the new tokens are drawn in", () => {
    const TEXT = 4.5;
    const MARK = 3;
    const PAIRS: readonly [string, string, number][] = [
        ["--muted", "--background", TEXT],
        ["--muted", "--card-background", TEXT],
        // a race's sport mark stands beside its name, so it takes the text floor
        ["--sport-ride", "--background", TEXT],
        ["--sport-ride", "--card-background", TEXT],
        ["--sport-run", "--background", TEXT],
        ["--sport-run", "--card-background", TEXT],
        ["--chart-ride", "--background", MARK],
        ["--chart-run", "--background", MARK],
        ["--chart-swim", "--background", MARK],
        ["--chart-ride", "--card-background", MARK],
        ["--chart-run", "--card-background", MARK],
        ["--chart-swim", "--card-background", MARK],
        ["--chart-ride", "--track", MARK],
        ["--chart-run", "--track", MARK],
        ["--chart-swim", "--track", MARK],
        ["--sport-ride", "--progress-track", MARK],
    ];

    it.each(["light", "dark"] as const)("clears every floor in the %s theme, unrounded", (theme) => {
        const built = builtTheme(pageCss(), theme);
        const missing = PAIRS.flatMap(([a, b]) => [a, b]).filter((t) => !(t in built));
        expect([...new Set(missing)], `the built ${theme} block does not declare these`).toEqual([]);
        expect(PAIRS
            .map(([fg, bg, floor]) => ({fg, bg, floor, ratio: contrast(built[fg]!, built[bg]!)}))
            .filter(({ratio, floor}) => ratio < floor)
            .map(({fg, bg, floor, ratio}) => `${fg} on ${bg}: ${ratio.toFixed(3)}:1, under ${floor}:1`),
            `these ${theme} pairs fall under their WCAG 2.2 floor`)
            .toEqual([]);
    });
});
