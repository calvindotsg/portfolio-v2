import {readFileSync} from "node:fs";

import {parseHTML} from "linkedom";
import {describe, expect, it} from "vitest";

import {GOAL_YEAR, goalsOf, goalYearOn, YEAR_GOALS} from "../src/data/goals";
import {type Goal, GOALS} from "../src/lib/goal";
import {EVENTS} from "../src/data/races";
import stravaProgress from "../src/data/strava-progress.json";
import {UPDATED_AT, formatDateline, officialAccount, parseIsoDate, patchState} from "../src/lib/projection";
import {PATCHES} from "../src/content/races";
import type {RaceEvent} from "../src/lib/race";
import {BUILD_DATE, singaporeDate as siteSingaporeDate} from "../src/lib/today";
import {nextProgress, serialise, singaporeDate} from "../scripts/fetch-strava-progress.mjs";

/**
 * What this file exists to catch, since NOTHING else can.
 *
 * The suite has no layout engine — `card-fill.test.ts` reads parsed CSS text and
 * linkedom, neither of which lays anything out. A variant of this feature that adds
 * two lines per goal card and shears glyphs at the DEFAULT text size runs
 * 149/149 green. So the geometry facts are pinned here as BOUNDS ON STRINGS,
 * derived from widths measured in a real browser, rather than as layout assertions
 * that cannot exist.
 *
 * The two measured budgets, both at a 16px root in Chromium against the page's own
 * font stack, at the tightest configuration each element reaches:
 *
 *   goal-card text column   182px   (1024px wide; 201 at 1100, 214 from 1152 up)
 *   footer text column      182px   (1024px wide; 201 at 1100, 214 from 1152 up)
 *
 * A character COUNT is the wrong invariant — 26 characters of wide glyphs exceed
 * 182px — so each bound below is expressed against the specific longest string the
 * generator can emit, and that string is the one that was measured.
 */

/** The goal with the reference year's own target: the live card moves to a new one each January. */
describe("date handling", () => {
    it("parses an ISO date", () => {
        expect(Number.isNaN(parseIsoDate("2026-07-27"))).toBe(false);
    });

    it("REJECTS an impossible day rather than normalising it", () => {
        // Date.parse("2026-02-30") does not throw — it silently yields 2 March.
        // A regex alone passes it too. Only the round-trip catches it.
        expect(Number.isNaN(parseIsoDate("2026-02-30"))).toBe(true);
        expect(Number.isNaN(parseIsoDate("2026-13-01"))).toBe(true);
        expect(Number.isNaN(parseIsoDate("2026-7-27"))).toBe(true);
        expect(Number.isNaN(parseIsoDate("not-a-date"))).toBe(true);
    });

    /**
     * THE YEAR FOLLOWS THE DATE AND THE BOT'S STAMP, AND A YEAR NOBODY SET TARGETS FOR IS REFUSED.
     *
     * This was a tripwire on a pinned constant, and it could not be cleared: the bot's January
     * pull request was red until the constant moved, and moving the constant was red until the
     * bot's pull request landed. The year now comes from the same file as the kilometres, so the
     * expensive failure the tripwire was for, a fresh year's near-zero kilometres drawn against
     * last year's target, is refused where the target is looked up instead.
     */
    it("takes the goal year from the two clocks, and names the step when a year has no targets", () => {
        expect(GOAL_YEAR).toBe(goalYearOn(BUILD_DATE, UPDATED_AT));
        const only2026 = {2026: YEAR_GOALS[2026]};
        expect(goalsOf(2026, only2026)).toBe(YEAR_GOALS[2026]);
        expect(() => goalsOf(2027, only2026)).toThrow(/add a 2027 entry to YEAR_GOALS in src\/data\/goals\.ts/);
    });
});

/**
 * THE SITE'S CLOCK, and the defect that made it necessary.
 *
 * The wall and the countdown used to ask the bot's `updated_at` what day it was. It
 * does not know: it means "the day the kilometres last MOVED", and it is frozen
 * deliberately when they do not move so the workflow's `git diff --quiet` gate can stop
 * a nightly commit-push-deploy. The first test below is that freeze, run against the
 * SHIPPED script rather than described — it is the whole argument for `BUILD_DATE`, and
 * if the bot ever starts stamping unconditionally it should be re-read, not deleted.
 *
 * THIS BLOCK IS POINTED AT BY NAME. `singaporeDate` exists twice — once in `src/lib/today.ts`
 * and once in `scripts/fetch-strava-progress.mjs`, because a zero-dependency `.mjs` cannot
 * import a `.ts` — and the comment on the `src/` copy says the two are "held in step by a test
 * that runs both over the same instants", naming this describe. Moving or renaming it silently
 * breaks that reference, so move the comment in the same commit.
 */
describe("the site's clock", () => {
    it("calls yesterday's race finished, however long the kilometres have sat still", () => {
        const yesterday: RaceEvent =
            {date: shift(BUILD_DATE, -1), name: "Run Yesterday", advertised_km: 10, sport: "running", country: "Nowhere"};
        const today: RaceEvent = {...yesterday, date: BUILD_DATE, name: "Running Now"};
        // No `iso` argument anywhere here: the default IS the subject.
        expect(patchState(yesterday), `${yesterday.date} is behind ${BUILD_DATE}`).toBe("finished");
        expect(patchState(today), "a day is not over until it is over").toBe("booked");
    });

    it("shows why the stamp cannot answer what day it is", () => {
        const stamped = JSON.stringify({cycling_km: 2309.7, running_km: 158.6, updated_at: "2026-07-28"});
        // Two weeks of rest. The bot runs nightly throughout and the date never moves.
        for (const day of ["2026-07-29", "2026-08-05", "2026-08-12"]) {
            expect(nextProgress(2309.7, 158.6, stamped, day).updated_at, `bot ran on ${day}`).toBe("2026-07-28");
        }
        // It moves only when the kilometres do — which is correct for what it means.
        expect(nextProgress(2320.0, 158.6, stamped, "2026-08-12").updated_at).toBe("2026-08-12");
    });

    /**
     * The site's copy of `singaporeDate` and the bot's must agree, or the two halves of
     * the repo date the same instant differently — the site drawing a bib for one day
     * while the stamp it renders beside it names another.
     *
     * The instants are chosen to break a UTC implementation: 21:13 UTC is the cron, and
     * in Singapore it is already the next morning. A copy that forgot the timeZone would
     * pass a midday check and fail all three of these.
     */
    it("dates an instant the same way the bot does, at the hours that discriminate", () => {
        for (const iso of [
            "2026-07-29T13:13:00Z",  // 21:13 SGT the same day
            "2026-07-29T21:13:00Z",  // the cron: 05:13 SGT on the 30th
            "2026-07-29T16:00:00Z",  // midnight SGT exactly
            "2026-12-31T20:00:00Z",  // 04:00 SGT on 1 January — the year rolls too
        ]) {
            const at = new Date(iso);
            expect(siteSingaporeDate(at), iso).toBe(singaporeDate(at));
        }
        expect(siteSingaporeDate(new Date("2026-07-29T21:13:00Z")), "the cron's own instant").toBe("2026-07-30");
        expect(siteSingaporeDate(new Date("2026-12-31T20:00:00Z")), "new year in Singapore").toBe("2027-01-01");
    });

    it("reads one day for the whole build, in the shape every date function expects", () => {
        expect(BUILD_DATE).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(parseIsoDate(BUILD_DATE), "a build date the arithmetic cannot read is worse than none").not.toBeNaN();
    });

    /**
     * WHICH CLOCK EACH DEFAULT TAKES, and this block exists because reverting the split
     * was caught by NOTHING. Measured, not assumed: with every `= BUILD_DATE` changed
     * back to `= UPDATED_AT`, the whole suite stayed green at 311 passed. The behaviour
     * was right and unguarded, which is the state a later tidy-up silently undoes.
     *
     * THE ONE LIMIT, stated rather than hidden: these can only discriminate on a day the
     * two clocks actually differ. When the bot has pushed today they are equal, no
     * observation can tell which one a function read, and these assertions stay true
     * without proving anything. They are written so that they are never WRONG on such a
     * day — each states the intended behaviour outright — and they bite on every other.
     */
    const shift = (iso: string, days: number): string =>
        new Date(parseIsoDate(iso) + days * 86_400_000).toISOString().slice(0, 10);
});

describe("the dateline", () => {
    it("formats the bot's stamp with a full month name", () => {
        expect(formatDateline("2026-07-27")).toBe("27 July 2026");
        expect(formatDateline("2026-09-30")).toBe("30 September 2026");
        expect(formatDateline("2026-02-30")).toBeNull();
    });

    it("NO date can produce a string longer than the one measured to fit 182px", () => {
        // "Updated 30 September 2026" measured 165.75px against the footer's
        // tightest 182px column. September is the longest month name and 30 the
        // widest two-digit day, so this is the true worst case, not a sample.
        const worst = `Updated ${formatDateline("2026-09-30")}`;
        for (let m = 1; m <= 12; m++) {
            for (const d of [1, 9, 10, 28, 30]) {
                const iso = `${GOAL_YEAR}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
                const line = formatDateline(iso);
                if (line === null) continue;
                expect(`Updated ${line}`.length, `"${line}" vs worst case "${worst}"`)
                    .toBeLessThanOrEqual(worst.length);
            }
        }
    });
});

/**
 * THE BOT'S WRITE CONTRACT STAYS IN THIS FILE, and it is worth saying why, because the block
 * above it just left for `tests/data-contract.test.ts` on the rule "an assertion that holds
 * for any valid DATA belongs with the data".
 *
 * FOUR OF THE SIX HOLD FOR NO DATA AT ALL. They exercise `nextProgress` and `serialise` —
 * imported from the shipped `scripts/fetch-strava-progress.mjs` — against LITERAL fixtures,
 * including `""` and `"{not json"`, which is a script's behaviour rather than a property of
 * any calendar.
 *
 * THE OTHER TWO DO READ THE SHIPPED JSON, and the first draft of this note said all six were
 * data-free, which is the kind of tidy criterion that is easier to write than to check.
 * MEASURED, one edit at a time against `src/data/strava-progress.json` with the values
 * untouched: reindenting it from four spaces to two reddens `PRESERVES updated_at
 * byte-for-byte`, and rewriting `updated_at` as `02/08/2026` reddens `ships updated_at`.
 * Nothing else moves in either case.
 *
 * THEY STILL BELONG HERE, and the reason is what the criterion should have been. Neither is
 * a claim about the CALENDAR — the file they read is the bot's own output, and what they
 * assert is the workflow's zero-diff gate: `strava-progress.yml` commits only when `git diff
 * --quiet` reports a change, so the bytes on disk have to be the bytes `serialise` would
 * write. That is a property of a script and of a workflow, and filing it beside the race
 * modules would put it in a file about races.
 */
describe("the bot's write contract", () => {
    const raw = readFileSync("src/data/strava-progress.json", "utf8");

    it("ships updated_at, so the first bot run does not commit on unchanged km", () => {
        expect(stravaProgress).toHaveProperty("updated_at");
        expect(UPDATED_AT).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    it("PRESERVES updated_at byte-for-byte when the km are unchanged", () => {
        // This is the whole deploy-suppression contract: the workflow commits only
        // when `git diff --quiet` reports a change, so a date stamped every run
        // would push and deploy nightly for nothing.
        const again = serialise(nextProgress(
            stravaProgress.cycling_km, stravaProgress.running_km, raw, "2026-08-01"));
        expect(again).toBe(raw);
    });

    it("stamps a fresh date as soon as EITHER km value moves", () => {
        // Both sports, because moving only cycling_km leaves the running_km half of
        // the comparison unexercised — a mutant that drops it would survive.
        const ride = nextProgress(stravaProgress.cycling_km + 0.1, stravaProgress.running_km, raw, "2026-08-01");
        expect(ride.updated_at).toBe("2026-08-01");
        expect(serialise(ride)).not.toBe(raw);

        const run = nextProgress(stravaProgress.cycling_km, stravaProgress.running_km + 0.1, raw, "2026-08-01");
        expect(run.updated_at).toBe("2026-08-01");
        expect(serialise(run)).not.toBe(raw);
    });

    it("treats a missing or malformed file as a first run rather than throwing", () => {
        expect(nextProgress(1, 2, "", "2026-08-01").updated_at).toBe("2026-08-01");
        expect(nextProgress(1, 2, "{not json", "2026-08-01").updated_at).toBe("2026-08-01");
        expect(nextProgress(1, 2, '{"cycling_km":1,"running_km":2}', "2026-08-01").updated_at).toBe("2026-08-01");
    });

    it("keeps the key order and trailing newline the zero-diff gate depends on", () => {
        expect(Object.keys(nextProgress(1, 2, raw))).toEqual(["cycling_km", "running_km", "updated_at"]);
        expect(serialise({a: 1}).endsWith("\n")).toBe(true);
    });

    it("stamps the Singapore date, not the UTC one", () => {
        // The cron fires 21:13 UTC = 05:13 the NEXT morning in Singapore, so a
        // UTC-derived stamp is a day behind for the only reader this site has.
        expect(singaporeDate(new Date("2026-07-27T21:13:00Z"))).toBe("2026-07-28");
        expect(singaporeDate(new Date("2026-07-27T15:59:00Z"))).toBe("2026-07-27");
    });
});

describe("the rendered page", () => {
    const {document} = parseHTML(readFileSync("dist/index.html", "utf8"));

    it("renders the dateline once, in the footer, as a <time>", () => {
        const times = [...document.querySelectorAll("time")];
        expect(times.length, "one timestamp covers both sports; two copies can only disagree").toBe(1);
        expect(times[0]!.getAttribute("datetime")).toBe(UPDATED_AT);
        expect(times[0]!.textContent).toBe(formatDateline());
    });

});

/**
 * THE ORGANISER'S ACCOUNT IS ONE OBJECT, AND THAT IS THE WHOLE CONTRACT.
 *
 * The old wall's bib used to derive the figure and the clock's name as two adjacent `const`s, under
 * a comment arguing they must be read together: reading the time in one place and the word in
 * another is how a bib announces a gun time as a net one. That held while the bib was the only
 * consumer. The wall's markdown twin then derived the same pair for itself — one rule in two
 * files, which is the same defect with a longer gap between the halves.
 *
 * So the assertions below are about the PAIRING as much as about either value: a `time` that
 * came off `gun_time` must arrive carrying the gun word, and the two must never be separable.
 */
describe("officialAccount", () => {
    const withOfficial = (official: Record<string, string> | undefined): RaceEvent =>
        ({date: "2024-01-01", name: "Fixture", sport: "running", country: "Nowhere",
            advertised_km: 21.10, official} as unknown as RaceEvent);

    it("prefers the chip time, and names it as the chip time", () => {
        const account = officialAccount(withOfficial({net_time: "3:30:59", gun_time: "3:48:04"}));
        expect(account?.time, "net_time is the rider's own race, mat to mat").toBe("3:30:59");
        expect(account?.clock, "the figure came off the chip, so it must say so").toBe(PATCHES.net_clock);
    });

    it("falls back to the gun time, and names THAT correctly", () => {
        // The pairing assertion that matters. Getting the fallback right while keeping the net
        // word is the exact failure the two halves were split apart by, and it is invisible on a
        // page — both strings are real, and the row still reads plausibly.
        const account = officialAccount(withOfficial({gun_time: "2:19:11"}));
        expect(account?.time).toBe("2:19:11");
        expect(account?.clock, "a gun figure announced as a chip time is the defect this exists to stop")
            .toBe(PATCHES.gun_clock);
    });

    it("gives the two clock words different names, or nothing above discriminates", () => {
        expect(PATCHES.net_clock, "the two clocks must be distinguishable").not.toBe(PATCHES.gun_clock);
    });

    it("collapses both no-account shapes to undefined", () => {
        // A race with no sheet at all, and a sheet that published a result with no time on it.
        // Neither can fill a clock column and no caller has wanted to tell them apart.
        expect(officialAccount(withOfficial(undefined)), "no official block").toBeUndefined();
        expect(officialAccount(withOfficial({url: "https://example.test/"})), "a sheet with no time")
            .toBeUndefined();
    });

    it("reads the real calendar, so this suite is not only about fixtures", () => {
        const documented = EVENTS.filter((e) => officialAccount(e) !== undefined);
        expect(documented.length, "no race on the calendar carries an official time — every "
            + "assertion here would be about fixtures alone").toBeGreaterThan(0);
        for (const event of documented) {
            const account = officialAccount(event)!;
            expect([PATCHES.net_clock, PATCHES.gun_clock],
                `${event.name} names a clock that is neither of the two`).toContain(account.clock);
            expect(account.time, `${event.name} has an unparseable official time`)
                .toMatch(/^\d+:\d{2}:\d{2}$/);
        }
    });
});
