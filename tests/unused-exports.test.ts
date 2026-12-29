import {readFileSync, readdirSync} from "node:fs";
import {join} from "node:path";
import {describe, expect, it} from "vitest";

/**
 * WHAT THIS SUITE IS FOR: code the site no longer uses stays green as long as its own tests call it. A redesign left
 * the goal cards' arithmetic and the wall's sentences that way, tested and drawn nowhere. An export of `src/` that only
 * `tests/` names, and that its own module does not use either, fails here.
 *
 * A name is matched as a whole word with comments taken out, so a same-named word elsewhere counts as a use: this can
 * miss a dead export, and it never reports a live one.
 */

/** Exported for a test on purpose, each with why no page calls it. */
const KEPT: Record<string, string> = {
    renderLintSettings: "writes `design-lint.md`, which `pnpm test:update` commits",
    PROGRESS_SOURCE_OF_RECORD: "the provenance record, which no page may render",
    WEEK_SOURCE_OF_RECORD: "the provenance record, which no page may render",
    STRAVA_SOURCED: "the provenance record, which no page may render",
    muscleSlugsIn: "holds the vendored body paths to the slugs the site maps",
    DUAL_BOX: "holds the vendored body paths to the box they are drawn in",
    SKIPPED_REGIONS: "holds the vendored body paths to the regions left out",
    SESSION_KEYS: "holds the committed weeks to the keys a session may carry",
    shareDescription: "the card's second surface: the test that the two share no fact needs it",
    CHIP_CORNER: "states the corner another service covers, which the card's test reads",
    NEW_TAB_NOTICE: "the words a new-tab link would announce: the test that the social row says nothing needs them",
    FORMATS_READ_DATE: "records when the class formats were read",
    FORMATS_SOURCE: "records where the class formats were read",
};

const files = (dir: string): string[] => readdirSync(dir, {withFileTypes: true}).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? files(path) : /\.(ts|astro|mjs|js)$/.test(entry.name) ? [path] : [];
});

const code = (path: string): string => readFileSync(path, "utf8").replace(/\/\*[\s\S]*?\*\/|(?<![:"'])\/\/[^\n]*/g, "");

const sources = [...files("src"), ...files("scripts"), "uno.config.ts", "astro.config.mjs"]
    .map((path) => ({path, text: code(path)}));

const word = (name: string): RegExp => new RegExp(`(?<![\\w$])${name}(?![\\w$])`, "g");

const onlyTests = sources.filter(({path}) => path.startsWith("src/")).flatMap(({path, text}) =>
    [...text.matchAll(/^export (?:async )?(?:const|function|class|enum|let) (\w+)/gm)]
        .map((m) => m[1]!)
        .filter((name) => text.match(word(name))!.length === 1
            && !sources.some((other) => other.path !== path && other.text.match(word(name)) !== null))
        .map((name) => ({path, name})));

describe("every export of src/ is used by more than its tests", () => {
    it("has no export that only a test reaches", () => {
        expect(onlyTests.filter(({name}) => !(name in KEPT)).map(({path, name}) => `${path}: ${name}`)).toEqual([]);
    });

    it("keeps no exception that has stopped being one", () => {
        expect(Object.keys(KEPT).filter((name) => !onlyTests.some((found) => found.name === name))).toEqual([]);
    });
});
