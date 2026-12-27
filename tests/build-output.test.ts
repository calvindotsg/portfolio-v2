import {createHash} from "node:crypto";
import {readFileSync, readdirSync, existsSync} from "node:fs";
import {Event as DomEvent, parseHTML} from "linkedom";
import sharp from "sharp";
import {describe, expect, it} from "vitest";

import {CAREER, FULL_NAME, PROJECTS, WELCOME} from "../src/content/home";
import {PATCHES} from "../src/content/races";
import {LINKS, METADATA, SECURITY} from "../src/content/site";
import {GOALS} from "../src/lib/goal";
import {EVENTS} from "../src/data/races";
import {raceAnchor, raceKm, recordingsOf} from "../src/lib/race";
import stravaProgress from "../src/data/strava-progress.json";
import {bookedEvents, patchState} from "../src/lib/projection";
import {iconClass} from "../src/lib/icons";
import {contrast, expandHex} from "./helpers/contrast";
import {decl, decl as ruleDecl, isStateful, lastDecl, pageCss, parseRules, px, splitSelectorList, structuralSelector} from "./helpers/css";
import {builtPages, classTokens, cssChunks, ownPages} from "./helpers/pages";

/**
 * Asserts on what `pnpm build` actually emits. A green build is not evidence the
 * site is correct — these checks are what make it evidence.
 */

const read = (p: string) => readFileSync(p, "utf8");

/**
 * THE ONE PAGE TWO BUILD-WIDE GATES BELOW CANNOT HOLD, and it is named here rather than
 * described, so the exemption is a fact about THIS page and a second unlisted or
 * unreachable page still fails.
 *
 * `src/pages/404.astro` exists because Cloudflare Pages answers an unknown path by serving
 * `/index.html` with a 200 where no `404.html` is present — see the note in that file. What
 * it cannot be is a page in the sitemap or a page anything links to: it is the answer to a
 * URL the site does not have, so a crawler must not index it and no reader can be sent to
 * it deliberately. Both properties are asserted positively beside the loops that skip it —
 * the gates keep their reach, and this page keeps having to earn its exemption.
 */
const NOT_FOUND_PAGE = "dist/404.html";

/**
 * The shared decorative-mark rules in `BasicLayout.astro` — an `[aria-hidden]` presetIcons mask,
 * matched by the attribute pair that scopes them (`[class^="i-"]` / `[class*=" i-"]`) rather than
 * by a class name, because the whole point of those rules is that they name no component. Every
 * page wears them, so a per-page forced-colours count that includes them cannot discriminate.
 */
const SHARED_MARK_SELECTOR = /\[aria-hidden\]\[class[\^*]=/;

/**
 * `dist/_headers`, PARSED THE WAY THE HOST PARSES IT, as `path -> {name: value}`.
 *
 * Hoisted out of the one assertion that used to own it because three gates now ask
 * different questions of the same file — which rule caches the hashed assets, which rules
 * exist at all, and whether any header name is set twice — and three copies of a parser
 * is three chances to parse it three ways.
 *
 * THE GRAMMAR IS THE HOST'S, NOT AN INVENTED ONE, and the first draft of the caller below
 * proved why that matters: it split on indentation and prefix-matched the path, which gave
 * four wrong verdicts against Cloudflare's own `parseHeaders.ts` — GREEN on a file whose
 * rule was COMMENTED OUT, GREEN when only `/_astro/*.css` was cached, and RED on two files
 * both hosts serve correctly. Every line is trimmed; a leading `/` makes it a path and a
 * colon makes it a header.
 *
 * SAME NAME TWICE INSIDE ONE RULE IS JOINED WITH `, `, which is what the host does. Across
 * two rules is a different question and a different defect — see the assertion about it.
 */
function headerRules(file: string): Map<string, Record<string, string>> {
    const rules = new Map<string, Record<string, string>>();
    let current: Record<string, string> | undefined;
    for (const raw of read(file).split("\n")) {
        const line = raw.trim();
        if (line === "" || line.startsWith("#")) continue;
        if (line.startsWith("/")) {
            current = rules.get(line) ?? {};
            rules.set(line, current);
            continue;
        }
        const colon = line.indexOf(":");
        if (colon === -1 || current === undefined) continue;
        const name = line.slice(0, colon).trim().toLowerCase();
        const value = line.slice(colon + 1).trim();
        if (name && value) current[name] = current[name] === undefined ? value : `${current[name]}, ${value}`;
    }
    return rules;
}

describe("dist/", () => {
    it("emits a robots.txt that points crawlers at the sitemap", () => {
        expect(existsSync("dist/robots.txt")).toBe(true);
        const robots = read("dist/robots.txt");
        expect(robots).toMatch(/User-agent:\s*\*/);
        expect(robots).toContain("Sitemap:");
        expect(robots).toContain(new URL("sitemap-index.xml", METADATA.site_url).href);
    });

    /**
     * `security.txt` IS A LIVE COMMITMENT WITH AN EXPIRY DATE, which is what makes it unlike
     * every other generated file here. RFC 9116 requires `Expires`, and that field exists to
     * force a human to periodically re-confirm the contact still reaches someone. Deriving it
     * from the build date would satisfy the spec and DEFEAT the field: this site rebuilds
     * nightly, so the value would move forward forever and could never lapse. So the endpoint
     * hard-codes it, and this assertion is the thing that stops a hard-coded date rotting in
     * silence — thirty days out the suite goes red, and a red suite blocks the deploy.
     *
     * WHEN IT DOES GO RED, THE FIX IS NOT TO PUSH THE DATE. It is to confirm the mailbox first
     * and push the date second; the failure message says so, because the ONLY thing this gate
     * can actually see is a number, and a scanner reading a fresh date on a dead mailbox is
     * worse off than one reading an expired file.
     *
     * THE DATE IS PARSED, NEVER COMPARED AS TEXT. A string comparison would pass on a value no
     * client can read, which is the likeliest way this file breaks quietly: `Expires` is the
     * one field a scanner acts on rather than displays. `NaN` fails both assertions below
     * rather than either, so an unparseable value cannot slip through as "not yet expired".
     *
     * THE CANONICAL URI IS DERIVED THE WAY THE ENDPOINT DERIVES IT, from the configured origin
     * rather than from a literal, so this asserts the derivation instead of agreeing with a
     * second copy of the origin.
     *
     * THE CONTACT IS CHECKED TWICE, AND NEITHER HALF WOULD DO ALONE. Asserting the emitted
     * line equals `SECURITY.contact` proves the WIRING — that the route still reads the
     * content module — and it is the assertion that catches the address being re-hardcoded
     * beside the `GET`, which is exactly what this endpoint shipped with. On its own it is
     * vacuous about the VALUE: edit the mailbox to anything at all and the two sides move
     * together. So the second half asserts a PROPERTY a copy cannot supply — the published
     * address is a `mailto:` at the site's own host — which catches a typo or a foreign
     * domain without writing the address down a second time. A literal here would be that
     * second home, and the home for a configurable value is `src/content/`.
     */
    it("publishes a machine-readable security contact that has not lapsed", () => {
        expect(existsSync("dist/.well-known/security.txt"),
            "no security.txt was emitted — see the endpoint under src/pages/.well-known/").toBe(true);
        const securityTxt = read("dist/.well-known/security.txt");
        expect(securityTxt, "the emitted Contact does not match SECURITY.contact — the route has stopped "
            + "reading src/content/site.ts").toContain(`Contact: ${SECURITY.contact}`);
        expect(securityTxt).toContain(`Canonical: ${new URL(".well-known/security.txt", METADATA.site_url).href}`);

        const mailbox = /^mailto:[^@\s]+@(\S+)$/.exec(SECURITY.contact);
        expect(mailbox, `SECURITY.contact is ${SECURITY.contact}, which is not a mailto: URI RFC 9116 can use`)
            .not.toBeNull();
        expect(mailbox![1], "the published security contact is not at this site's own host — a reporter would be "
            + "sent to a domain this project does not control").toBe(new URL(METADATA.site_url).host);

        const expires = /^Expires:\s*(\S+)\s*$/m.exec(securityTxt);
        expect(expires, "security.txt carries no Expires line, and RFC 9116 requires one").not.toBeNull();
        const at = new Date(expires![1]).getTime();
        expect(Number.isNaN(at), `security.txt Expires reads ${expires![1]}, which is not a date a client can parse`)
            .toBe(false);
        expect(at - Date.now(), `security.txt Expires is within 30 days — confirm ${SECURITY.contact} still reaches `
            + "someone (the zone's Email Routing rule still exists and its destination is still verified) and THEN "
            + "push SECURITY.expires in src/content/site.ts")
            .toBeGreaterThan(30 * 24 * 60 * 60 * 1000);
    });

    it("emits a sitemap index referencing the deployed origin", () => {
        expect(existsSync("dist/sitemap-index.xml")).toBe(true);
        expect(read("dist/sitemap-index.xml")).toContain(METADATA.site_url);
    });

    /**
     * ROBOTS.TXT MUST NOT GIVE ANY CRAWLER ITS OWN GROUP. A draft of the generated
     * `robots.txt` listed eight answer-engine agents -- GPTBot, ClaudeBot,
     * PerplexityBot and friends -- each with `Allow: /`, meaning to say that citation
     * is welcome. It said nothing `User-agent: *` was not already saying, and it armed
     * a trap: under the robots protocol a crawler obeys the single most specific group
     * matching its name and IGNORES `*` entirely. The day a `Disallow:` is added to
     * `*`, every separately-named agent would sail past it.
     *
     * So this asserts the shape rather than the wording: exactly ONE `User-agent`
     * group. Naming an agent is legitimate only to give it rules that DIFFER from `*`,
     * and on a site where everything is public there are none -- so if this ever needs
     * to change, the reason belongs beside the change.
     */
    it("grants the whole site to one group, and gives no crawler its own", () => {
        const directives = read("dist/robots.txt").split("\n")
            .map((line) => line.trim().replace(/\s+/g, " "))
            .filter((line) => line && !line.startsWith("#"));
        expect(directives.map((line) => line.toLowerCase()),
            "robots.txt must say exactly this and nothing else").toEqual([
            "user-agent: *",
            "allow: /",
            `sitemap: ${new URL("sitemap-index.xml", METADATA.site_url).href}`.toLowerCase(),
        ]);
    });

    /**
     * THE SITEMAP CARRIES NO `lastmod`, AND THAT IS THE ASSERTION -- an absent date is
     * ignored at no cost, while a wrong one is a claim. The reasoning is in
     * `astro.config.mjs`; the short version is that both candidate dates fail Google's
     * own "consistently and verifiably accurate" test on this site, measured:
     *
     *   `BUILD_DATE` claims all four pages changed on every nightly rebuild.
     *   `updated_at` is worse than it looks. Move the kilometres and the three patch
     *   pages get a new stamp while coming out BYTE-IDENTICAL -- they contain no Strava
     *   kilometre at all. Freeze the kilometres and run the calendar forward six days and
     *   all four pages change -- countdowns tick, a bib flips to earned -- while the stamp
     *   does not move. The second direction is the harmful one: a frozen `lastmod` on a
     *   page that did change is an instruction not to come back.
     *
     * So this gate is pointed at the thing most likely to be re-added by someone who
     * reads "the sitemap has no lastmod" as an oversight. If a real per-URL date ever
     * exists -- derived from the built OUTPUT, not from an input -- this is the test to
     * rewrite, and the config comment says what to watch out for.
     */
    it("puts no date on the sitemap, having none it can stand behind", () => {
        for (const file of ["dist/sitemap-0.xml", "dist/sitemap-index.xml"]) {
            expect(read(file), `${file} carries a <lastmod> this site cannot justify per URL`)
                .not.toContain("<lastmod>");
        }
    });

    /**
     * `/llms.txt` IS DERIVED, AND THIS IS WHAT MAKES THAT TRUE RATHER THAN INTENDED.
     * It replaced a hand-written `public/llms.txt` that had drifted on every axis --
     * wrong job title, paraphrased project descriptions, a whole project missing --
     * and none of that was detectable because a file in `public/` has no relationship
     * to the constants it paraphrases. These assertions are that relationship.
     *
     * WHAT THIS CANNOT CATCH, AND WHY THAT IS CORRECT — found by calibrating it wrongly
     * first. Editing a description in `src/content/home.ts` leaves this GREEN, because the
     * endpoint regenerates from the same constant the assertion reads: both sides move
     * together and the comparison is a tautology. That is not a hole to plug. Pinning
     * the literal string here would put the description in two places again, which is
     * the precise defect the endpoint was written to remove.
     *
     * So the axis this DOES gate is omission, and the calibration has to mutate the
     * ENDPOINT rather than the constant. Executed: deleting the `PROJECTS` map, the
     * completed-race list, and the `full_name` H1 each turn it red, with the messages
     * naming which. A green here means every constant still reaches the file — not that
     * any constant is right.
     */
    it("emits an llms.txt carrying the constants it claims to summarise", () => {
        expect(existsSync("dist/llms.txt")).toBe(true);
        const llms = read("dist/llms.txt");

        const lines = llms.split("\n");

        // ASSOCIATION, NOT PRESENCE, and this is the correction that matters. Asserting
        // each constant independently only says every token is SOMEWHERE in the file, so
        // the endpoint may pair any name with another row's url, description or distance
        // and stay green. Each row is therefore found by its own key and the rest of the
        // row asserted ON THAT LINE.
        //
        // THE KEY IS A CONJUNCTION, because a race's NAME IS NOT UNIQUE and a single-key
        // lookup silently resolves to the wrong row. An annual race entered in more than
        // one year gives several events the same `name`, so `.find()` on it returns the
        // FIRST edition for all of them and every assertion below compares one year's row
        // against another year's facts — green when the endpoint is wrong, red when it is
        // right. This is the same defect the old wall's suite records fixing in its own
        // `.find()`; it survived here because THIS file keyed on the name too, and nothing
        // caught it until one race appeared twice. Key on whatever combination
        // is unique for the row, never on a display string alone.
        const rowFor = (what: string, ...keys: string[]) => {
            const row = lines.find((line) => keys.every((key) => line.includes(key)));
            expect(row, `${what} must appear in llms.txt, keyed by ${keys.join(" + ")}`).toBeDefined();
            return row as string;
        };

        expect(llms.startsWith(`# ${METADATA.full_name}\n`), "H1 must be the full name").toBe(true);
        expect(lines[2].startsWith("> "), "a blockquote summary must follow the H1").toBe(true);
        expect(lines[2], "the blockquote must say who this is").toContain(CAREER[0].job_name);
        expect(lines[2], "the blockquote must carry the summary").toContain(METADATA.professional_summary);
        expect(llms).toContain(METADATA.description);
        expect(llms).toContain(CAREER[0].company);
        expect(llms).toContain(stravaProgress.updated_at);

        // NON-EMPTY, because `toContain("")` is true of every string. An emptied
        // `professional_summary` shipped three blank-ish lines with the whole suite green.
        expect(METADATA.professional_summary.length, "the summary must say something").toBeGreaterThan(0);
        expect(PROJECTS.length, "there must be projects to list").toBeGreaterThan(0);
        expect(GOALS.length, "there must be goals to list").toBeGreaterThan(0);
        expect(EVENTS.length, "there must be events to list").toBeGreaterThan(0);

        for (const goal of GOALS) {
            const row = rowFor(`${goal.goal_name}'s progress`, `- ${goal.goal_name}:`);
            expect(row, `${goal.goal_name}'s own numbers must be on its own line`)
                .toContain(`${goal.raw_progress} of ${goal.total_goal} ${goal.measurable_unit}`);
        }
        for (const event of EVENTS) {
            // Name AND date, which is what makes the row unique — see the note on `rowFor`.
            // FINDING the row is therefore also the date assertion that used to sit below
            // this loop: no line carrying both means the endpoint has separated a race from
            // its own date, and `rowFor` fails naming both keys. Re-adding a
            // `toContain(event.date)` here would only restate the key.
            const row = rowFor(`${event.name} (${event.date})`, event.name, event.date);
            // NOT EVERY RACE HAS A DISTANCE TO PRINT. An abandoned race with nothing recorded
            // has no honest figure — `raceKm` would hand back the ADVERTISED distance, i.e.
            // the claim that he covered a route he did not finish — so the endpoint omits the
            // clause entirely and this asserts the omission rather than demanding a number.
            if (patchState(event) === "dnf" && recordingsOf(event).length === 0) {
                expect(row, `${event.name} was abandoned with nothing recorded, so no distance may be claimed`)
                    .not.toMatch(/\d+\.\d\d km/);
            } else if (patchState(event) === "cancelled") {
                // The same omission for a race the organiser called off: nobody rode it, so the
                // advertised figure would claim a distance that was never covered.
                expect(row, `${event.name} was cancelled, so no distance may be claimed`)
                    .not.toMatch(/\d+\.\d\d km/);
            } else {
                expect(row, `${event.name}'s distance must be on its own line`)
                    .toContain(`${raceKm(event).toFixed(2)} km`);
            }
            expect(row, `${event.name}'s country must be on its own line`).toContain(event.country);
        }
        // TWO KINDS OF ENTRY. A public repo is keyed by its link and must carry its own name as
        // the label. A private one has no URL a reader can open, so it is a fact in the prose
        // ABOVE the first H2 (every H2 item must be a link, see the spec test below), on a line
        // that carries no link at all and is led by its label where it has one. Both kinds are
        // asserted present, so a list that loses either kind is red here.
        expect(PROJECTS.some((p) => p.repo_url), "there must be a public project").toBe(true);
        expect(PROJECTS.some((p) => !p.repo_url), "there must be a private project").toBe(true);
        const firstH2 = lines.findIndex((line) => line.startsWith("## "));
        for (const project of PROJECTS) {
            if (project.repo_url) {
                const row = rowFor(`${project.name}'s repo link`, `](${project.repo_url})`);
                expect(row, `${project.name} must be the label on its own repo link`)
                    .toContain(`[${project.name}](`);
                expect(row, `${project.name} must quote its description`).toContain(project.description);
            } else {
                const at = lines.findIndex((line) => line.endsWith(project.description));
                expect(at, `the private project "${project.description}" must appear in llms.txt`)
                    .toBeGreaterThan(-1);
                expect(at, `"${project.description}" is private, so it belongs in the prose above the first H2`)
                    .toBeLessThan(firstH2);
                expect(lines[at], `"${project.description}" is private, so its line may carry no link`)
                    .not.toMatch(/\]\(|https?:\/\//);
                if (project.name) {
                    expect(lines[at], `"${project.description}" must be led by its label`)
                        .toBe(`- ${project.name}: ${project.description}`);
                }
            }
        }

        // EVERY BUILT PAGE MUST BE LINKED, which nothing asserted: the whole `## Pages`
        // section could be deleted and the suite stayed green. llms.txt is a map of the
        // site, and a map missing the wall is the one failure it exists to prevent.
        for (const page of ownPages().filter((p) => p !== NOT_FOUND_PAGE)) {
            const url = new URL(page.replace(/^dist/, "").replace(/index\.html$/, ""), METADATA.site_url).href;
            expect(llms, `${page} is built but ${url} is linked from nowhere in llms.txt`)
                .toContain(`](${url})`);
        }
    });

    /**
     * llms.txt MUST SPLIT RACES THE WAY THE WALL DOES. The endpoint asks `patchState`;
     * the first draft compared `end_date ?? date` against `BUILD_DATE` instead, and that
     * is wrong on exactly one day — the day of a race. `patchState` asks `hasRecording`
     * BEFORE the clock, because a race run this morning is a patch today (#97). A date
     * comparison misses it, so the wall would read "finished" while llms.txt still read
     * "still to come".
     *
     * It was invisible when written: the most recent race already had yesterday's date.
     *
     * WHAT THIS GATE IS AND IS NOT, because the calibration came back green and that is
     * worth reporting rather than burying. Restoring the date comparison leaves this
     * PASSING on an ordinary day — the two predicates agree on every day that is not a
     * race day, so there is nothing to catch. It goes red on the day it matters, which is
     * the day the bug appears, and that is the whole of its value: it is a correct
     * assertion with a CALENDAR-DEPENDENT reach, not a proof that ran.
     *
     * Making it fire every day would need a synthetic event injected into the built
     * artifact, which `EVENTS` does not allow. The compensating cover is that
     * `patchState` itself — including the `hasRecording`-before-the-clock rule this
     * depends on — is unit-tested against pinned days in `tests/projection.test.ts`.
     */
    it("splits llms.txt races by patchState, not by a date comparison", () => {
        const llms = read("dist/llms.txt");
        // FIND THE BOUNDS BEFORE SLICING BETWEEN THEM. A missing marker makes `indexOf`
        // return -1, and `slice(-1, n)` is a silently empty or wildly wrong window rather
        // than an error -- so renaming a heading would have degraded this gate into one
        // that reports on a string nobody meant, instead of failing.
        //
        // THE MIDDLE SECTION IS CONDITIONAL, and asserting THAT is half of this gate. The
        // endpoint omits the DNF list when nothing was abandoned — an empty heading would
        // advertise a category the record does not hold — so the marker list is built from
        // the calendar and the presence of the heading is itself checked, both directions.
        // Deriving the markers without that check would let the section silently vanish.
        const dnfHeading = `${PATCHES.dnf_name}:`;
        const anyDnf = EVENTS.some((event) => patchState(event) === "dnf");
        expect(
            llms.includes(dnfHeading),
            `llms.txt must carry a "${dnfHeading}" section when, and only when, a race on the calendar was abandoned`,
        ).toBe(anyDnf);

        // THE CANCELLED LIST IS CONDITIONAL TOO, by the same rule and checked the same way.
        const cancelledHeading = `${PATCHES.cancelled_label} by the organiser:`;
        const anyCancelled = EVENTS.some((event) => patchState(event) === "cancelled");
        expect(
            llms.includes(cancelledHeading),
            `llms.txt must carry a "${cancelledHeading}" section when, and only when, a race on the calendar was cancelled`,
        ).toBe(anyCancelled);

        const markers = ["completed:", ...(anyDnf ? [dnfHeading] : []),
            ...(anyCancelled ? [cancelledHeading] : []), "Still to come:", "## Pages"];
        const bounds = markers.map((marker) => {
            const at = llms.indexOf(marker);
            expect(at, `llms.txt must contain the "${marker}" marker this gate slices on`)
                .toBeGreaterThan(-1);
            return at;
        });
        // Keyed by the STATE each section holds, so the loop below can ask one question per
        // event instead of enumerating pairs — and so a fourth state fails the coverage
        // check underneath rather than quietly landing in no section at all.
        const sections: Record<string, string> = {
            finished: llms.slice(bounds[0], bounds[1]),
            ...(anyDnf ? {dnf: llms.slice(bounds[1], bounds[2])} : {}),
            ...(anyCancelled ? {cancelled: llms.slice(bounds[markers.length - 3], bounds[markers.length - 2])} : {}),
            booked: llms.slice(bounds[markers.length - 2], bounds[markers.length - 1]),
        };
        for (const state of new Set(EVENTS.map((event) => patchState(event)))) {
            expect(Object.keys(sections), `llms.txt has no section for the "${state}" state`).toContain(state);
        }

        // THESE LISTS ARE THE WHOLE CALENDAR, SO THEIR HEADINGS MAY NOT NAME A YEAR.
        // `EVENTS` is every race in any year -- the scope rule above `eventsInYear` --
        // while `GOAL_YEAR` is what a goal card counts, and the first draft wrote "Races
        // and challenges in 2026" over the unfiltered list. That reads true only while
        // every race falls in one year, which is exactly why the wall dropped "My events
        // · 2026" from its own title. Unlike the split below, this fires on any day.
        //
        // TAKE THE WHOLE LINE, NOT THE SLICE. Written against `completed.split("\n")[0]`
        // this passed the very mutation it exists to catch: the slice begins AT the
        // "completed:" marker, so a heading of "Races and challenges in 2026, completed:"
        // puts the year BEFORE the window and the assertion inspects "completed:" alone.
        const headings = llms.split("\n")
            .filter((line) => line.endsWith("completed:") || line === "Still to come:" || line === dnfHeading
                || line === cancelledHeading);
        expect(headings, "every race-list heading must be found").toHaveLength(markers.length - 1);
        for (const heading of headings) {
            expect(heading, `"${heading}" names a year over the whole-calendar EVENTS list`)
                .not.toMatch(/\d{4}/);
        }

        // MATCHED ON DATE AND NAME, NOT ON NAME ALONE, and the calendar forces it: the
        // round-island ride appears THREE times under one name, and they are no longer all
        // in the same section — the 2023 running of it was abandoned. A bare
        // `section.includes(event.name)` reports every one of them as present in every
        // section that holds any of them, which is an assertion that cannot fail and
        // cannot discriminate. Reconstructing the rendered line also means a change to the
        // endpoint's format goes red here instead of degrading this into a check on a
        // string nobody emits.
        // AND THE DISTANCE CLAUSE, BECAUSE A DNF's KILOMETRES MEAN SOMETHING ELSE. In every
        // other bucket the figure is how long the race WAS; on an abandoned one it is how far
        // he got, and the row has to carry that itself — this file is written to be chunked,
        // so a row quoted away from its heading keeps the number and loses the meaning. The
        // second `expect` is what makes this discriminate rather than merely pass: without
        // it, labelling EVERY row is as green as labelling the right ones.
        // THE ADVERTISED FIGURE IS REACHED ONLY WHERE THERE ARE NO METRES, and that guard is
        // now the whole invariant rather than a convenience. A recorded race used to be unable
        // to carry a stored distance at all — the type forbade it — so reading the field
        // unconditionally gave `undefined km` for every one of them, which is what this
        // assertion caught when the two changes met. A recorded race CAN carry one now (it is
        // the organiser's own division, printed on the bib's ledger beside the ride), so
        // reading it unconditionally would no longer be loudly wrong: it would quietly print
        // 21.10 for a race that ran 22.45. The `parts.length > 0` branch is what keeps this
        // oracle independent of that, mirroring the precedence `raceKm` documents.
        /*
         * AN INDEPENDENT ORACLE, NOT A SECOND CALL TO THE ENDPOINT'S OWN EXPRESSION.
         *
         * This used to be `raceKm(event)` interpolated exactly as `llms.txt.ts` interpolates
         * it — byte-identical source on both sides. That gate could only ever see WHICH
         * expression the endpoint used, never what the expression PRODUCES, so it was green
         * on the day the endpoint told a crawler that an abandoned race had covered its full
         * advertised distance. A test that re-derives its expectation from the code under
         * test asserts nothing about the output.
         *
         * So the kilometres are re-derived here from the row's OWN STORED FIELDS, applying
         * Strava's rounding rule (metres, truncated DOWN to two places) rather than calling
         * the function that applies it. If `kmFromMetres` ever changes its rule, this goes
         * red — which is the point: the rule has been reversed twice, and a gate that
         * follows it silently is a gate that cannot notice.
         *
         * AND THE MICRON SNAP IS PART OF THE RULE, not part of the implementation. An oracle
         * that re-derives the arithmetic has to re-derive ALL of it: adding doubles is not
         * exact, so a three-part race can sum to 158469.99999999997 where the metres say
         * 158470, and a bare `Math.floor` then expects 158.46 for a race the site correctly
         * prints as 158.47. The first draft of this oracle omitted the snap and would have
         * turned the DEPLOY red against a correct build the day such a race was entered —
         * confidently wrong, in the direction that looks most rigorous. `raceKm` documents
         * the snap and why it is 1e-6; this mirrors it rather than calling it, and the
         * mirroring is the whole reason the oracle is worth having.
         */
        const expectedKm = (event: typeof EVENTS[number]): string => {
            const parts = recordingsOf(event);
            const metres = parts.reduce((m, r) => m + r.metres, 0);
            const km = parts.length > 0
                ? Math.floor(Math.round(metres * 1e6) / 1e6 / 10) / 100
                : (event as {advertised_km?: number}).advertised_km ?? NaN;
            return km.toFixed(2);
        };

        /*
         * AND THE ORACLE IS ITSELF GUARDED, because the calendar cannot guard it.
         *
         * The snap above only changes an answer for a race of THREE OR MORE parts — two doubles
         * cannot land on the wrong side of a hundredth, as `raceKm` says in place. When this was
         * written the calendar held seven one-part races and three two-part ones and nothing
         * else, so deleting the snap from this oracle left the whole suite green: measured, and
         * the same defect class three of this file's other gates had just been repaired for.
         *
         * NOTHING HERE ASSERTS THE CALENDAR STILL LOOKS LIKE THAT, deliberately. A first draft
         * of this block did — `EVENTS.every(e => recordingsOf(e).length < 3)` — and that is a
         * gate that goes RED THE DAY A CORRECT DATA EDIT LANDS, since a race split across three
         * activities is an ordinary thing this repo supports (a mechanical, then a lost signal).
         * It would have reddened the deploy on a true row while accusing a comment of being
         * stale, which is how a reader gets trained to loosen a gate. The fixture below does not
         * care either way: if such a race is entered, this simply stops being the ONLY thing
         * exercising the snap.
         *
         * `tests/content.test.ts` guards the snap inside `raceKm` with a synthetic fixture for
         * exactly this reason. This is the mirror's half, and it has to be a HAND-COMPUTED
         * figure rather than a second call to `raceKm` — the moment this asks `raceKm` what the
         * answer is, the oracle stops being independent and the gate below means nothing.
         *
         * 86432.4 + 47793.2 + 24244.4 is 158470 m exactly, which is 158.47 km. IEEE sums it to
         * 158469.99999999997, so an unsnapped floor prints 158.46 — a hundredth of a kilometre
         * the rider did not lose, and a DEPLOY reddened against a correct build.
         */
        const BOUNDARY = {
            date: "2020-01-01", name: "Float-boundary fixture", sport: "cycling", country: "Nowhere",
            elapsed_time: "1:00:00",
            recordings: [{id: "a", metres: 86432.4}, {id: "b", metres: 47793.2}, {id: "c", metres: 24244.4}],
        } as unknown as typeof EVENTS[number];
        expect(expectedKm(BOUNDARY),
            "the oracle must snap the summed metres to a micron before truncating, or a three-part "
            + "race prints a hundredth less than it rode and reddens the deploy against a correct build")
            .toBe("158.47");

        // "" means THE ROW MUST CARRY NO DISTANCE AT ALL — an abandoned race with nothing
        // recorded has no honest figure to give, and the advertised one would be the exact
        // claim the bib refuses. Asserted as an absence below rather than as a substring.
        const clauseFor = (event: typeof EVENTS[number]): string =>
            patchState(event) === "cancelled" ? "" : patchState(event) === "dnf"
                ? (recordingsOf(event).length === 0
                    ? ""
                    : `${PATCHES.recorded_row.toLowerCase()} ${expectedKm(event)} km`)
                : `${expectedKm(event)} km`;
        for (const event of EVENTS) {
            const state = patchState(event);
            const when = event.end_date ? `${event.date} to ${event.end_date}` : event.date;
            const line = `${when} — ${event.name}`;
            expect(llms.split(line).length - 1, `"${line}" must be listed exactly once in llms.txt`).toBe(1);
            for (const [bucket, text] of Object.entries(sections)) {
                expect(text.includes(line), `"${line}" is ${state}: wrong side of the "${bucket}" list`)
                    .toBe(bucket === state);
            }
            const row = llms.split("\n").find((l) => l.includes(line));
            expect(row, `"${line}" must be on a line of its own`).toBeDefined();
            const clause = clauseFor(event);
            if (clause === "") {
                expect(row, `${event.name} (${state}) has no ridden distance to give, so its row must claim no `
                    + `distance at all — the advertised figure would say he covered a route he did not finish`)
                    .not.toMatch(/\d+\.\d\d km/);
            } else {
                expect(row, `${event.name} (${state}) must print "${clause}"`).toContain(clause);
            }
            if (state !== "dnf") {
                expect(row, `${event.name} is ${state}, so its distance takes no "${PATCHES.recorded_row}" label`)
                    .not.toContain(PATCHES.recorded_row.toLowerCase());
            }
        }
    });

    /**
     * THE llms.txt FORMAT IS A SPEC, NOT A VIBE (llmstxt.org): H1, then a blockquote,
     * then free prose, then `##` sections whose every list item carries a REQUIRED
     * `[name](url)` link. The first draft of the endpoint put the goals under a
     * `## Goals` heading as bare `- Running: 168.8 of 600 km` bullets, which is exactly
     * what an H2 section may not contain -- they are facts, not links. This catches
     * that shape, which review did not.
     */
    it("keeps llms.txt to the spec: every H2 list item is a markdown link", () => {
        const lines = read("dist/llms.txt").split("\n");
        const firstH2 = lines.findIndex((line) => line.startsWith("## "));
        expect(firstH2, "llms.txt must have at least one H2 section").toBeGreaterThan(-1);

        // ASSERT THE WHOLE POPULATION BELOW THE FIRST H2, not the lines that happen to
        // begin "- ". The spec says an H2 section IS a file list, so every non-blank,
        // non-heading line down there must be a link item -- and stating it that way is
        // what makes the list MARKER irrelevant. Matching `- ` alone gated the spelling
        // rather than the rule: markdown treats `*`, `+` and `1.` as the same construct,
        // and the exact violation this test exists to catch shipped green written `* `.
        const LINK_ITEM = /^- \[[^\]]+]\(https?:\/\/[^)]+\)(: .+)?$/;
        const offenders = lines.slice(firstH2)
            .filter((line) => line.trim() && !line.startsWith("## "))
            .filter((line) => !LINK_ITEM.test(line));
        expect(offenders, `every line under an H2 must be a [name](url) item: ${offenders.join(" ;; ")}`)
            .toEqual([]);

        // AND NO SECTION MAY BE EMPTY. Deleting a section's items leaves the heading with
        // nothing under it, which the offender sweep above reads as clean -- an empty
        // population has no offenders in it.
        const sections = lines.slice(firstH2).join("\n").split(/^## /m).filter(Boolean);
        for (const section of sections) {
            const [name, ...rest] = section.split("\n");
            expect(rest.filter((line) => LINK_ITEM.test(line)).length,
                `## ${name} has no link items`).toBeGreaterThan(0);
        }
    });

    /**
     * THE TWIN IS THE SAME BYTES AS THE FILE IN THE REPOSITORY, which is the one claim the two
     * snapshots in `tests/design-system.test.ts` cannot make between them. Each of those compares
     * a document with a fresh call to `renderDesignDoc`, so both would stay green if the ROUTE
     * quietly rendered something else — a stamped copy, a different audience, a banner. This
     * reads the artifact the deploy uploads and compares it with the artifact a checkout holds.
     *
     * THE FAILURE IT IS FOR IS A DIVERGENCE NOBODY WOULD SEE. Two documents describing one design
     * system, one served and one committed, is exactly the shape `public/llms.txt` had before it
     * was derived: it drifted on every axis at once and nothing looked.
     */
    it("serves the design spec as the same bytes the repository commits", () => {
        expect(existsSync("dist/design.md"), "the markdown twin of /design is not in the build")
            .toBe(true);
        const served = read("dist/design.md");
        expect(served.length, "dist/design.md is empty").toBeGreaterThan(500);
        expect(served, "dist/design.md and DESIGN.md are two different documents about one design "
            + "system. They are rendered by one function on purpose; a route that adds a stamp, a "
            + "banner or a second audience to its copy breaks the only thing that keeps them honest")
            .toBe(read("DESIGN.md"));
    });

    /**
     * AND THE TOKEN FILE THE SAME WAY, for the same reason and against the same failure: two
     * files of token values, one served and one committed, with each matching only itself.
     *
     * IT IS PARSED RATHER THAN MERELY COMPARED. A markdown document that renders is a document;
     * a JSON file that does not parse is a 404 with a 200 status for every consumer of it, and
     * this one exists to be fetched by tools rather than read.
     */
    it("serves the design tokens as the same bytes the repository commits", () => {
        expect(existsSync("dist/design_tokens.json"), "the token file is not in the build").toBe(true);
        const served = read("dist/design_tokens.json");
        expect(() => JSON.parse(served), "dist/design_tokens.json does not parse").not.toThrow();
        expect(served, "dist/design_tokens.json and design_tokens.json are two different accounts "
            + "of one design system's tokens. They are rendered by one function on purpose")
            .toBe(read("design_tokens.json"));
    });

    /**
     * THE TWIN IS ANNOUNCED, IT IS ANNOUNCED ONCE, AND WHAT IT POINTS AT WAS ACTUALLY BUILT.
     *
     * `rel="alternate"` with a markdown type is how an agent finds a page's markdown without
     * guessing the URL, and it is a claim about THAT page: a second page carrying another
     * page's alternate would be pointing readers at a document about something else.
     *
     * IT USED TO NAME ONE PAGE AND IT CANNOT ANY MORE. While `/design` was the only page with
     * a twin, `const TWIN_PAGE = "dist/design/index.html"` was an honest way to say "this one
     * and no other". The wall has three twins now, so a hard-coded page would have had to
     * become a hard-coded LIST — an enumeration of the build kept in a test file, which is the
     * shape this suite exists to catch everywhere else.
     *
     * SO THE PROPERTY IS DERIVED INSTEAD, and it is strictly stronger than the one it replaces:
     * a page announces at most one alternate, and every announced alternate resolves to a file
     * the build actually emitted. That closes a hole the old gate had — it never checked that
     * the target existed, so a page could have advertised a twin the build had stopped
     * producing and stayed green. Both directions still hold: a page with no twin announces
     * nothing, and a page whose announcement points nowhere fails.
     *
     * THE NON-VACUITY FLOOR IS THE COUNT OF ANNOUNCING PAGES, because a build that emitted no
     * `.md` at all would satisfy every clause above by having nothing to check.
     */
    it("announces a markdown twin only where one was built, and never twice", () => {
        const announced = new Map<string, string[]>();
        for (const page of builtPages()) {
            const doc = parseHTML(read(page)).document;
            // The DOM rather than a regex over raw HTML: this file records what matching
            // `href=` by pattern cost, and an alternate is a `<link>` in the `<head>`.
            const hrefs = [...doc.querySelectorAll('link[rel="alternate"][type="text/markdown"]')]
                .map((el) => el.getAttribute("href") ?? "");
            announced.set(page, hrefs);
            expect(hrefs.length, `${page} announces ${hrefs.length} markdown alternates. A page has `
                + "one markdown rendering or none; two addresses on one page is two answers to "
                + "the question an agent is asking").toBeLessThanOrEqual(1);
        }

        const withTwin = [...announced].filter(([, hrefs]) => hrefs.length === 1);
        expect(withTwin.length, "no page in the build announces a markdown twin, so every clause "
            + "here is satisfied by having nothing to check").toBeGreaterThan(1);

        for (const [page, [href]] of withTwin) {
            const target = `dist${href}`;
            expect(existsSync(target), `${page} announces ${href}, and the build emitted no such `
                + "file. The announcement is how an agent finds the rendering, so one pointing at "
                + "a document that does not exist is worse than none").toBe(true);
            expect(read(target).length, `${target} is empty`).toBeGreaterThan(100);
        }
    });

    /**
     * EVERY BUILT PAGE MUST BE IN THE SITEMAP. This was once the wall's ONLY discovery
     * path — nothing on the home page linked to it — and the goal cards' next-race chips
     * have since closed that, which is why the assertion after this one exists. The
     * sitemap still matters and is still asserted; it is no longer load-bearing alone.
     *
     * The gate above only greps the index for the origin, which one page satisfies. A
     * review panel dropped three of four pages out of `sitemap-0.xml` through an
     * integration filter and the whole suite stayed green — the PR quadrupled the route
     * count and this was the assertion that did not widen with it.
     */
    it("lists every built page in the sitemap", () => {
        const urls = new Set(
            [...read("dist/sitemap-0.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]),
        );
        expect(urls.size, "the sitemap must list something").toBeGreaterThan(0);

        // The status page must be ABSENT, which is the assertion its exemption below is
        // worth. `@astrojs/sitemap` already excludes it — `STATUS_CODE_PAGES` is its own
        // set, nothing here configures it — so this pins behaviour the site depends on and
        // does not control.
        expect(
            [...urls].filter((u) => /\/404(\.html)?\/?$/.test(u)),
            "the 404 page is in the sitemap, which asks crawlers to index the page that says a page does not exist",
        ).toEqual([]);

        for (const page of ownPages().filter((p) => p !== NOT_FOUND_PAGE)) {
            // dist/index.html -> "/", dist/patches/cycling/index.html -> "/patches/cycling/"
            const path = page.replace(/^dist/, "").replace(/index\.html$/, "");
            const expected = new URL(path, METADATA.site_url).href;
            expect(urls.has(expected), `${page} is built but ${expected} is not in the sitemap`).toBe(true);
        }
    });

    /**
     * THE SITEMAP IS NOT THE CONTROL, which is what this test exists to say. A sitemap is a
     * hint about what to CRAWL; it says nothing about what to index, and nothing stops a
     * crawler reaching a URL it was linked to. The 404 was kept out of the sitemap — with an
     * assertion — while shipping `robots: index, follow`, a self-canonical to `/404/` and an
     * `og:url` to match. `/404/` is a URL the build never emits, and a page that answers 200
     * when fetched directly, declares itself indexable and canonicalises to a dead address is
     * the textbook soft-404 signal that `src/pages/404.astro` exists to prevent. Caught by a
     * review panel rather than by any of this file's gates.
     *
     * Its own test rather than a clause inside the sitemap one, because these three failures
     * used to report under "lists every built page in the sitemap" — a name that describes
     * neither the defect nor the fix, and would send the next reader to the wrong file.
     */
    it("asks crawlers not to index the page that says a page does not exist", () => {
        const head = parseHTML(read(NOT_FOUND_PAGE)).document;
        expect(head.querySelector('meta[name="robots"]')?.getAttribute("content"),
            "the 404 page asks crawlers to index it, which is the soft-404 signal it exists to prevent")
            .toContain("noindex");
        expect(head.querySelector('link[rel="canonical"]'),
            "the 404 page self-canonicalises to a URL the build does not emit — there is no dist/404/index.html")
            .toBe(null);
        expect(head.querySelector('meta[property="og:url"]'),
            "the 404 page advertises an og:url the build does not emit — the canonical's twin, same defect")
            .toBe(null);
    });

    /** …and the flag that does it must not leak onto a page that SHOULD be found. */
    it("leaves every real page indexable", () => {
        for (const page of builtPages().filter((p) => p !== NOT_FOUND_PAGE)) {
            expect(parseHTML(read(page)).document.querySelector('meta[name="robots"]')?.getAttribute("content"),
                `${page} is no longer indexable — the 404's noindex flag has leaked onto a real page`)
                .toBe("index, follow");
        }
    });

    /**
     * EVERY BUILT PAGE IS REACHABLE FROM `/` BY FOLLOWING LINKS — a walk, not a
     * "somebody links to it" check.
     *
     * The wall shipped with nothing on the home page pointing at it, so it was an indexed
     * page a reader could only arrive at from a search result; the goal cards' next-race
     * chips closed that, and a fix nothing asserts has a shelf life.
     *
     * IT HAS TO BE A WALK FROM THE ROOT, and that is not pedantry — the first version of
     * this gate asked only whether some other page linked to each one, and the mutation
     * that removes the chips SURVIVED it: `/patches` and `/patches/cycling` link to each
     * other, so an island of pages satisfies "linked from somewhere else" while being
     * exactly as unreachable as before. Verified by injecting that mutation both before
     * and after this rewrite.
     *
     * Stated over the whole build rather than as "the home page links to
     * /patches/cycling", so a fourth route joins the gate by existing.
     */
    it("reaches every built page from the site root by following links", () => {
        const pathOf = (page: string) => page.replace(/^dist/, "").replace(/index\.html$/, "");
        const byPath = new Map(ownPages().filter((p) => p !== NOT_FOUND_PAGE).map((page) => [pathOf(page), page]));
        expect(byPath.has("/"), "the site root must be built").toBe(true);

        // THE EXEMPTION EARNS ITSELF HERE. The 404 page is unreachable by design, but a
        // reader who lands on it by mistyping must not be stranded — it is the one page
        // whose whole job is to point back into the site, so it is required to link home
        // rather than merely permitted to be an island.
        // AN ANCHOR, NOT ANY href. Regexing the raw HTML for `href="/..."` also matched
        // `<link>` elements in <head>, and this page ships `<link rel="canonical">` — so the
        // assertion whose stated job is "what a stranded reader can click" was satisfied by
        // something no reader can click. The document is parsed instead, as everywhere else
        // in this file.
        const notFoundLinks = [...parseHTML(read(NOT_FOUND_PAGE)).document.querySelectorAll("a[href]")]
            .map((a) => a.getAttribute("href"));
        expect(notFoundLinks, `${NOT_FOUND_PAGE} is reachable from nothing, so a reader who lands on it can only `
            + "leave by an anchor it carries — and it carries none to the site root").toContain("/");

        /*
         * A SECOND KIND OF EXEMPTION, AND IT EXPIRES BY BEING ASSERTED FROM BOTH SIDES.
         *
         * The 404 above is exempt FOREVER — being unreachable is what that page is. A second kind
         * is exempt UNTIL SOMETHING LINKS TO IT, which is a different claim and needs a different
         * shape: the entry names the plan that will link it, and the loop below refuses to keep
         * the entry once the walk from `/` reaches the page anyway. So landing that plan turns
         * this list red rather than leaving a permanent hole behind, which is the whole
         * difference between an expiring exemption and a widened one.
         *
         * THE LIST IS EMPTY, AND IT EMPTIED BY WORKING. `/training/` sat here from plan 046,
         * which shipped the spine, until plan 047 pointed both goal cards' plates at it — at
         * which point the walk below reached the page and the second assertion in the loop went
         * red with the instruction to delete the entry rather than leave the hole behind. That is
         * the mechanism doing exactly what it was built for, and it is recorded here because an
         * empty list looks like a list nobody ever needed.
         *
         * KEEP IT EMPTY UNLESS THE SAME SITUATION RECURS: a page that must ship one plan before
         * the control that reaches it. Everything else is either reachable or a defect, and the
         * assertion at the foot of this test is what says so.
         */
        const AWAITING_A_CONTROL: {path: string, plan: string, why: string}[] = [];

        const walk = (roots: string[]) => {
            const seen = new Set<string>(roots);
            const queue = [...roots];
            let followed = 0;
            while (queue.length > 0) {
                const path = queue.shift()!;
                for (const m of read(byPath.get(path)!).matchAll(/href="(\/[^"#?]*)"/g)) {
                    const href = m[1].endsWith("/") ? m[1] : `${m[1]}/`;
                    followed++;
                    if (!byPath.has(href) || seen.has(href)) continue;
                    seen.add(href);
                    queue.push(href);
                }
            }
            return {seen, followed};
        };

        const fromRoot = walk(["/"]);
        expect(fromRoot.followed, "no internal links followed — this assertion would be vacuous").toBeGreaterThan(1);

        for (const entry of AWAITING_A_CONTROL) {
            expect(byPath.has(entry.path), `${entry.path} is exempted from the reachability walk and the `
                + "build does not emit it — delete the entry").toBe(true);
            expect(fromRoot.seen.has(entry.path), `${entry.path} is reachable from / now, so its exemption `
                + `has expired: ${entry.plan} has landed. Delete the entry rather than leaving a hole the `
                + "next unreachable page would fall through").toBe(false);
        }

        expect(
            [...byPath.keys()].filter((path) => !walk(["/", ...AWAITING_A_CONTROL.map((e) => e.path)]).seen.has(path)),
            "these pages are built and in the sitemap but cannot be reached from / by following links",
        ).toEqual([]);
    });

    /**
     * EVERY LINK TO A PAGE USES THE ADDRESS THE SITEMAP LISTS, which is the one the host
     * answers with a 200. Cloudflare Pages serves `dist/patches/index.html` at `/patches/` and
     * answers `/patches` with a 308 to it, so a link written without the slash costs a reader a
     * round trip and hands a crawler a redirect for every page on the site. Search Console
     * listed those addresses under "Page with redirect" (Coord #2172, December 2026), and the
     * walk above could not see it: it adds the slash before it looks the page up, because its
     * question is reachability, not address.
     *
     * Read from `<a href>` only. A `<link rel="alternate">` names a markdown twin, which is a
     * file and takes no slash.
     */
    it("links every page by the address the host serves it at, not one it redirects", () => {
        const pagePaths = new Set(builtPages().filter((p) => p !== NOT_FOUND_PAGE)
            .map((page) => page.replace(/^dist/, "").replace(/index\.html$/, "")));
        const redirected: string[] = [];
        let checked = 0;
        for (const page of builtPages()) {
            for (const a of parseHTML(read(page)).document.querySelectorAll("a[href]")) {
                const href = a.getAttribute("href") ?? "";
                const internal = href.startsWith("/") ? href
                    : href.startsWith(METADATA.site_url) ? `/${href.slice(METADATA.site_url.length).replace(/^\//, "")}`
                        : undefined;
                if (internal === undefined) continue;
                const path = internal.replace(/[?#].*$/, "");
                if (pagePaths.has(path)) checked++;
                else if (pagePaths.has(`${path}/`)) redirected.push(`${page}: ${href}`);
            }
        }
        expect(checked + redirected.length, "no links to pages found — this assertion would be vacuous").toBeGreaterThan(1);
        expect(redirected, "these links name a page without its trailing slash, so the host answers them with a redirect")
            .toEqual([]);
    });

    /**
     * THE ONE DAY THE BUILD WAS DRAWN FOR, asserted on the artifact rather than recomputed.
     *
     * `<meta name="build-date">` is what the wall assertions read to avoid comparing a page
     * built yesterday against today's clock, and nothing gated the tag itself: delete it, or
     * emit a different day per page, and the only symptom was a helper throwing elsewhere.
     * One build must stamp exactly one Singapore day on every page.
     *
     * Deliberately CLOCK-FREE — it compares the pages to each other and checks the shape, so
     * it can never redden on a future build day. A red suite blocks the deploy.
     */
    it("stamps every page with the one day the build was drawn for", () => {
        const stamps = new Map<string, string>();
        for (const page of builtPages()) {
            const found = [...read(page).matchAll(/<meta name="build-date" content="([^"]*)"/g)];
            expect(found.length, `${page} must carry exactly one <meta name="build-date">`).toBe(1);
            expect(found[0][1], `${page}'s build date must be an ISO day`).toMatch(/^\d{4}-\d{2}-\d{2}$/);
            stamps.set(page, found[0][1]);
        }
        expect(new Set(stamps.values()).size,
            `one build, one day: saw ${[...new Set(stamps.values())].join(", ")}`).toBe(1);
    });

    /**
     * A CONTROL AND THE PAGE IT OPENS MUST USE THE SAME WORDS, and this is the assertion
     * the previous revision needed and did not have.
     *
     * The goal cards offered "My cycling events" and the page that opened was headed
     * "Cycling patches", so a reader was handed one name and shown another the moment
     * they arrived. Both strings were individually defensible, both were reviewed, and
     * nothing could see the pair because no test read two pages at once.
     *
     * The rename that fixed it was not a preference either: a patch is a race COMPLETED
     * AND EARNED, and that page shows booked outlines beside earned bibs, so "patches"
     * named the wall after a subset of what is on it.
     *
     * Asserted across the built pages, in both directions — every goal control must be
     * headed by its destination, and no OTHER page may claim the same heading, which is
     * what stops the three walls collapsing back onto one title.
     */
    it("heads each destination with the words the control that reaches it wears", () => {
        const home = parseHTML(read("dist/index.html")).document;
        const design = parseHTML(read("dist/design/index.html")).document;
        const onHome = [...home.querySelectorAll(".events-link")];
        // THE HOME PAGE DRAWS THE PLATE ONLY WHEN NOTHING IS BOOKED. While races are booked the
        // next event block is a deck of cards, each linking to its own bib, and the cards wear
        // the race's name rather than the wall's heading, so they are not paired here. The plate
        // is still drawn on `/design` as the control's specimen, in every build, and that one is
        // read on every day so this gate is never vacuous. The goal cards that once carried one
        // plate per sport are gone (the C2 home page), so the sport walls are no longer reached
        // from `/`.
        //
        // `/training` is deliberately NOT paired by this gate. Its link on the home page is a
        // text link reading "Every year, week by week →", the owner's own words (record
        // 7217bc7c, 14 Dec), and the page is headed differently. His words win over the
        // pairing, and the link is not an `.events-link`, so this gate never reads it.
        expect(onHome.length, "the home page draws the plate exactly when nothing is booked")
            .toBe(bookedEvents().length === 0 ? 1 : 0);
        const specimens = [...design.querySelectorAll(".events-link")];
        expect(specimens.length, "/design draws no events control — this assertion would be vacuous")
            .toBeGreaterThan(0);
        const controls = [...onHome, ...specimens];

        const headings = new Map<string, string>();
        for (const control of controls) {
            const href = control.getAttribute("href")!;
            const label = (control.textContent ?? "").replace(/\s+/g, " ").trim();
            const page = `dist${href.replace(/\/$/, "")}/index.html`;
            expect(existsSync(page), `${href} is linked from the home page or /design but ${page} was not built`).toBe(true);

            const doc = parseHTML(read(page)).document;
            expect(
                doc.querySelector("h1")?.textContent?.replace(/\s+/g, " ").trim(),
                `the control says "${label}" and ${href} is headed differently — a reader is told one name and shown another`,
            ).toBe(label);
            headings.set(href, label);
        }

        const all = ownPages().map((page) => ({
            page,
            h1: parseHTML(read(page)).document.querySelector("h1")?.textContent?.replace(/\s+/g, " ").trim(),
        })).filter((p) => p.h1);
        expect(new Set(all.map((p) => p.h1)).size, `two pages share a heading: ${all.map((p) => `${p.page} "${p.h1}"`).join(", ")}`)
            .toBe(all.length);
    });

    /** THE ONE PAGE SERVED TWICE IS THE SAME PAGE TWICE: this year's training, by name and by year. */
    it("serves this year's training at two addresses, and no other page at more than one", () => {
        const twice = builtPages().filter((p) => !ownPages().includes(p));
        expect(twice.map((p) => p.replace(/\d{4}/, "YEAR"))).toEqual(["dist/training/YEAR/index.html"]);
        const main = (page: string) => parseHTML(read(page)).document.querySelector("main")!.outerHTML;
        expect(main(twice[0])).toBe(main("dist/training/index.html"));
        expect(read("dist/sitemap-0.xml")).not.toContain(twice[0].slice(4, -"index.html".length));
    });

    /**
     * EACH CARD IN THE NEXT EVENT DECK LANDS ON ITS OWN RACE. A card's href is
     * `/training/<year>/#<anchor>`, and a fragment that names no id drops the reader at the top
     * of the page with no error anywhere, so the target is read off the built page rather
     * than trusted. The ids are also held unique on every page, because a repeated id
     * sends the fragment to whichever one comes first.
     */
    it("lands each next event card on its race, and no page repeats an id", () => {
        const home = parseHTML(read("dist/index.html")).document;
        const cards = [...home.querySelectorAll('[data-deck="next-event"] .track a.ev')];
        expect(cards.length, "the deck draws one card per booked race").toBe(bookedEvents().length);
        for (const card of cards) {
            const href = card.getAttribute("href") ?? "";
            const match = /^(\/[^#]*)#(.+)$/.exec(href);
            expect(match, `the card ${href} carries no fragment`).not.toBeNull();
            const page = `dist${match![1].replace(/\/$/, "")}/index.html`;
            expect(existsSync(page), `${href} points at ${page}, which was not built`).toBe(true);
            const target = parseHTML(read(page)).document.getElementById(decodeURIComponent(match![2]));
            expect(target, `${href}: no element on ${page} has that id`).not.toBeNull();
            expect(target!.closest("[data-event]"), `${href} lands on something other than a race's box`).not.toBeNull();
        }

        for (const page of builtPages()) {
            const ids = [...parseHTML(read(page)).document.querySelectorAll("[id]")].map((el) => el.id);
            const repeated = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
            expect(repeated, `${page} repeats an id`).toEqual([]);
        }
    });

    /**
     * NO PAGE'S CSS IS DUPLICATED ACROSS PAGES — which is what "how much does a visitor
     * download" actually reduces to, and it is NOT the same claim as "exactly one chunk".
     *
     * THIS ASSERTION USED TO SAY `css.length === 1` and the docstring called that "a
     * claim about how much a visitor downloads". It was really a claim about a BYTE
     * COUNT: Astro's `inlineStylesheets: "auto"` inlines a component's scoped CSS up to
     * ~4kB and emits a chunk past it, so "one chunk" held only while the old wall's bib's
     * block stayed under the threshold. Adding one 15px line to the bib crossed it, and
     * the count went to two with nothing wrong.
     *
     * Measured both ways before rewriting this, because the change had to be shown to be
     * neutral rather than assumed:
     *
     *     visitor path            before (1 chunk + inline)      after (2 chunks)
     *     / only                  26.3kB                         26.3kB
     *     / then /patches         26.3 + 4.1 inline = 30.4kB     26.3 + 4.2 = 30.5kB
     *     all three patch pages   26.3 + 3 x 4.1 = 38.6kB        26.3 + 4.2 = 30.5kB
     *
     * So the split costs one extra request on the first wall page and SAVES 8kB across
     * the wall, because a chunk is cached where an inline block is re-sent per page. The
     * old assertion would have blocked that as a regression.
     *
     * What is left is the property that cannot be satisfied by luck: the same rule must
     * not ship twice. `pageCss()` stays per-page for the separate question of what the
     * cascade does on one page.
     */
    it("ships no CSS rule on more than one route's worth of files", () => {
        // Selector text is the unit: a rule duplicated across two chunks is bytes every
        // visitor to both pages pays twice, which is the thing the old count stood in for.
        const selectorsOf = (css: string) =>
            new Set([...css.matchAll(/(^|})\s*([^{}@]+)\{/g)].map((m) => m[2].trim()).filter(Boolean));
        const seen = new Map<string, string>();
        const shared: string[] = [];
        for (const {file, css} of cssChunks()) {
            for (const selector of selectorsOf(css)) {
                const first = seen.get(selector);
                if (first !== undefined && first !== file) shared.push(`${selector} in ${first} and ${file}`);
                else seen.set(selector, file);
            }
        }
        expect(shared.slice(0, 5), "these rules are emitted in more than one chunk").toEqual([]);

        // And no page may load a chunk while also inlining the same rules.
        for (const page of builtPages()) {
            const html = read(page);
            const inline = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join("\n");
            if (inline === "") continue;
            const linked = [...html.matchAll(/rel="stylesheet" href="([^"]+)"/g)]
                .map((m) => read(`dist${m[1]}`)).join("\n");
            const both = [...selectorsOf(inline)].filter((sel) => selectorsOf(linked).has(sel));
            expect(both.slice(0, 5), `${page} both inlines and links these rules`).toEqual([]);
        }
    });

    /**
     * KEEPS `pageCss()` HONEST, because every other CSS assertion in this suite is
     * only as complete as it is.
     *
     * Astro's default `inlineStylesheets: "auto"` decides at build time how much of
     * a page's CSS ships as a linked chunk and how much is inlined into a `<style>`.
     * That balance is not stable: measured, adding one four-line route moved 2,889
     * bytes — the whole layout block, `body`, and every theme custom property on
     * `:root[data-theme]` — out of the chunk and into the page, and turned 16 tests
     * across four files red with nothing wrong with the site.
     *
     * So the invariant is not "there is one stylesheet"; the one above covers that.
     * It is that whatever the page loads, `pageCss()` returns ALL of it. Then the
     * flip is invisible to every caller.
     *
     * THE BLIND SPOT IS CLOSED. When this was written the single-route build carried
     * no inline block at all, so the inline loop below was vacuous and said so. The
     * patch wall's three routes are the build that changed it: every page now ships
     * one inline `<style>` alongside the shared chunk, and the loop below is live on
     * all four. Asserted over every page rather than the home page, since the
     * rebalancing is Astro's decision per page and not a property of any one of them.
     */
    it("hands callers every byte of CSS each page loads, linked and inlined alike", () => {
        let inlineBlocks = 0;
        for (const page of builtPages()) {
            const html = read(page);
            const css = pageCss(page);
            const inline = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]!);
            const linked = [...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)].map((m) => m[1]!);
            inlineBlocks += inline.length;

            expect(inline.length + linked.length, `${page} must load CSS from somewhere`).toBeGreaterThan(0);
            for (const block of inline) expect(css, `${page}: an inlined <style> block is missing from pageCss()`).toContain(block);
            for (const href of linked) expect(css, `${page}: ${href} is missing from pageCss()`).toContain(read(`dist${href}`));

            // Coverage by length too, so a source cannot be dropped while its bytes
            // happen to appear inside another one.
            const bytes = [...inline, ...linked.map((h) => read(`dist${h}`))].reduce((n, s) => n + s.length, 0);
            expect(css.length, `${page}: pageCss() is shorter than its own sources`).toBeGreaterThanOrEqual(bytes);
        }
        // Non-vacuity for the half that used to be dead: if Astro stops inlining, the
        // loop above proves nothing about inline blocks and this says so rather than
        // passing quietly.
        expect(inlineBlocks, "no page ships an inlined <style> — the inline half of this test is vacuous again").toBeGreaterThan(0);
    });

    /**
     * The old idiom this replaced — `readdirSync("dist/_astro").find(…endsWith(".css"))`
     * — reads ONE arbitrary chunk and never sees an inlined block. It is green today
     * and wrong the moment a second route exists, which is the worst shape a test
     * helper can have. Fifteen call sites had it; this stops the sixteenth.
     *
     * The survivors in this file are deliberate: they count emitted files as an
     * output-hygiene check and never read a rule out of one. A test that legitimately
     * needs the rules PER FILE — "is this selector shipped twice" is such a question, and
     * `pageCss()` cannot answer it because a shared chunk is inside every page's union —
     * goes through `cssChunks()` in the helpers layer instead.
     */
    it("routes every CSS read in the suite through pageCss()", () => {
        const files = readdirSync("tests", {recursive: true, encoding: "utf8"})
            .filter((f) => f.endsWith(".ts"));
        const offenders = files.filter((f) => {
            // The HELPERS layer owns build-level reads — `pageCss()` is defined in one of
            // them and `cssChunks()` in another — and each says which question it answers.
            // Exempting the directory rather than a growing list of filenames is what keeps
            // this gate structural: a test that needs chunk files goes through a named
            // helper, which is the behaviour being enforced, not an exception to it.
            if (f.startsWith("helpers/")) return false;
            const src = read(`tests/${f}`);
            // ANY literal path INTO the asset directory, whichever function does the
            // reading. The previous pattern matched two spellings only — a
            // readdirSync-then-readFileSync chain, and this file's own `read` helper — so a
            // plain readFileSync of a named chunk inside that directory walked straight
            // through it while the docstring above claimed "every CSS read in the suite".
            // Verified by injecting exactly that in a scratch test file: the old pattern
            // passed it, this one fails it.
            //
            // LISTING the directory stays legal, which is why the path has to go DEEPER
            // than the directory itself: the JavaScript-count gate below lists it and never
            // opens a file, and that is the output-hygiene use this rule was always fine
            // with.
            //
            // NOTE THE SELF-REFERENCE TRAP — this comment cannot spell the path it is
            // matching, or the gate reports this file. It did, once.
            //
            // A computed path still evades this, and that is stated rather than papered
            // over: a regex over source cannot follow a variable. The helpers layer is
            // where computed chunk paths are supposed to live, and it is exempt.
            return /["'`]dist\/_astro\/[^"'`]/.test(src);
        });
        expect(offenders, "read the page's CSS with pageCss(), not by guessing a chunk filename").toEqual([]);
    });

    it("ships zero external JavaScript files", () => {
        const js = readdirSync("dist/_astro").filter((f) => f.endsWith(".js"));
        expect(js).toEqual([]);
    });

    it("copies the public assets the page links to", () => {
        for (const asset of ["favicon.ico", "preview.jpg", "resume.pdf"]) {
            expect(existsSync(`dist/${asset}`), `dist/${asset} must exist`).toBe(true);
        }
    });

    /**
     * Plan 011 migrated every emoji to presetIcons mask classes. This is the
     * gate that keeps them out: emoji pictographs must never appear in the
     * shipped page or stylesheet again. FE0F is the emoji variation selector; the
     * F000-block ranges cover pictographs, transport symbols and skin tones.
     *
     * `dist/llms.txt` IS SCANNED TOO, and the excuse this used to carry for skipping it
     * -- "the constants it quotes are gated elsewhere" -- was simply false. `PROJECTS`
     * and `METADATA.professional_summary` reach no page, so an emoji in either would have
     * been shipped by nothing else and read by nobody's test. Scanning the file is a
     * cheaper answer than the sentence explaining why it was not.
     */
    const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/u;

    it("ships no emoji in any page, stylesheet or text endpoint", () => {
        for (const page of builtPages()) {
            expect(read(page), `${page} ships an emoji pictograph`).not.toMatch(EMOJI);
            expect(pageCss(page), `${page}'s stylesheet ships an emoji pictograph`).not.toMatch(EMOJI);
        }
        for (const file of ["dist/llms.txt", "dist/robots.txt"]) {
            expect(read(file), `${file} ships an emoji pictograph`).not.toMatch(EMOJI);
        }
    });

    it("ships no HTML comments — rationale is source-side only (plan 016)", () => {
        for (const page of builtPages()) {
            expect(read(page), `${page} ships an HTML comment`).not.toContain("<!--");
        }
    });

    it("emits a usable CSS rule for every safelisted icon class", () => {
        const css = pageCss();
        const wanted = new Set([
            ...LINKS.map(({logo}) => iconClass(logo)),
            ...GOALS.map(({goal_logo}) => iconClass(goal_logo)),
            ...CAREER.map(({icon}) => iconClass(icon)),
        ]);
        for (const cls of wanted) {
            const rule = css.match(new RegExp(`\\.${cls}\\{([^}]*)\\}`))?.[1];
            expect(rule, `${cls} has no CSS rule — the safelist in uno.config.ts stopped matching`).toBeTruthy();
            expect(rule, `${cls} must be inline-block or it renders at zero size`).toMatch(/display:\s*inline-block/);
            expect(rule, `${cls} must carry a mask image`).toContain("--un-icon:url(");
        }
    });

    /**
     * 3:1 is the bar SC 1.4.11 sets for graphical objects. Strict conformance is
     * arguable here — the icon is aria-hidden and each card also names its sport in
     * the heading — so treat 3:1 as the standard we hold, not as a citation: it is
     * still the only visual cue on the bar itself.
     *
     * The icon is a presetIcons mask painted with `background-color: currentColor`,
     * so whatever `color` reaches the span IS the icon — and with no ink of its own
     * it inherited --text, which is #FAFAFA in dark mode: 1.89:1 on the pink fill.
     *
     * Resolved from the BUILT stylesheet, never from source: a utility UnoCSS
     * fails to generate ships no rule at all, and this has to go red when that
     * happens. It reads no progress value, so the daily Strava commit to
     * src/data/strava-progress.json cannot flip it.
     */
    // `expandHex` and `contrast` are helpers/contrast.ts's. The minifier shortens
    // #111111 to #111 and unquotes [data-theme='dark'], so a token read out of the
    // sheet has to be expanded before it can be compared with anything.

    /** The built stylesheet. Read lazily: the build runs in vitest's globalSetup. */
    const sheet = () => pageCss();

    const themeTokens = (css: string, theme: string): Record<string, string> => {
        const block = css.match(new RegExp(`\\[data-theme=['"]?${theme}['"]?\\]\\{([^}]*)\\}`))?.[1];
        expect(block, `the ${theme} theme block must ship its color tokens`).toBeTruthy();
        return Object.fromEntries(
            [...block!.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{3,6})/g)].map((m) => [m[1], expandHex(m[2])]),
        );
    };

    /**
     * What a class list actually paints for `prop`, per the shipped rules —
     * both the resolved hex and the custom property it came through.
     *
     * Everything downstream resolves through the ELEMENT's classes rather than
     * through a token name, and that is the point: a token can be re-toned
     * perfectly while the element quietly paints a different one.
     */
    const painted = (css: string, classes: string | null | undefined, prop: string, tokens: Record<string, string>) => {
        for (const token of classes?.split(/\s+/) ?? []) {
            const selector = `.${token.replace(/[^\w-]/g, (c) => `\\${c}`)}{`;
            const at = css.indexOf(selector);
            if (at < 0) continue; // UnoCSS generated nothing for this token.
            const body = css.slice(at + selector.length, css.indexOf("}", at));
            const value = body.match(new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+?)\\s*(?:;|$)`))?.[1];
            const named = value?.match(/^var\((--[\w-]+)\)/)?.[1];
            // A palette colour ships as rgb(r g b / var(--un-bg-opacity)).
            const rgb = value?.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/);
            const hex = named
                ? tokens[named]
                : rgb
                    ? `#${rgb.slice(1).map((n) => Number(n).toString(16).padStart(2, "0")).join("")}`
                    : value?.match(/^#[0-9a-fA-F]{3,6}$/)?.[0];
            // `color: inherit` on the icon rule resolves to nothing and falls through.
            if (hex) return {hex: expandHex(hex), via: named};
        }
        return undefined;
    };

    /**
     * --accent is the control's border and its hover ink, both non-text
     * graphics, so 3:1 against the surface they sit on. It shipped at 1.89:1 in
     * light mode for as long as the palette existed: hovering a control turned
     * its icon #F3A3AA on a #FAFAFA field. Nothing caught it because neither the
     * border nor the icon is text, and no contrast checker looks at either.
     */
    it("holds the control's accent at 3:1 against the surface it sits on", () => {
        const css = sheet();
        for (const theme of ["light", "dark"]) {
            const t = themeTokens(css, theme);
            const ratio = contrast(t["--accent"], t["--background"]);
            expect(
                ratio,
                `${theme}: accent ${t["--accent"]} on ${t["--background"]} is ${ratio.toFixed(2)}:1 — the control border and its hover icon need 3:1`,
            ).toBeGreaterThanOrEqual(3);
        }
    });

    /**
     * THE LIVE DOT, WHEREVER IT IS WORN. It is a status graphic, so it owes 3:1 to the page and to a
     * card, and it owns its colour, so re-toning a control cannot re-tone it. `/design` draws it on every
     * date; the training page does while the year runs, and only one dot on a page may move.
     */
    it("holds the live status dot at 3:1 against every surface, wherever it is worn", () => {
        const wearers = builtPages().filter((page) => parseHTML(read(page)).document.querySelector(".pulse-dot") !== null);
        expect(wearers, "/design must render the published live indicator").toContain("dist/design/index.html");
        for (const page of wearers) {
            const css = pageCss(page);
            const moving = [...parseHTML(read(page)).document.querySelectorAll(".pulse")].filter((p) => p.querySelector(".pulse-halo"));
            expect(moving.length, `${page} moves more than one live dot — now is one moment`).toBe(1);
            const paints = parseRules(css).filter((r) => r.at === "" && r.selectors.some((s) => /^\.pulse-dot(\[[^\]]*\])?$/.test(s)))
                .map((r) => ruleDecl(r.body, "background-color")).filter(Boolean);
            expect(paints, `${page}: the indicator must own its colour`).toEqual(["var(--status-live)"]);
            for (const theme of ["light", "dark"]) {
                const tokens = themeTokens(css, theme);
                for (const surface of ["--background", "--card-background"]) {
                    const ratio = contrast(expandHex(tokens["--status-live"]), expandHex(tokens[surface]));
                    expect(ratio, `${page} ${theme}: the live dot on ${surface} is ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(3);
                }
            }
        }
    });

    /**
     * THE HALO MOVES ONLY FOR A READER WHO HAS NOT ASKED FOR LESS MOTION, and it stops by itself after
     * three pulses, which is the owner's choice. Read off the shipped sheet, both ways: every rule that
     * animates it sits under the media query, and there is one, or the halo would be a second, still dot.
     */
    it("emits the live indicator's pulse only under prefers-reduced-motion: no-preference", () => {
        const wearers = builtPages().filter((page) => parseHTML(read(page)).document.querySelector(".pulse-halo") !== null);
        expect(wearers, "/design must render the published halo, on any date").toContain("dist/design/index.html");
        for (const page of wearers) {
            const animating = parseRules(pageCss(page)).filter((r) => ruleDecl(r.body, "animation") !== undefined
                && r.selectors.some((s) => /\.pulse-halo(\[[^\]]*\])?$/.test(s)));
            expect(animating.length, `${page}: no rule animates the halo`).toBeGreaterThan(0);
            for (const rule of animating) {
                expect(rule.at ?? "", `${page}: the halo moves for a reader who asked for less motion`).toMatch(/prefers-reduced-motion:\s*no-preference/);
                expect(ruleDecl(rule.body, "animation"), "three pulses, then still").toMatch(/(^|\s)3(\s|$)/);
            }
        }
    });

});

/**
 * The controls' offset plate was invisible from the day the surface was written:
 * presetWind3 expands a geometry-only shadow to
 * `--un-shadow: <offsets> var(--un-shadow-color)` with NO fallback, nothing on
 * the page ever defines `--un-shadow-color`, and an unresolvable var makes the
 * whole `box-shadow` invalid at computed-value time — so it computed to `none`.
 * The portrait escaped because its shadow was written as one complete arbitrary
 * value, which emits `var(--un-shadow-color, <colour>)`.
 *
 * A rendered-colour test cannot see this (there is no browser here) and a class
 * test cannot either (the classes were present the whole time). So this asserts
 * the mechanism: every offset plate must ship a resolvable colour.
 */
/**
 * A hover style is a promise that something happens if you click. The eight
 * bento cards are plain containers — nothing about one responds to a pointer —
 * and they nonetheless grew an accent border on hover, which reads as "this is
 * a link" to anyone with a mouse and means nothing to anyone without one.
 *
 * Written against every hover rule in the sheet rather than against the card,
 * so the same mistake on a future element is caught too.
 */
/**
 * THE GATE WHOSE ABSENCE LET FIVE LINKS SHIP LOOKING LIKE PROSE.
 *
 * Two friends reviewing the site reported that they did not know the goal cards' "My cycling
 * events" could be clicked, and did not know a bib could be. Auditing the class rather than the
 * two instances found three more, of which the worst was never reported because nobody could
 * guess it was a link at all: the company name on each role card carried exactly `text-xs
 * font-light`, the same two classes as the date line directly above it — no colour delta, no
 * glyph, no hover. Measured on the shipped build at 1024x600, the goal-card control against its
 * neighbouring figure line: both rgb(250,250,250), both 12px, no decoration. A contrast ratio of
 * 1.00:1 between a link and a sentence.
 *
 * Every one of those passed every assertion in this suite, because nothing asked the question.
 *
 * WHAT COUNTS AS A SIGNIFIER, and the list is deliberately of KINDS rather than of elements:
 *
 *   1. `.control-cta`      the offset plate under an accent border, holding a label and a
 *      trailing mark — a card's ONE action, worn three times on the home page. There was a
 *      second plated class beside it, a 64x48 icon-only box worn by the six social links and
 *      the theme toggle; it is retired, and the row that wore it is a strip of glyph chips.
 *      `classList.contains` is exact, so this list needs every name that is really worn —
 *      the goal cards' links went unsignified for as long as it named only the other one
 *   2. `.text-link`        the shared text-link idiom — the wall's Home link, the role cards
 *   3. `.chip`             the quiet bordered kind — the wall's filter row and every item in
 *      the page header. It was keyed on `.patch-filter a` while the chip was one page's
 *      descendant selector, and this gate having to name a page's private selector was the
 *      tell that the site shipped a kind of control the design system did not publish.
 *      `.chip-icon` is deliberately NOT on this list: the probe below matches an exact class
 *      token, and every wearer of the glyph box is icon-only and passes under kind 4
 *   4. an icon-only control whose accessible name is carried by an `sr-only` span (the Now
 *      card's explainer, which is a 24px icon target and is legitimately not a text link)
 *   5. `.bib-stub-link`    a line on a bib's stub, whose signifier is the stub itself — the
 *      mark, the label at the bib's emphatic weight, and the perforation the list is drawn
 *      with. Required to be INSIDE a `.bib-stub`, so wearing the class is not enough
 *
 * NO PER-CATEGORY FLOOR. Asserting that some link of each kind exists would be a hand-counted
 * property of today's content: zero bibs carry any destination at all every January after the
 * rollover, and
 * a red suite BLOCKS THE DEPLOY, so that failure is a failed production deploy caused by ordinary
 * data entry. The loop is vacuous only if a page has no links, which IS checked.
 *
 * It reads the shipped stylesheet through `parseRules` and matches selectors by regex rather
 * than using this file's local `decl(css, classes, prop)` helper, which does a literal `.token{`
 * lookup and so cannot see `.patch-filter[data-astro-cid-…] a[…]{border:…}` — the exact form
 * every Astro scoped style in this repo takes.
 */
/**
 * FORCED COLOURS MUST NOT PAINT A SYSTEM COLOUR ON TOP OF ITSELF.
 *
 * The defect this exists for, measured on this branch before it was closed: the goal card's
 * control had `@media (forced-colors: active) { .events-link span { forced-color-adjust: none;
 * background-color: LinkText } }`. That was written when the anchor had one child — the
 * decorative arrow. Wrapping the label in an element for the text-zoom fix gave it a second,
 * and the label took the arrow's treatment: a LinkText background under the anchor's inherited
 * `color: LinkText`, so the words painted on their own colour. Label ink rgb(0,0,159) on
 * background rgb(0,0,159), 102.95 x 16px, a ratio of exactly 1.00:1 — the whole of the home
 * page's primary call to action reduced to a solid block, on both cards, in a mode this repo
 * deliberately supports.
 *
 * WHY NOTHING CAUGHT IT. Eleven mutations had been run against that component and all were
 * killed; every one of them deleted or altered a DECLARATION, and this defect lived in a
 * SELECTOR's reach. The nearest gate matched the rule by regex and read declarations out of
 * it without ever asking which elements it hits, so it certified the broken selector and the
 * fixed one identically. Resolving the selector against the built DOM is the whole point.
 *
 * THE INVARIANT IS NOT "SUCH A RULE MAY NOT REACH TEXT", and getting that wrong would fail
 * correct code: `.patch-filter .chip[aria-current="page"]` legitimately paints `background-color:
 * Highlight` on a chip that has words. It is safe because it also declares `color:
 * HighlightText` — the PAIRED system colour, which is the pairing forced-colours mode
 * guarantees a contrast for. So the rule is: opt out and paint a background, and you owe the
 * matched element a foreground that is its background's documented pair.
 */
describe("forced colours never paint a system colour on top of itself", () => {
    // CSS Color 4's system colour pairs, as the pairs a UA guarantees to contrast.
    const PAIRS: Record<string, string[]> = {
        canvas: ["canvastext", "linktext", "visitedtext", "activetext"],
        canvastext: ["canvas"],
        highlight: ["highlighttext"],
        highlighttext: ["highlight"],
        linktext: ["canvas"],
        buttonface: ["buttontext"],
        buttontext: ["buttonface"],
        field: ["fieldtext"],
        fieldtext: ["field"],
    };

    /**
     * THIS IS AN ADDITION, NOT A REPLACEMENT, AND THE DIFFERENCE WAS A REAL DEFECT.
     *
     * The per-page floor below was once relaxed BUILD-WIDE, to "some page has such rules",
     * with this comment claiming nothing was weakened. That claim was false, and a review
     * caught it by measurement: with the floor relaxed, every forced-colours rule can be
     * deleted from all three patch-wall pages and the full suite still passes 327/327. Because
     * `pageCss()` resolves per page, the per-page floor is the ONLY assertion reaching the
     * wall's forced-colours rules at all.
     *
     * What survives from that attempt is genuinely worth keeping, which is why it is still
     * here: a build-wide check that the `at` filter matches SOMETHING. The floor alone could
     * not catch a filter that stopped recognising `forced-colors` — every page would fail
     * identically and the failure would read as a site-wide styling regression rather than as
     * a broken test. And `rules.length > 0` per page is the question the floor is standing in
     * for: did `pageCss()` resolve this page's CSS at all.
     *
     * THE FLOOR COUNTS RULES THE PAGE OWNS, NOT RULES THE LAYOUT GIVES IT, and that distinction
     * IS the assertion. When the eight per-component rules for decorative marks became one block
     * in `BasicLayout.astro`, every page started shipping forced-colours rules for free — so a
     * floor counting ALL of them is satisfied everywhere by three rules no page owns, and the
     * patch wall's own rules go back to being reachable by nothing. Measured: with the shared
     * block in place, every forced-colours rule the wall owns (`.bib`'s border-width pair —
     * which the old wall's bib argued is the ONLY channel separating an earned bib from an outline in
     * this mode — `.bib-stub-link`'s LinkText, `.bib-stub`'s perforation, the focus ring, and the
     * sport chip's Highlight pin) can be deleted and the suite stays green at 475. Against the
     * revision before the consolidation the same deletion is RED on all three wall pages.
     *
     * So the count excludes the shared mark rules by selector, and THE 404 IS EXEMPT BY NAME
     * AGAIN — but asserted rather than skipped. `toBe(0)` on the page that owns none is what
     * proves `SHARED_MARK_SELECTOR` still matches the layout's rules: mutate that regex to match
     * nothing and, without this arm, the floor silently goes back to counting the shared block
     * and the hole reopens green. A named exemption loses exactly one page; a predicate nobody
     * checks loses every page, which is the same trade this comment already calls the easy
     * mistake.
     */
    it("ships forced-colors rules somewhere, so the per-page assertion below can bite", () => {
        const pagesWithRules = builtPages()
            .filter((page) => parseRules(pageCss(page)).some((r) => (r.at ?? "").includes("forced-colors")));
        expect(pagesWithRules.length, "no page in the build ships a single forced-colors rule — either the site "
            + "stopped declaring them or the `at` filter below stopped recognising them, and every per-page "
            + "assertion has gone vacuous").toBeGreaterThan(0);
    });

    it.each(builtPages())("pairs every opted-out background with a readable foreground (%s)", (page) => {
        const doc = parseHTML(read(page)).document;
        const rules = parseRules(pageCss(page));
        expect(rules.length, `${page} resolved to no CSS at all — pageCss() found nothing, so every assertion `
            + "in this test would pass by having nothing to look at").toBeGreaterThan(0);
        const forced = rules.filter((r) => (r.at ?? "").includes("forced-colors"));
        // The per-page floor, counting only what the PAGE owns. See the note above this test.
        const pageOwned = forced.filter((r) => !r.selectors.every((s) => SHARED_MARK_SELECTOR.test(s)));
        if (page === NOT_FOUND_PAGE) {
            expect(pageOwned.length, `${NOT_FOUND_PAGE} now owns a forced-colors rule, or `
                + "SHARED_MARK_SELECTOR stopped matching the layout's shared mark rules — either way the "
                + "floor below has gone back to counting rules no page owns").toBe(0);
        } else {
            expect(pageOwned.length, `${page} ships no forced-colors rules of its OWN — the shared mark `
                + "block in BasicLayout.astro does not count, so this assertion would be vacuous")
                .toBeGreaterThan(0);
        }

        const matches = (sel: string, el: Element) => {
            try {
                return el.matches(structuralSelector(sel));
            } catch {
                return false;
            }
        };

        const offenders: string[] = [];
        for (const rule of forced) {
            if (decl(rule.body, "forced-color-adjust") !== "none") continue;
            const bg = (decl(rule.body, "background-color") ?? decl(rule.body, "background"))?.trim().toLowerCase();
            if (bg === undefined || /^(transparent|none|0)$/.test(bg)) continue;

            for (const sel of rule.selectors) {
                let hit: Element[];
                try {
                    hit = [...doc.querySelectorAll(structuralSelector(sel))];
                } catch {
                    continue;
                }
                for (const el of hit) {
                    // A mark, a bar, a glyph mask — nothing to read, nothing to lose.
                    if (!(el.textContent ?? "").trim()) continue;

                    // It has words. The last forced-colors rule reaching it must give it an ink
                    // that is this background's documented pair.
                    const ink = forced
                        .filter((r) => r.selectors.some((s) => matches(s, el)))
                        .map((r) => decl(r.body, "color"))
                        .filter((v): v is string => v !== undefined)
                        .map((v) => v.trim().toLowerCase())
                        .pop();

                    if (ink === undefined || ink === bg || !(PAIRS[bg] ?? []).includes(ink)) {
                        offenders.push(
                            `${sel} paints ${bg} behind "${(el.textContent ?? "").trim().slice(0, 26)}" `
                            + `(<${el.tagName.toLowerCase()} class="${(el.getAttribute("class") ?? "").slice(0, 30)}">) `
                            + `whose forced-colors ink is ${ink ?? "inherited"}`,
                        );
                    }
                }
            }
        }

        expect(
            [...new Set(offenders)],
            "an element that opts out of forced colours and paints a background must declare the PAIRED "
            + "system foreground. Measured on this branch before the fix: the goal control's label rendered "
            + "LinkText on LinkText across 102.95x16px — contrast exactly 1.00:1, the words gone",
        ).toEqual([]);
    });
});

describe("every link on every page says that it is one", () => {
    it.each(builtPages())("gives each link a signifier a reader can perceive (%s)", (page) => {
        const doc = parseHTML(read(page)).document;
        const links = [...doc.querySelectorAll("a")];
        expect(links.length, `${page} has no links — this assertion would be vacuous`).toBeGreaterThan(0);

        // The bordered-chip case is only a signifier while the border is really shipped, so the
        // rule is read rather than assumed. Same reasoning as the decoration check on the goal
        // card's control: a class proves intent and a rule proves the drawing.
        //
        // AND THE RULE MUST BE UNCONDITIONAL, which the first version of this probe did not
        // require. It accepted ANY `.patch-filter` rule carrying a border — including
        // `.patch-filter a:hover`, which is a signifier only for a reader who has a pointer.
        // A hover-only affordance is the precise defect this whole gate exists to catch, so a
        // gate that accepts one is worse than no gate: deleting the chips' permanent border left
        // the suite green at 264/264. It also matched `.patch-filter-count`, a sibling class that
        // draws nothing, because `\b` treats the hyphen as a boundary — hence the descendant
        // requirement rather than a bare class match.
        //
        // THE STATE TEST IS STRUCTURAL NOW, AND IT HAD TO BECOME SO. It was a list of pseudo-
        // classes, which was complete for the states that existed when it was written and
        // silently incomplete the moment a held-press state spelled `[data-leaving]` arrived:
        // an attribute is not a pseudo-class, so the held rule read as unconditional and
        // satisfied this check on its own. Measured — with the chips' permanent border deleted
        // the wall shipped borderless prose on all three pages and the suite stayed green at
        // 290/290, which is exactly the "worse than no gate" case the paragraph above names.
        // `isStateful` asks the inverted question (is everything here structure?), so the next
        // state cannot walk through it either. See tests/helpers/css.ts.
        //
        // THE CHIP IS A REAL KIND NOW, so this reads its own class rather than one page's
        // descendant selector. It used to be keyed on `.patch-filter a` — the wall's filter row
        // was the only wearer, and the fact that THIS GATE had to name a page's private selector
        // was the tell that the site shipped a kind of control the design system did not
        // publish. The condition is unchanged in substance and strictly wider in reach: the
        // border still has to be really shipped and really unconditional, and now every wearer
        // of the kind is covered rather than the three anchors that happened to live in one nav.
        const chipIsDrawn = parseRules(pageCss(page)).some(
            (r) => r.selectors.some((sel) => /(^|[^\w-])\.chip(?![\w-])/.test(sel) && !isStateful(sel))
                && (decl(r.body, "border") ?? decl(r.body, "border-width")) !== undefined
                && (decl(r.body, "border") ?? decl(r.body, "border-color")) !== undefined,
        );

        // THE NEXT EVENT DECK'S CARD IS A WHOLE-CARD LINK, and it is signified the way the
        // signed mockup draws it: a hairline box round the card and an arrow after the race's
        // name. Both are read rather than assumed, for the chip's reason above: the border must
        // be an unconditional rule in the shipped sheet, and the arrow must be in the card.
        const cardIsDrawn = parseRules(pageCss(page)).some(
            (r) => r.selectors.some((sel) => /(^|[^\w-])\.ev(?![\w-])/.test(sel) && !isStateful(sel))
                && decl(r.body, "border") !== undefined,
        );

        // THE TRAINING PAGE'S FOUR KINDS OF LINK, each signified as the signed page draws it: a year
        // is a hairline box in a row of them, the next event a box with an arrow, This week a ruled
        // name with an arrow, and a record's own links are ruled. The box and the rule are read off
        // the sheet, unconditional, as the chip's border is.
        const shipped = (name: string, props: readonly string[], value: RegExp) => parseRules(pageCss(page)).some(
            (r) => r.selectors.some((sel) => new RegExp(`\\.${name}(\\[data-astro[^\\]]*\\])?$`).test(sel) && !isStateful(sel))
                && props.some((p) => value.test(decl(r.body, p) ?? "")));
        const boxed = (name: string) => shipped(name, ["border"], /solid/);
        const ruled = (name: string) => shipped(name, ["text-decoration", "text-decoration-line"], /underline/);

        const unsignified = links.filter((a) => {
            if (a.classList.contains("control-cta")) return false;
            if (a.classList.contains("year-item") && a.closest("nav") && boxed("year-item")) return false;
            if (a.classList.contains("up-next") && a.querySelector(".go") && boxed("up-next")) return false;
            if (a.classList.contains("this-week") && a.querySelector(".go") && ruled("this-week-name")) return false;
            if (a.classList.contains("record-link") && ruled("record-link")) return false;
            if (cardIsDrawn && a.classList.contains("ev") && a.closest(".deck .track")
                && a.querySelector(".go")) return false;
            // A FINISH CARD IS THE PATCH ITSELF, a black plate with the event's own edge, and it
            // carries the same arrow; the deck's last card is an underlined line in a hairline box.
            if (a.closest(".deck .track") && a.classList.contains("finish") && a.querySelector(".go")) return false;
            if (a.closest(".deck .track") && a.classList.contains("all") && /→$/.test((a.textContent ?? "").trim())) return false;
            if (a.classList.contains("text-link")) return false;
            if (chipIsDrawn && a.classList.contains("chip")) return false;
            // An icon-only control: no visible words at all, and its name comes from an sr-only
            // span. If it ever grows visible text it stops qualifying here and must wear an
            // idiom like everything else.
            //
            // "VISIBLE" MEANS WHAT A READER CAN SEE, NOT WHAT IS A DIRECT TEXT NODE, and the
            // difference is not academic — it was measured. This read `a.childNodes` filtered to
            // `nodeType === 3`, so a link whose words sit inside SPANS scored as having none and
            // took this branch as though it were a bare glyph. The patch wall's stub lines are
            // exactly that shape (`<span class="bib-stub-label">17.90 km</span>`): they carry
            // visible words and were being exempted here as icon-only, so the affordance this
            // gate exists to check was never checked for them. Excluding `.sr-only` subtrees and
            // reading the rest of `textContent` is what the branch always meant. The genuinely
            // icon-only controls are unaffected — they have no visible text under either reading,
            // and the intro card's six destinations are exactly this shape — a glyph box with an
            // sr-only name — which is why the glyph chip needs no entry of its own above.
            const srOnly = a.querySelector(".sr-only");
            const seen = a.cloneNode(true) as Element;
            for (const hidden of [...seen.querySelectorAll(".sr-only")]) hidden.remove();
            const visibleText = (seen.textContent ?? "").trim();
            if (srOnly && !visibleText) return false;
            // A BIB'S LINKS ARE THE LINES ON ITS STUB, AND THE STUB IS THE SIGNIFIER. This used
            // to be TWO exemptions — one for the whole bib as an anchor wrapping a visible action
            // row, one for a split race's lines — because a bib was sometimes the control and
            // sometimes held them. It is never the control now: a race can have a results sheet
            // AND a recording, anchors do not nest, so every destination is a line. One exemption
            // is what is left, and it is the narrower of the two.
            //
            // WHAT MAKES IT A SIGNIFIER IS NOT THE CLASS. The line is drawn in the bib's own
            // idiom rather than as prose — a mark, an imperative label at the bib's emphatic
            // weight, and the perforated stub it sits on, which is the material vocabulary for
            // "this part comes away". A ruled link was built first and rejected: a bib is a
            // printed artifact and a rule is a web convention imported into a paper one.
            //
            // KEYED ON THE LINE BEING INSIDE A STUB, so a `.bib-stub-link` that ever escaped one
            // would still be caught — the perforation is on the list, so a line outside it has no
            // signifier at all.
            if (a.classList.contains("bib-stub-link") && a.closest(".bib-stub")) return false;
            return true;
        });

        expect(
            unsignified.map((a) => `${a.getAttribute("href")} "${(a.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 46)}"`),
            `${page} ships links drawn like static text. A link needs one of: .control-cta, .text-link, a deck card (.ev) with its border and arrow, `
            + "a really-drawn .chip, an sr-only-named icon control, or a .bib-stub-link on a "
            + "bib's .bib-stub. This is the gate whose absence let five links ship unreadable as links",
        ).toEqual([]);
    });
});

describe("hover styles promise only interactions that exist", () => {
    const INTERACTIVE = new Set(["a", "button", "input", "select", "textarea", "summary", "label"]);

    /**
     * Drops every pseudo-class and pseudo-element, arguments and all, so what is left is the
     * element the rule draws. The arguments are matched with BALANCED parentheses: the year
     * chart's `:not(:has(:focus-visible))` nests two deep, and a one-level pattern left a stray
     * `)` that linkedom cannot parse. An escaped colon is part of a UnoCSS class name and stays.
     */
    const stripPseudos = (s: string): string => {
        let out = "";
        for (let i = 0; i < s.length; i++) {
            if (s[i] !== ":" || s[i - 1] === "\\") {
                out += s[i];
                continue;
            }
            i += s[i + 1] === ":" ? 2 : 1;
            while (i < s.length && /[\w-]/.test(s[i])) i++;
            if (s[i] === "(") {
                for (let depth = 0; i < s.length; i++) {
                    if (s[i] === "(") depth++;
                    else if (s[i] === ")" && --depth === 0) break;
                }
            } else i--;
        }
        return out;
    };

    it("strips nested pseudo-class arguments whole", () => {
        expect(stripPseudos(".a:not(:has(:focus-visible)) .b:hover .md\\:hover\\:x::before")).toBe(".a .b .md\\:hover\\:x");
    });

    /**
     * Run against EVERY page. The patch wall was the first thing on this site to put a
     * hover style on something other than a plated control — the filter row's links and the
     * back link both take one — and a home-page-only check would never look at either.
     */
    it.each(builtPages())("applies no hover rule to an element that cannot be interacted with (%s)", (page) => {
        const css = pageCss(page);

        // Match on SELECTORS, not class tokens. An earlier version only
        // recognised `.token:hover`, so an Astro scoped <style> — the idiomatic
        // form in this repo, ProgressBar already ships one — could put the accent
        // border back on all eight cards as `div[data-astro-cid-…]:hover` with
        // the suite green. Verified: that mutation now goes red.
        //
        // A chunk between two `}` is `<at-rule preamble>{<selector list>{<decls>`,
        // so the selector list is always the penultimate `{`-separated part.
        const hovered = css
            .split("}")
            .flatMap((chunk) => {
                const parts = chunk.split("{");
                return parts.length < 2 ? [] : parts[parts.length - 2].split(",");
            })
            .map((s) => s.trim())
            // Only real state pseudo-classes. `\:hover` inside an escaped UnoCSS
            // token (`.md\:hover\:border-…`) is part of the class NAME, and
            // stripping it blindly yields a selector linkedom cannot parse —
            // which would fail the build on a legitimate hover utility.
            .filter((s) => /(?<!\\):hover(?![\w-])/.test(s))
            .map(stripPseudos);
        expect(hovered.length, "the sheet must ship at least one hover rule — the controls have one").toBeGreaterThan(0);

        const doc = parseHTML(read(page)).document;
        const offenders: string[] = [];
        const matched = new Set<Element>();
        // Deliberately not wrapped in try/catch: a selector this cannot parse
        // must go red and be handled, because swallowing the throw is exactly
        // how this guard would become unable to fail.
        for (const selector of hovered) {
            for (const el of doc.querySelectorAll(selector)) matched.add(el as Element);
        }
        for (const el of matched) {
            const worn = el.getAttribute("class") || `<${el.tagName.toLowerCase()}>`;
            let node: Element | null = el;
            let interactive = false;
            while (node && !interactive) {
                interactive = INTERACTIVE.has(node.tagName.toLowerCase()) || node.hasAttribute("tabindex");
                node = node.parentElement;
            }
            if (!interactive) offenders.push(`<${el.tagName.toLowerCase()}> wears ${worn}`);
        }
        expect(offenders, "a hover style here advertises an affordance that does not exist").toEqual([]);
    });
});

/**
 * A HOVER STYLE MUST NEED A POINTER TO PRODUCE IT.
 *
 * THE DEFECT, reported from a physical iPhone 15 Pro Max against a deploy preview: one goal
 * card's way out sat in accent red while its sibling did not. A touch browser has no pointer
 * to move away, so it applies `:hover` on tap and holds it until the reader taps something
 * else — which draws a persistent selected-looking state on a control that has no such state.
 * On the patch wall it is worse than cosmetic: the sport chips DO have a real current state
 * (`[aria-current="page"]`), and a stuck hover fakes exactly the distinction that row exists
 * to draw.
 *
 * IT WAS SITE-WIDE AND PRE-EXISTING — nine plated controls, three text links, and the wall's
 * chips and bibs — twelve hovered elements on the home page and six more on the wall, counted
 * against the built DOM — with no `(hover: hover)` query anywhere in
 * the repository. So the fix is site-wide too: a variant in `uno.config.ts` emits every
 * `hover:` utility inside the query, and the two hand-written rules carry it in their own
 * preludes.
 *
 * WHY THE GATE IS A UNIVERSAL WITH NO CARVE-OUTS. The two mode overrides on the wall
 * (`@media print`, `@media (forced-colors: active)`) could not misfire on a phone even
 * unguarded — one paints only on paper, the other only recolours an outline that the guard
 * already prevents. Both were still split and guarded, because "this particular hover rule is
 * inert" is an argument that has to be re-made by hand for every future exemption, and the
 * exemption list is where a gate like this rots. A universal is checkable; a universal with
 * two footnotes is a habit.
 *
 * WHAT THIS CANNOT SEE, stated so it is not trusted further than it goes: it reads the sheet,
 * not the screen. It cannot tell whether the guarded rule still paints for a reader who DOES
 * have a pointer — that is a browser measurement, and it is in the PR (mouse held over each
 * control, computed colour read in both device states, with the `(hover: hover)` value read
 * back per state so the emulation lever is proven to have applied).
 */
describe("a hover style needs a pointer to produce it", () => {
    // Matches `:hover` as a real state pseudo-class only. Inside an escaped UnoCSS token
    // (`.hover\:text-...`) the same characters are part of the class NAME — the sibling gate
    // above records the same trap, and getting it wrong here would fail the build on the very
    // utility this rule exists to guard.
    const HOVER = /(?<!\\):hover(?![\w-])/;

    /**
     * IS THIS AT-RULE CONTEXT A POSITIVE HOVER GATE? — and the reason this is a function
     * rather than one regex is that the regex it replaces certified the exact inverse of
     * the invariant.
     *
     * It was `GUARDED = /\(\s*hover\s*:\s*hover\s*\)/`, tested as a SUBSTRING against the
     * joined prelude. That asks whether the text `(hover: hover)` appears, not whether the
     * query is true only where a pointer exists — and three real preludes contain the text
     * while being false, or partly false, on a phone:
     *
     *   @media not (hover: hover)              true ONLY on touch. The defect, inverted.
     *   @media (hover: hover), (hover: none)   a query list is a DISJUNCTION, so it matches touch.
     *   @media (hover: hover) or (hover: none) same, in Media Queries 4 spelling.
     *
     * Built and measured: the first ships a hover style that fires only on a phone, with all
     * 290 tests green. Two review dimensions found this independently.
     *
     * It was also too NARROW in one direction, which is the red-on-correct-code half:
     * `@media (hover)` is the Media Queries 4 boolean form and means exactly `(hover: hover)`
     * (true when the value is not `none`), and it was rejected.
     *
     * THE SHAPE THAT IS ACTUALLY CORRECT, and each clause is here because dropping it breaks
     * a measured case:
     *
     *  - Test each enclosing at-rule SEPARATELY, not the joined string. The PR's own preset
     *    emits the guard as a PARENT at-rule, so an ordinary responsive utility like
     *    `md:hover:font-bold` lands inside TWO nested at-rules — `@media (hover:hover)` around
     *    `@media (min-width:48rem)`. Requiring every at-rule to gate hover reds that correct
     *    code; requiring SOME at-rule to gate it does not.
     *  - Within one prelude, every comma branch must gate hover, because a query list is a
     *    disjunction and one unguarded branch admits touch.
     *  - Reject any prelude carrying `not`. A negation is the cheapest way to invert a
     *    substring test, and nothing in this codebase needs a negated media query.
     *  - Accept `(hover)` and `(hover: hover)`; reject `(hover: none)` and `(any-hover: …)`.
     *    `any-hover` is true if ANY input can hover, which is not the same guarantee.
     */
    const gatesHover = (at: string): boolean => {
        if (!at) return false;
        // `at` is the enclosing preludes joined; split it back into individual at-rules.
        const preludes = at.split("@").map((p) => p.trim()).filter(Boolean);
        return preludes.some((prelude) => {
            if (/\bnot\b/i.test(prelude)) return false;
            if (/\bor\b/i.test(prelude)) return false;
            const branches = prelude.split(",").map((b) => b.trim()).filter(Boolean);
            return branches.length > 0
                && branches.every((b) => /\(\s*hover\s*(?::\s*hover\s*)?\)/.test(b));
        });
    };

    const hoverRules = (page: string) =>
        parseRules(pageCss(page)).filter((r) => r.selectors.some((s) => HOVER.test(s)));

    it("finds hover rules at all, so the assertion below is not vacuous", () => {
        // Counted across every page rather than per page. A per-page floor is a hand-counted
        // one, and it goes red on correct code the day a page legitimately has no hovered
        // element — the same shape as the `toBeGreaterThan(0)` floors this suite has been
        // bitten by before. What must never be zero is the whole site's supply of hover rules,
        // because that is the only thing that makes the guard below mean anything.
        const total = builtPages().reduce((n, page) => n + hoverRules(page).length, 0);
        expect(total, "no page ships a single :hover rule — every assertion below is vacuous").toBeGreaterThan(0);
    });

    it.each(builtPages())("ships no :hover rule outside a (hover: hover) query (%s)", (page) => {
        const unguarded = hoverRules(page)
            .filter((r) => !gatesHover(r.at))
            .map((r) => `${r.at ? `${r.at} ` : "(top level) "}{ ${r.selectors.join(", ")} }`);
        expect(
            [...new Set(unguarded)],
            "a touch browser applies :hover on tap and holds it until the reader taps elsewhere, so an "
            + "unguarded hover rule ships a state that reads as selected on whatever was last pressed. "
            + "Wrap the rule in @media (hover: hover). If this is a UnoCSS utility, there are two causes "
            + "and they need different fixes: a plain `hover:` token that is NOT guarded means the "
            + "hover-needs-a-pointer preset in uno.config.ts has stopped sitting ABOVE presetWind3 "
            + "(variants resolve in preset order, and below it that preset emits nothing at all); "
            + "whereas `group-hover:`, `peer-hover:` and any other token where `hover` is not the "
            + "LEADING variant bypass that preset by design — the preset matches a leading `hover:` "
            + "only, so those must be written as hand-guarded CSS instead. No token of the second kind "
            + "exists in this repository today, and this gate is what keeps it that way",
        ).toEqual([]);
    });
});

describe("the offset plate actually paints", () => {
    // One entry per plated SELECTOR, not per plated element. There is exactly one box on
    // the plate now — a card's one action — where there were two, and before that three
    // that disagreed about every metric. The portrait no longer casts a utility plate: its
    // offset is a scoped rule in IntroCard.astro, drawn from `var(--shadow)` directly, so the
    // utility that once carried it is gone and the one plated selector left is the control.
    const PLATED = [".control-cta"];

    /** The `--un-shadow` value the built sheet gives `selector`. */
    const plate = (css: string, selector: string) => {
        const at = css.indexOf(`${selector}{`);
        expect(at, `${selector} must ship a rule`).toBeGreaterThanOrEqual(0);
        const body = css.slice(at + selector.length + 1, css.indexOf("}", at));
        const shadow = body.match(/--un-shadow:\s*([^;]+)/)?.[1];
        expect(shadow, `${selector} must declare an offset plate`).toBeTruthy();
        return shadow!;
    };

    const sheet = () => pageCss();

    /**
     * Check the VALUE, not the shape. There are four ways to write this shortcut
     * so that nothing is painted, and each earlier draft of this test caught
     * only some of them:
     *
     *   2px 2px 0 var(--un-shadow-color)   geometry utility, no fallback — the
     *                                      ORIGINAL bug; unresolvable var makes
     *                                      the whole declaration invalid
     *   var(--shadow)                      colour utility, no geometry — also
     *                                      not a valid box-shadow
     *   2px 2px -1px var(…)                negative blur; invalid, drops to none
     *   0 0 0 var(…)                       valid CSS that paints entirely behind
     *                                      the border box, i.e. invisible
     *
     * The last two pass any regex that only asks "offsets, then a colour with a
     * fallback", which is what a review panel caught here. Parsing the numbers
     * is barely more code and is the difference between a gate and a comment.
     *
     * Zero offsets are only fatal together with zero spread — a spread-only
     * plate is legitimate — so the condition is x === 0 && y === 0 && spread === 0,
     * not "the offsets are non-zero".
     *
     * This stays a stylesheet parse rather than a browser assertion on purpose:
     * `pnpm test` is the deploy gate, and putting playwright and a chromium
     * download inside a zero-client-JS static site's production build is a worse
     * trade than coupling to presetWind3's emit format.
     */
    const LEN = String.raw`(-?[\d.]+)(?:px|r?em)?`;
    const COMPLETE_PLATE = new RegExp(
        `^${LEN}\\s+${LEN}(?:\\s+${LEN})?(?:\\s+${LEN})?\\s+var\\(--un-shadow-color,\\s*(.+)\\)$`,
    );

    /** Why this plate paints nothing, or "" if it does. */
    const dead = (shadow: string) => {
        const m = shadow.match(COMPLETE_PLATE);
        if (!m) return "that is not offsets plus a colour with a fallback, so it computes to box-shadow: none";
        const [x, y, blur, spread] = [m[1], m[2], m[3], m[4]].map((v) => (v === undefined ? 0 : Number(v)));
        if (blur < 0 || spread < 0) return "blur and spread may not be negative — the declaration is invalid and drops to none";
        if (x === 0 && y === 0 && spread === 0) return "a zero-offset, zero-spread plate hides entirely behind the border box";
        return "";
    };

    it("gives every plated rule a complete, resolvable, visible shadow value", () => {
        const css = sheet();
        for (const selector of PLATED) {
            const shadow = plate(css, selector);
            expect(dead(shadow), `${selector} ships "--un-shadow: ${shadow}" — ${dead(shadow)}`).toBe("");
        }
    });

    it("paints the plate from the theme token, so it re-tones with the theme", () => {
        const css = sheet();
        for (const selector of PLATED) {
            expect(plate(css, selector), `${selector} must cast the plate in --shadow, not a hard-coded colour`)
                .toContain("var(--shadow)");
        }
        for (const theme of ["light", "dark"]) {
            const block = css.match(new RegExp(`\\[data-theme=['"]?${theme}['"]?\\]\\{([^}]*)\\}`))?.[1];
            expect(block, `${theme} must define --shadow for the plate to resolve`).toMatch(/--shadow:\s*#[0-9a-fA-F]{3,6}/);
        }
    });
});

/**
 * The converse of the existing "no class without a rule" gate: no RULE without a
 * wearer. UnoCSS extracts from every word of a source file, including prose in
 * `.astro` frontmatter comments, so an ordinary English word that happens to be
 * a utility name ships a real CSS rule for a class no element has. It has cost
 * this repo twice: a dead `perspective` rule that survived a cleanup because it
 * was named in a comment, and — while writing the change this test ships with —
 * a `flex-grow` rule emitted by the word "grow" in a paragraph explaining why a
 * hover style was removed. Both were invisible to every other gate.
 *
 * Comparing against the class tokens actually worn in dist/index.html is the
 * only check that sees it, because the defect is a rule with no corresponding
 * markup rather than markup with no corresponding rule.
 */
describe("the stylesheet ships no rule nobody wears", () => {
    /**
     * A ratchet, not a clean sweep. The entries below predate this gate; each
     * comes from ordinary text UnoCSS happens to read as a class name. Deliberately
     * not counted in this sentence — the list shrinks whenever prose changes (`my`
     * came off it in this very change), and a number here would be stale the moment
     * it did:
     *
     *   transition    the word in .astro comments and markup
     *   ease          same, though this one is NOT a dead rule — it is a
     *                 redundant selector riding the live `.ease,.ease-in-out{…}`,
     *                 so it costs nothing but still has no wearer of its own
     *   inline        `is:inline` on the theme script, plus prose about it
     *   me            the `me.webp` import path and the "About me" heading
     *   my            template prose — "Follow my running on Strava", "My Running goal"
     *
     * Recorded rather than fixed: the fixes are unrelated to this change, and
     * blocklisting a real utility means a future author writing it as a class
     * silently gets nothing, which is how `static` already behaves here.
     *
     * KNOWN COST, stated so nobody is surprised by it: `pnpm test` is the deploy
     * gate, and UnoCSS reads English. Editing prose in an .astro file can
     * turn the deploy red — appending ", visible to all" to an sr-only string
     * emits `.visible`. That is a real trade, accepted because the gate has
     * already caught three dead rules this change would otherwise have shipped
     * (`grow`, `container`, and a reversed-row utility, all from comments written
     * while fixing the previous one). The failure names the token; the fix is a
     * one-word reword, or a `blocklist` entry in uno.config.ts when the word
     * cannot be avoided. Note the content modules' prose is NOT scanned, so Calvin's
     * own copy cannot trip this — only text inside .astro files.
     */
    // `my` is not on this list, and CASE is the whole of why. The extractor matches the
    // lowercase token, and every "My" the site says is capitalised — including the one in
    // template text in a retired goal card, which built a card title and still emits nothing
    // because of its capital. No lowercase "my" is left in any .astro file, so the rule
    // stops being emitted and the guard below demands the entry go. That also says what
    // would bring it back: one word lowercased mid-sentence, not a new component. `me`
    // survives it — "About me" is still a card title. Exactly the rot this pair of
    // assertions exists to prevent.
    //
    // `inline-block`, `transform` and `uppercase` came off with UnoCSS 66.14, which strips
    // `<style>` blocks before it extracts. Each had been a CSS declaration there and nothing
    // else, so a declaration no longer puts a word on this list; only text outside a
    // `<style>` block does. Two of the words left need their reason:
    //
    //   container     prose about flex containers and container queries
    //   outline       names the treatment Calvin chose for an un-earned bib and appears in
    //                 the reasoning for every part of it; rewording it would cut the code
    //                 loose from the decision it implements.
    //
    // Blocklisting these instead was rejected. `static` is blocklisted because nothing
    // would ever legitimately want it; `outline` is a utility a future author could
    // reasonably write, and a blocklist entry makes that silently do nothing. A known
    // orphan costs a few dead bytes and keeps the utility working.
    const KNOWN_ORPHANS = ["container", "inline", "me", "outline", "transition"];

    /**
     * SCOPED TO THE WHOLE BUILD, not to one page, and the widening is the correct
     * reading of the question rather than a way to keep a gate quiet.
     *
     * Astro emits one shared CSS chunk for every page here. So "this rule has no
     * wearer" is a fact about the OUTPUT: a class worn only on `/patches` is present
     * in the home page's stylesheet and absent from its markup, and an index-only
     * check calls it dead. It called four live classes dead on the first build of the
     * patch wall. See `builtPages()` for the distinction from `pageCss()`, which is
     * per-page on purpose and must stay that way.
     */
    /**
     * A SECOND, DIFFERENT KIND OF EXCUSE, kept apart from KNOWN_ORPHANS on purpose.
     *
     * These are STATE classes: an element wears one when the site is in a state it can
     * legitimately be out of. `bib--booked` and `bib-tag` mark a race that has not been
     * run yet, and on 7 December 2026 — the morning after the last race on the calendar
     * — nothing on the site is in that state, so both rules ship with no wearer and this
     * gate goes red on a correct page.
     *
     * That is not hypothetical and it is not merely a red test: a red suite blocks the
     * deploy, and the Strava bot pushes unattended, so it is a failed production deploy
     * triggered by a bot on a day nobody is watching. Found by simulating eight future
     * bot pushes rather than by reasoning about it.
     *
     * WHY NOT KNOWN_ORPHANS: that list means "a rule that should not exist and we have
     * not got round to removing", and its anti-rot test demands the rule still ship. A
     * state class is the opposite — the rule *must* exist, and its absence from the
     * markup is information about today rather than a defect. Collapsing the two would
     * make the ratchet mean two things.
     *
     * WHY NOT WEAKEN THE GATE: it exists to catch a rule emitted by an ordinary English
     * word, and it still does. What is excused here is narrow and named, and the class
     * is not left uncovered — `tests/training-page.test.ts` holds a race's box in
     * every state, so an actually-dead state class fails there, on a page and not on a
     * date.
     */
    /**
     * Rather than a hand-kept list. A list works, and I shipped one first — but it
     * defers the defect instead of closing it: the next component with a state class
     * reddens this gate on some future date, unattended, and the author discovers the
     * rule by reading a failed deploy. A review panel proposed this discriminator and
     * it is strictly better, so it replaced mine.
     *
     * Two conditions, and both are needed:
     *   - the selector is SCOPED (`[data-astro-cid-…]`), so it came from a component's
     *     own `<style>` block. UnoCSS output is never scoped, so the gate's real job —
     *     an ordinary English word in .astro text emitting a utility rule — is untouched.
     *   - the token appears as an authored quoted literal in some `.astro` file with its
     *     `<style>` block stripped, i.e. somebody deliberately wrote it into markup.
     *
     * A class that exists only inside a `<style>` block and is worn by nothing is still
     * caught, which is the case that matters: that is a typo or a leftover.
     */
    const authoredClasses = (): Set<string> => {
        const out = new Set<string>();
        const files = readdirSync("src", {recursive: true, encoding: "utf8"})
            .filter((f) => f.endsWith(".astro"));
        for (const f of files) {
            const src = read(`src/${f}`).replace(/<style[\s\S]*?<\/style>/g, "");
            for (const m of src.matchAll(/["'`]([^"'`\n]*)["'`]/g)) {
                for (const token of m[1].split(/\s+/)) if (/^[\w-]+$/.test(token)) out.add(token);
            }
        }
        return out;
    };

    it("emits a class rule only for classes some page actually uses", () => {
        const css = builtPages().map((p) => pageCss(p)).join("\n");
        const worn = new Set(builtPages().flatMap((p) => [...classTokens(p)]));
        const authored = authoredClasses();

        // Every selector the sheet defines, split on the commas that SEPARATE them,
        // with the leading class token extracted. Non-class selectors (`body`,
        // `:root[…]`, `main > *`, keyframe stops) are not this test's business.
        //
        // The split has to honour escapes: `grid-rows-[repeat(8,min-content)]` carries
        // a comma of its own, and splitting on it invented two orphan classes that no
        // rule defines and no element could ever wear. See splitSelectorList.
        const orphans = new Set<string>();
        for (const m of css.matchAll(/(^|[{}])([^{}@]+)\{/g)) {
            for (const selector of splitSelectorList(m[2])) {
                const cls = selector.trim().match(/^\.((?:\\.|[\w-])+)/)?.[1];
                if (!cls) continue;
                const token = cls.replace(/\\(.)/g, "$1");
                if (worn.has(token) || KNOWN_ORPHANS.includes(token)) continue;
                // A component's own state class, on a day nothing is in that state.
                if (selector.includes("[data-astro-cid-") && authored.has(token)) continue;
                orphans.add(token);
            }
        }
        expect(
            [...orphans].sort(),
            "these classes have a CSS rule but no element — almost always a utility name written as an ordinary English word in .astro text. Reword it, or add it to `blocklist` in uno.config.ts if the word cannot be avoided",
        ).toEqual([]);
    });

    it("still needs every entry on the known-orphan list, so the list cannot rot", () => {
        // Without this, a token fixed at source stays on the list forever and
        // quietly re-opens the hole it was excusing.
        const css = builtPages().map((p) => pageCss(p)).join("\n");
        for (const token of KNOWN_ORPHANS) {
            const selector = `.${token.replace(/[^\w-]/g, (c) => `\\${c}`)}`;
            expect(
                css.includes(`${selector}{`) || css.includes(`${selector},`),
                `${token} no longer ships a rule — remove it from KNOWN_ORPHANS`,
            ).toBe(true);
        }
    });
});

/**
 * These assertions only became possible once `output: "static"` replaced the
 * SSR adapter (plan 002). Before that, `pnpm build` emitted no `dist/index.html`
 * at all — the page lived inside a 2.4 MB serverless function.
 *
 * NOTE: `dist/index.html` starts with a hoisted <script> above <html>, which
 * makes linkedom treat that script as documentElement and leaves document.body
 * empty. Element queries work; whole-document textContent does not. Assert text
 * with plain string `toContain` and elements with `querySelector`.
 */
describe("dist/index.html is prerendered", () => {
    const doc = () => parseHTML(read("dist/index.html")).document;

    it("is emitted by the build", () => {
        expect(existsSync("dist/index.html")).toBe(true);
    });

    it("carries the configured title and description", () => {
        const html = read("dist/index.html");
        expect(html).toContain(`<title>${METADATA.title}</title>`);
        expect(html).toContain(METADATA.description);
    });

    /*
     * The assertion above compares the artifact to METADATA.title, which is a comparison of
     * the pipeline against itself: it holds whatever the title says. This one holds the
     * SHIPPED bytes against the two facts the title is derived from, which is the property
     * the deploy actually needs — the tab and the JSON-LD in this same file must answer
     * "what is his job" and "which Calvin" identically.
     *
     * It is deliberately duplicated from tests/rendered-html.test.ts rather than trusted
     * from there: that file renders in-process through the Container API and never opens
     * dist/. A reviewer proved the difference by rewriting this file's <title> by hand — the
     * render test stayed green on an artifact serving the pre-promotion title.
     */
    it("agrees with CAREER and the full name in the bytes that ship", () => {
        const title = parseHTML(read("dist/index.html")).document.querySelector("title")?.textContent;
        expect(title, "dist/index.html must carry a <title>").toBeTruthy();
        expect(title).toContain(CAREER[0].job_name);
        expect(title).toContain(METADATA.full_name);
    });

    it("self-canonicalises to the configured site URL, not a request URL", () => {
        const href = doc().querySelector('link[rel="canonical"]')?.getAttribute("href");
        expect(href).toBe(METADATA.site_url);
    });

    it("declares a default theme so no-JS visitors keep the designed colors", () => {
        // Every color token is defined under :root[data-theme=…]; without this
        // attribute a visitor whose JS never runs gets unstyled, transparent cards.
        expect(doc().querySelector("html")?.getAttribute("data-theme")).toBe("light");
    });

    /**
     * The toggle's pressed state is the one thing on this page that a script has to
     * keep true, and the server cannot do it: the pre-paint script in BasicLayout
     * runs before the button exists, so a visitor who prefers dark is served
     * `aria-pressed="false"` and the toggle's own deferred script is what corrects
     * it. Delete that line and the attribute becomes a lie for exactly the visitors
     * who did not accept the default — with the markup, the suite and the rendered
     * page all still looking right.
     *
     * Asserted against the shipped bundle rather than the source, because that is
     * where the line has to survive minification — and by EXECUTING it, not by
     * grepping it. An earlier version of this test only looked for the strings
     * `aria-pressed` and `dataset.theme` in the bundle, and a review panel defeated it
     * three ways with the suite green: deleting the once-on-load call, hard-coding
     * `"false"` while the click handler still read the theme, and replacing the whole
     * script with one that writes a constant. All three ship a bundle containing both
     * strings, and Chrome confirmed all three leave a dark-preferring visitor with
     * `pressed: false` under an active dark theme — the exact inversion the paragraph
     * above says this test protects against. No substring can express "reports the
     * theme it is actually in".
     *
     * Both visitor directions are asserted, because a dark visitor alone would be
     * satisfied by a script hard-coding `"true"` — the mirror of the bug being fixed.
     */
    it("ships a script that reports the toggle's state from the live theme", () => {
        const html = read("dist/index.html");
        const modules = [...html.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
        expect(modules.length, "the toggle's behaviour ships as an inline module script").toBeGreaterThan(0);
        const syncing = modules.filter((s) => s.includes("aria-pressed"));
        // Kept as the first assertion purely for its diagnosis: if nothing writes the
        // attribute at all, this says so plainly rather than failing an execution below.
        expect(
            syncing.length,
            "no shipped script writes aria-pressed — the state cannot follow the theme",
        ).toBeGreaterThan(0);

        /**
         * Runs the shipped module against a stub document standing in for one visitor,
         * and reports what the button ends up saying. `new Function` cannot evaluate a
         * bundle containing real `import`/`export` statements, so if Astro ever stops
         * inlining this script as bare statements the test fails loudly rather than
         * passing silently — which is the direction to fail in.
         */
        const visit = (theme: string) => {
            const {document: stub} = parseHTML(
                `<html data-theme="${theme}"><body>
                    <button id="theme-toggle" type="button" aria-pressed="false"></button>
                </body></html>`,
            );
            const store = new Map<string, string>();
            const storage = {
                getItem: (k: string) => store.get(k) ?? null,
                setItem: (k: string, v: string) => void store.set(k, v),
            };
            for (const src of syncing) new Function("document", "localStorage", src)(stub, storage);
            const button = stub.querySelector("#theme-toggle")!;
            const state = () => ({
                theme: stub.querySelector("html")?.getAttribute("data-theme"),
                pressed: button.getAttribute("aria-pressed"),
            });
            const before = state();
            button.dispatchEvent(new stub.defaultView!.Event("click"));
            return {before, after: state()};
        };

        const dark = visit("dark");
        expect(dark.before.pressed, "a dark visitor's toggle must report pressed before any click").toBe("true");
        expect(dark.after, "a click must move the theme and the reported state together").toEqual({theme: "light", pressed: "false"});

        const light = visit("light");
        expect(light.before.pressed, "a light visitor's toggle must report not-pressed").toBe("false");
        expect(light.after, "a click must move the theme and the reported state together").toEqual({theme: "dark", pressed: "true"});
    });

    it("emits the social-preview tags unfurls depend on", async () => {
        const meta = (sel: string) => doc().querySelector(sel)?.getAttribute("content");
        expect(meta('meta[property="og:title"]')).toBe(METADATA.title);
        expect(meta('meta[property="og:description"]')).toBe(METADATA.description);
        const image = meta('meta[property="og:image"]')!;
        const file = readFileSync(`dist${new URL(image).pathname}`);
        expect(file.equals(readFileSync("public/preview.jpg")), "the card must serve the signed picture").toBe(true);
        expect(image, "a new picture needs a new address, or apps go on showing the old one")
            .toContain(createHash("sha256").update(file).digest("hex").slice(0, 16));
        const {width, height} = await sharp(file).metadata();
        expect([meta('meta[property="og:image:width"]'), meta('meta[property="og:image:height"]')])
            .toEqual([String(width), String(height)]);
        expect(meta('meta[property="og:image:alt"]')).toBe(`${FULL_NAME}. ${WELCOME.description.join(" ")}`);
        expect(meta('meta[name="twitter:image:alt"]')).toBe(meta('meta[property="og:image:alt"]'));
        const person = JSON.parse(doc().querySelector('script[type="application/ld+json"]')!.textContent!);
        expect(person.image, "a person's image is the face, not the share card").not.toBe(image);
        expect(existsSync(`dist${new URL(person.image).pathname}`), person.image).toBe(true);
        expect(meta('meta[name="twitter:image"]')).toBe(meta('meta[property="og:image"]'));
        expect(meta('meta[name="twitter:card"]')).toBe("summary_large_image");
        // og:url NAMES THE PAGE, and must agree with the canonical. It was origin-only
        // from plan 002 — correct while the site had one page, and a defect once it had
        // four: the three /patches routes each advertised the home page to a social
        // card while their own rel=canonical said otherwise. Asserted against the
        // canonical rather than against a literal, so the two cannot drift apart again.
        //
        // THE 404 IS EXEMPT AND MUST CARRY NEITHER. `Astro.url.href` resolves to `…/404/`
        // there and the build emits `dist/404.html` — no `404/index.html` — so a canonical
        // would point at a URL that does not exist, and `og:url` is the same claim made to a
        // social card. Both are dropped by the layout's `noindex` prop, and both are asserted
        // ABSENT beside the sitemap gate rather than merely skipped here.
        for (const page of builtPages().filter((p) => p !== NOT_FOUND_PAGE)) {
            const doc = parseHTML(read(page)).document;
            const canonical = doc.querySelector('link[rel="canonical"]')?.getAttribute("href");
            const ogUrl = doc.querySelector('meta[property="og:url"]')?.getAttribute("content");
            expect(canonical, `${page} must self-canonicalise`).toBeTruthy();
            expect(ogUrl, `${page}: og:url ${ogUrl} disagrees with canonical ${canonical}`).toBe(canonical);
        }
    });

    it("serves the portrait as a build-emitted asset, not a runtime image CDN URL", () => {
        // The anchored `/_astro/` prefix IS the whole assertion, and it holds against every
        // host: an on-demand image service answers on a path of its own (`/.netlify/images`,
        // `/cdn-cgi/image`, `/_image`), so none of them can match it. A second line naming one
        // vendor's path used to sit here and could not fail without this one failing first.
        const src = doc().querySelector("main img")?.getAttribute("src") ?? "";
        expect(src, "the portrait is being fetched from an image service at request time rather "
            + "than emitted by the build, so it is neither hashed nor covered by dist/_headers").toMatch(/^\/_astro\//);
    });

    /**
     * The portrait is drawn at 7rem (5.5rem on a narrow phone) and served as WIDTH candidates
     * (`144w`, `216w`) with a `sizes` attribute, so a DPR-2 screen must find a candidate of
     * about twice the drawn size or it renders soft, which is what PageSpeed's "Serves images
     * with low resolution" audit flagged in production.
     *
     * This asserts pixels, not markup: each candidate's file must exist and be as wide as it
     * claims, and the widest must reach 1.9x the widest slot `sizes` names (216 over 7rem at a
     * 16px root is 1.93x; the slack is the owner's own pick of 216, design audit finding 9).
     * Astro silently DROPS a width that would upscale the 900 px master, so a raised width
     * disappears from the srcset with a green build; this test is the only thing that says so.
     */
    it("offers the portrait at 2x density for high-DPI screens", async () => {
        const img = doc().querySelector("main img");
        const candidates = [...(img?.getAttribute("srcset") ?? "").matchAll(/(\S+)\s+(\d+)w/g)]
            .map((m) => ({url: m[1], width: Number(m[2])}));
        expect(candidates.length, "the portrait must offer width candidates").toBeGreaterThanOrEqual(2);

        // The widest slot `sizes` names, in px at the default 16px root.
        const slots = (img?.getAttribute("sizes") ?? "").split(",")
            .map((part) => part.trim().match(/([\d.]+)rem$/)?.[1])
            .filter((v): v is string => v !== undefined).map((v) => Number(v) * 16);
        expect(slots.length, "the portrait must say how wide it is drawn in `sizes`").toBeGreaterThan(0);

        for (const {url, width} of candidates) {
            expect(existsSync(`dist${url}`), `dist${url} must be emitted`).toBe(true);
            const {width: emitted} = await sharp(`dist${url}`).metadata();
            expect(emitted, `the ${width}w candidate must be ${width} px wide`).toBe(width);
        }
        const widest = Math.max(...candidates.map((c) => c.width));
        expect(widest, "the widest candidate must carry about twice the drawn pixels")
            .toBeGreaterThanOrEqual(Math.max(...slots) * 1.9);
    });
});

describe("no on-demand rendering output", () => {
    /*
     * ONE PROPERTY, EVERY SHAPE IT COULD TAKE. `output: "static"` with no adapter is the
     * decision (plan 002); an adapter is how it gets undone, and each one writes somewhere
     * different, so a guard naming a single path only holds against the adapter it was
     * written for. `tests/setup/build.ts` clears `.netlify/` before the build, which is what
     * makes the first two lines a question about THIS build rather than about whatever is
     * left on the machine from the SSR era.
     *
     * The Netlify paths are kept although that host is gone: they cost two lines, they are
     * the only thing that would notice `@astrojs/netlify` coming back, and the failure they
     * describe — the page shipping inside a serverless function instead of as HTML — is the
     * one this repo spent a plan removing. `dist/_worker.js` is the same question asked of
     * the host that ships the site today.
     */
    it("emits no server runtime for any host", () => {
        expect(existsSync(".netlify/v1/functions"), "the SSR adapter is gone; no function may be emitted").toBe(false);
        expect(existsSync(".netlify/v1/edge-functions")).toBe(false);
        expect(existsSync("dist/_worker.js"), "a Cloudflare adapter would put the whole site in here").toBe(false);
        expect(existsSync("dist/server")).toBe(false);
    });
});

/**
 * THE ARTIFACT IS THE ONLY PLACE THE BUILD'S MODE CAN BE ASKED ABOUT HONESTLY.
 *
 * `pnpm test` builds the site through `tests/setup/build.ts`, CI runs no other build, and
 * both deploy jobs publish that exact directory without rebuilding — so whatever mode this
 * `dist/` was drawn in is the mode visitors get. It was drawn in development mode for as long
 * as nothing asked: vitest mirrors its own `import.meta.env` into the environment, the spawned
 * build inherited it, and the live home page served an attribute astro puts on an image only
 * under a development build. No assertion read it, so the defect arrived silently and a revert
 * would too.
 *
 * IT ASKS THE ARTIFACT AND NOT THE SPAWN, which is why it lives here rather than beside the
 * code it protects. A gate on `tests/setup/build.ts` would hold one build invocation, and a
 * second one added to CI tomorrow could ship in whatever mode it liked with this suite green.
 * What the deploy needs is a property of the bytes.
 *
 * ONE MARKER, BECAUSE ONE IS WHAT THIS SITE EMITS. Measured whole-tree with `diff -rq` between
 * a build in each mode: the trees differ in `dist/index.html` alone, by this 28-byte attribute.
 * Naming markers a static build cannot produce — a dev-server client script, a dev toolbar —
 * would read as thorough and be unexercised. The class is larger than the marker and latent:
 * astro carries development branches in client modules this site does not load yet, so the day
 * anything here adds a router or prefetch the marker stops being the whole of it.
 *
 * THE FLOOR IS THE STIMULUS RATHER THAN A BYTE COUNT. "This page does not contain that string"
 * is true of a page containing nothing, and true of a page with no processed image on it — so
 * the same assertion holds that the home page still ships the element the marker would ride on.
 * An absence is evidence only where the thing could have been present.
 */
describe("the artifact that ships was drawn in production mode", () => {
    it("carries no development-only marker on any page, and still ships what would carry one", () => {
        const pages = builtPages();
        expect(pages.length, "no page was walked, so this gate would be vacuous").toBeGreaterThan(0);

        for (const page of pages) {
            expect(read(page), `${page} carries \`data-image-component\`, which astro puts on an image `
                + `only under a development build — so the build that produced this dist/ ran in `
                + `development mode, and CI publishes this directory without rebuilding it. Look at the `
                + `environment tests/setup/build.ts hands the spawn: vitest mirrors DEV into the `
                + `environment and astro reads the environment as import.meta.env, so NODE_ENV alone `
                + `does not decide this.`).not.toContain("data-image-component");
        }

        const decorated = read("dist/index.html").match(/<img[^>]*srcset="[^"]*\/_astro\/[^"]*"[^>]*>/g) ?? [];
        expect(decorated.length, "the home page ships no astro-processed image, so the absence asserted "
            + "above is not evidence of anything — the marker rides on exactly that element. If the "
            + "portrait moved or stopped being processed, this gate needs a new stimulus rather than "
            + "deleting.").toBeGreaterThan(0);
    });
});

describe("source hygiene", () => {
    /**
     * These class names look like utilities but generate no CSS rule at all —
     * each was verified against the built stylesheet. They are typos, not
     * shortcuts: `text-sm-1` should be `text-sm`. UnoCSS fails silently on them,
     * so this is the only gate that can catch a reintroduction.
     */
    const DEAD_CLASSES = ["text-sm-1", "custom-btn", "transform-y-["];

    it("references no utility class that generates no CSS", () => {
        const files = readdirSync("src", {recursive: true, encoding: "utf8"})
            .filter((f) => /\.(astro|ts|css)$/.test(f))
            .map((f) => `src/${f}`);
        expect(files.length, "src/ must contain source files").toBeGreaterThan(0);
        for (const file of files) {
            const source = read(file);
            for (const dead of DEAD_CLASSES) {
                expect(source, `${file} references the dead class "${dead}"`).not.toContain(dead);
            }
        }
    });

    /**
     * A CONTROL WHOSE ONLY VISIBLE NAME IS A GLYPH MUST STILL HAVE ONE IN FORCED COLOURS.
     *
     * presetIcons paints an icon as a MASK over `background-color`, and a forced-colours mode
     * overrides `background-color` — so the glyph goes to the ground colour and the control
     * becomes an empty box of exactly the icon's size. Where the glyph IS the on-screen name,
     * that erases the control: the reader cannot tell what it does, or that it is a control.
     *
     * DERIVED FROM THE BUILT MARKUP, NOT FROM A LIST, and that is the whole point of writing
     * it this way. A hand-fixed sweep repainted seven such controls and missed an eighth — the
     * Now card's explainer link — because it wore no shared class and so appeared in nobody's
     * grep. A list would have to be remembered; this is a question asked of every page.
     *
     * THE DISCRIMINATOR IS "IS THE GLYPH THE NAME", not "does the control hold a glyph", and
     * the difference is what keeps this gate honest. A bib holds a sport mark and reads
     * "Ride 158.10 km …" beside it; a text link holds an arrow and reads "My events", and
     * `.text-link` also carries an underline that forced colours preserves. Those lose
     * decoration. An icon-only control loses its name. Requiring cover for every glyph would
     * redden this build on correct code — measured: 13 such controls on `/patches` alone,
     * every one of them labelled.
     *
     * `sr-only` TEXT IS NOT VISIBLE TEXT, so it is subtracted before asking. Counting it would
     * make every icon-only control here look labelled and the gate would assert nothing at all.
     */
    it("keeps a name on every icon-only control when colours are forced", () => {
        // Every selector inside any @media block that mentions forced-colors, from this page's
        // inline component styles AND the shared chunks it loads. Component CSS on this site is
        // largely INLINE, so reading only dist/_astro/*.css finds a fraction of the rules.
        const forcedSelectors = (css: string): string[] => {
            const out: string[] = [];
            const at = /@media[^{]*forced-colors[^{]*\{/g;
            // The match itself is not wanted, only where it ENDS — `at.lastIndex` is the first
            // byte inside the block, and the brace walk below finds the matching close.
            while (at.exec(css) !== null) {
                let i = at.lastIndex, depth = 1;
                while (i < css.length && depth > 0) {
                    if (css[i] === "{") depth++;
                    else if (css[i] === "}") depth--;
                    i++;
                }
                for (const rule of css.slice(at.lastIndex, i - 1).matchAll(/([^{}]+)\{[^{}]*\}/g)) {
                    out.push(...rule[1].split(",").map((s) => s.trim()).filter(Boolean));
                }
            }
            return out;
        };
        const shared = cssChunks().map((c) => c.css).join("\n");

        let iconOnly = 0;
        for (const page of builtPages()) {
            const html = read(page);
            const {document} = parseHTML(html);
            const inline = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((s) => s[1]).join("\n");
            const selectors = forcedSelectors(`${inline}\n${shared}`);
            for (const glyph of [...document.querySelectorAll('[aria-hidden="true"]')]) {
                if (![...glyph.classList].some((c) => c.startsWith("i-"))) continue;
                const control = glyph.closest("a,button");
                if (!control) continue;
                const spoken = [...control.querySelectorAll(".sr-only")].map((n) => n.textContent ?? "").join("");
                const seen = (control.textContent ?? "").replace(spoken, "").replace(/\s+/g, " ").trim();
                if (seen !== "") continue;   // it has words; the glyph is decoration
                iconOnly++;
                const covered = selectors.some((s) => {
                    try { return glyph.matches(s); } catch { return false; }
                });
                expect(covered,
                    `${page}: <${control.tagName.toLowerCase()} class="${control.getAttribute("class")}"> has no `
                    + `visible name but its glyph, and no @media (forced-colors: active) rule repaints that glyph. `
                    + `A forced-colours reader gets an empty box where the control is.`).toBe(true);
            }
        }
        // CALIBRATION. Every assertion above is inside two `continue`s; if the shape of the
        // markup moved, this test would pass by never asking anything.
        expect(iconOnly, "no icon-only control was found on any page, so this gate is vacuous")
            .toBeGreaterThan(0);
    });

    /**
     * WHICH SYSTEM COLOUR EACH MARK IS ACTUALLY REPAINTED, and that it is repainted at all.
     *
     * The gate above asks whether SOME forced-colours rule REACHES an icon-only control's
     * glyph. It collects selectors and discards the declaration bodies, so `background-color:
     * Canvas` — the ground colour, an invisible mark — satisfies it exactly as well as
     * `CanvasText` does. Measured on this tree: changing the shared base rule to `Canvas`
     * paints 32 marks the ground colour and the whole suite stays green.
     *
     * SO THIS ONE READS BOTH HALVES OF THE REPAIR, because it takes both to draw a mark.
     * `forced-color-adjust: none` is what lets author colour through at all — without it the
     * mode discards the author's `background-color` and a presetIcons mask has nothing left to
     * paint — and the system colour is what the mark is then given. Moving the opt-out out of
     * the base rule into the `a` and `button` arms erases all 32 bare marks, and was green too.
     *
     * THE COLOUR IS DECIDED BY WHAT CONTAINS THE MARK. That is the rule BasicLayout.astro's own
     * comment states: the mode reserves a different colour for each kind of thing and a glyph
     * must agree with the words beside it. An anchor's text is forced to LinkText whatever the
     * author says, so a mark inside one must be LinkText; ButtonText inside a button;
     * CanvasText bare.
     *
     * ASKED OF EVERY MARK, not of icon-only controls, and the widening is most of the value:
     * a bare mark is in no control at all, so the marks the base rule exists for are ones the
     * gate above can never reach — and they are not the only thing it skips, since a mark beside
     * words is decoration to it and not to this.
     *
     * READ THROUGH `pageCss(page)`, WHICH IS LOAD-BEARING RATHER THAN STYLISTIC. This gate's
     * whole rule is last-declaration-wins, and that helper returns links and inline blocks
     * interleaved in DOCUMENT order. The built page links the shared sheet BEFORE its own
     * inline `<style>`, so a hand-rolled `inline + shared` join is the INVERSE of the cascade
     * and resolves the wrong declaration — measured, it reports 0 mismatches against a defect
     * document order catches. `lastDecl` rather than `decl` is the same hazard one level down:
     * the minifier merges same-selector rules into one body and `decl` returns the FIRST
     * occurrence, so it reads a superseded value.
     *
     * A MARK NO RULE REACHES FAILS HERE rather than being skipped, and that is deliberate. Every
     * mutation anyone would write against this test changes a VALUE, so none of them can detect
     * a skip branch; a `continue` for the unreached case would leave this gate strictly weaker
     * than the reach-only one beside it, silently. Deleting the shared `@media` block leaves all
     * 78 marks unreached and fails this test — on the first of them, since vitest aborts a test
     * at its first failed expectation rather than reporting all 78.
     *
     * The system-colour keywords are compared LOWER-CASED because the minifier lower-cases them.
     * The source says `CanvasText`; the shipped sheet says `canvastext`. A case-sensitive
     * comparison here goes red on correct CSS, which is how the chevron assertion in
     * rendered-html.test.ts once failed.
     */
    it("paints every mark the system colour its container reserves", () => {
        /*
         * A pseudo-ELEMENT names something that is not an element in the tree, and linkedom
         * THROWS on one rather than answering false. This is a real selector on a real page
         * rather than a hypothetical: index.html ships
         * `.intro-type:after{background-color:canvas}` inside the forced-colours block, and
         * attributing that `canvas` to a glyph would be a mark reported as invisible on a
         * correct build.
         */
        const namesPseudoElement = (s: string) =>
            /::/.test(s) || /:(?:before|after|first-line|first-letter)\b/i.test(s);

        /*
         * Whichever of the two paint properties the body declares LAST. `background` is a
         * shorthand that resets `background-color`, so which of them the reader gets is a
         * question about position in the body, not about precedence between the names.
         */
        const paintOf = (body: string): string | undefined => {
            const longhand = lastDecl(body, "background-color");
            const shorthand = lastDecl(body, "background");
            if (longhand === undefined || shorthand === undefined) return longhand ?? shorthand;
            return body.lastIndexOf("background-color") > body.lastIndexOf("background:") ? longhand : shorthand;
        };

        let examined = 0;
        for (const page of builtPages()) {
            const forced = parseRules(pageCss(page)).filter((r) => (r.at ?? "").includes("forced-colors"));
            const {document} = parseHTML(read(page));
            for (const glyph of [...document.querySelectorAll('[aria-hidden="true"]')]) {
                if (![...glyph.classList].some((c) => c.startsWith("i-"))) continue;   // not an icon mask
                examined++;

                /*
                 * LAST MATCHING RULE WINS, WHICH IS SOURCE ORDER AND NOT THE WHOLE CASCADE. It is
                 * the right answer here because the three shared arms are authored in ascending
                 * specificity — bare, then `a`, then `button` — so order and specificity agree.
                 * Deliberately not a specificity scorer: one was measured against this tree and
                 * reddened 46 correct rules. What it cannot see is a MORE specific rule placed
                 * EARLIER, or an `!important`; if either ever appears in a forced-colours block,
                 * this resolution is what has to change.
                 */
                let paint: string | undefined, adjust: string | undefined;
                for (const rule of forced) {
                    const reaches = rule.selectors.some((s) => {
                        if (namesPseudoElement(s)) return false;
                        /*
                         * A state pseudo-class linkedom does not know — `:focus-visible` is on
                         * this build — throws as well. "Does not reach this mark AT REST" is the
                         * right answer for one, and this catch cannot hide a rule that mattered:
                         * a mark left unreached by everything fails the assertions below.
                         */
                        try { return glyph.matches(s); } catch { return false; }
                    });
                    if (!reaches) continue;
                    paint = paintOf(rule.body) ?? paint;
                    adjust = lastDecl(rule.body, "forced-color-adjust") ?? adjust;
                }

                const container = glyph.closest("a,button");
                const kind = container ? container.tagName.toLowerCase() : "bare";
                const expected = kind === "a" ? "linktext" : kind === "button" ? "buttontext" : "canvastext";
                const where = `${page}: <span class="${glyph.getAttribute("class")}"> `
                    + (container ? `inside a <${kind}>` : "with no anchor or button ancestor");

                expect(paint?.toLowerCase() ?? "(unreached)",
                    `${where} must be repainted ${expected} when colours are forced. The mode overrides `
                    + `background-color and this mark IS a background-color, so the colour it is given is the `
                    + `only thing that keeps it on screen — and it must be the one the mode reserves for `
                    + `that container, or the glyph disagrees with the words beside it. Expected `
                    + `${expected}, found ${paint ?? "no background-color from any forced-colors rule"}.`)
                    .toBe(expected);

                expect(adjust?.toLowerCase() ?? "(unreached)",
                    `${where} must carry forced-color-adjust: none. Without the opt-out the mode discards the `
                    + `author's background-color outright and the mark is erased whatever colour it names. `
                    + `Found ${adjust ?? "no forced-color-adjust from any forced-colors rule"}.`)
                    .toBe("none");
            }
        }
        // CALIBRATION. The assertions sit behind a `continue`, so without this the gate could
        // pass by asking nothing at all. Deliberately ONE total rather than a floor per arm: a
        // per-arm floor counts the current tree, and the theme toggle becoming an anchor would
        // take the button arm to zero on entirely correct code.
        expect(examined, "no icon mask was found on any built page, so this gate is vacuous")
            .toBeGreaterThan(0);
    });

    /**
     * A `grid-template-areas` WHOSE ROWS DISAGREE ON COLUMN COUNT IS THROWN AWAY WHOLE.
     *
     * The rows of that property form a rectangle; a row with a different number of tokens
     * makes the declaration invalid, and an invalid declaration is DROPPED — not clamped, not
     * partially applied. The element then falls back to whatever earlier rule set the property,
     * so the page still renders, still looks broadly right, and every named area the rule was
     * introducing silently does not exist.
     *
     * THIS SHIPPED. A spacer row was written `"."` among two-column rows, meaning to leave one
     * flexible gap above the stub. It invalidated the bib templates that carried it, so the
     * affected bibs computed the BASE five-row template with no stub area at all and the stub
     * auto-placed into implicit tracks. Measured before the fix: `grid-template-areas` computed as
     * the base template with the two new rows absent
     * — and the wall pages carried 125-446px of height nobody asked for. Nothing was red. The
     * correct spelling is one token PER COLUMN: `". ."`.
     *
     * ASKED OF THE EMITTED CSS, not of the `.astro` source, because the source is not what the
     * browser parses and this is a parsing failure.
     */
    it("gives every grid-template-areas rows of equal width, or the browser drops it whole", () => {
        const sheets = [
            ...cssChunks().map((c) => ({where: c.file, css: c.css})),
            ...builtPages().map((p) => ({
                where: p,
                css: [...read(p).matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((s) => s[1]).join("\n"),
            })),
        ];
        let checked = 0;
        for (const {where, css} of sheets) {
            for (const decl of css.matchAll(/grid-template-areas\s*:\s*([^;}]+)/g)) {
                const rows = [...decl[1].matchAll(/"([^"]*)"/g)].map((r) => r[1].trim());
                if (rows.length === 0) continue;   // `none`, or a var() this cannot read
                checked++;
                const widths = rows.map((r) => r.split(/\s+/).filter(Boolean).length);
                expect(new Set(widths).size,
                    `${where}: grid-template-areas rows are ${widths.join("/")} tokens wide. They must all `
                    + `match or the whole declaration is invalid and silently dropped — a "." spacer in a `
                    + `two-column template has to be written ". ." — rows were: ${rows.map((r) => `"${r}"`).join(" ")}`)
                    .toBe(1);
            }
        }
        expect(checked, "no grid-template-areas was found in any emitted sheet, so this gate is vacuous")
            .toBeGreaterThan(0);
    });

    it("gives every class token on every page a rule in the stylesheet it loads", () => {
        // UnoCSS fails silently on unknown utilities and Astro drops nothing:
        // a dead class ships as markup bytes with no effect. After plan 012
        // every remaining token is load-bearing; this keeps it that way.
        // The stylesheet escapes special chars in selectors (`.md\:pr-8`), so
        // unescape before comparing.
        //
        // PER-PAGE, unlike the orphan gate above, and the asymmetry is the point. The
        // question here is "does this page's own cascade define what its own markup
        // wears", which a union of every sheet would answer wrong: a rule another
        // page loaded would excuse a class this one cannot resolve. It is also the
        // only gate that would catch a presetIcons class the safelist never saw —
        // an icon with no rule is a mask box at zero size, invisible and green.
        let checked = 0;
        for (const page of builtPages()) {
            const css = pageCss(page);
            const cssClasses = new Set(
                [...css.matchAll(/\.((?:[\w-]|\\.)+)/g)].map((m) => m[1].replace(/\\(.)/g, "$1")),
            );
            const tokens = classTokens(page);
            // Non-vacuity without a hand-counted number: a page that wears any class at
            // all is enough for the loop below to mean something, and a legitimate new
            // page smaller than today's smallest must not fail a gate about rules.
            expect(tokens.size, `${page} ships no class tokens at all`).toBeGreaterThan(0);
            for (const token of tokens) {
                expect(cssClasses.has(token), `${page}: class "${token}" has no rule in the stylesheet it loads`).toBe(true);
            }
            checked += tokens.size;
        }
        expect(checked, "the home page alone ships more tokens than this — the walk is not reaching every page").toBeGreaterThan(50);
    });
});

/**
 * A TAP HAS TO SHOW SOMETHING, AND IT HAS TO KEEP SHOWING IT UNTIL THE PAGE GOES.
 *
 * Two defects behind one report ("no feedback after I tap", from a phone, with a visitor
 * tapping the goal card's way out several times):
 *
 *   1. `text-link` drew NOTHING on press. Measured on the shipped build, full-viewport pixel
 *      diff between idle and pressed, each row carrying a positive control (an injected garish
 *      `:active`) and a negative one (two captures, no press) so a zero could be told apart
 *      from a broken probe: control-cta 15,243px changed, control 3,336/3,773, bib 8,794,
 *      text-link 0 — on both its wearers. It carried only `hover:`, which PR #95 correctly put
 *      behind a pointer, so on a phone it had nothing at all.
 *   2. Every press ends at touchend, and the reader then waits — 376ms to first paint on a
 *      phone at Slow-4G with a warm cache, unbounded on a worse connection — with nothing on
 *      screen saying the tap landed.
 *
 * These gates hold both halves. They are written against the gate's own PREDICATE as well as
 * what it guards, which is the lesson PR #95 paid for: three gates there passed 290 green
 * tests while accepting the exact defect they existed for.
 */
describe("a press is acknowledged, and the acknowledgement outlives the finger", () => {
    // `:active` as a real state pseudo-class. NOT a substring test: `@media (forced-colors:
    // active)` contains the text and is a mode, not a press, and an escaped UnoCSS token
    // (`.active\:shadow-none`) contains it as part of a class NAME. The sibling hover gate
    // records the same trap for the same reason.
    const ACTIVE = /(?<!\\):active(?![\w-])/;
    const HELD = /\[data-leaving\]/;

    /**
     * WHICH ELEMENTS THE HELD PRESS IS *FOR*, derived from the script's own refusals rather
     * than listed. A list would have to name the bib, and the bib's exclusion is not a fact
     * about bibs — it is a fact about `target="_blank"`, which is Patch.astro's to change.
     * Stating it as a universal over `:active` instead fails the deploy on today's correct
     * code: `.bib-stub-link:active` is a press this change deliberately never twins, because a
     * new tab means this page does not go anywhere. (It said `.bib--linked` while the whole
     * bib was the anchor; the class moved and the reason did not.)
     */
    const scriptWouldHold = (a: Element): boolean => {
        const target = a.getAttribute("target");
        if (target && target !== "_self") return false;
        if (a.hasAttribute("download")) return false;
        const href = a.getAttribute("href") ?? "";
        if (href.startsWith("#")) return false;
        return href.length > 0;
    };

    // A rule's declarations as a comparable set. Rule bodies are compared, never their
    // positions: the chips' twin deliberately sits ABOVE `[aria-current="page"]` where its
    // `:active` sibling sits below, so a gate keyed on adjacency would forbid the fix.
    const declSet = (body: string): string =>
        body.split(";").map((d) => d.trim()).filter(Boolean).sort().join(";");

    // The elements a selector reaches, ignoring the state that gates it.
    const reach = (sel: string): string => structuralSelector(sel).replace(HELD, "").trim();

    /*
     * WHAT THE INVARIANT ACTUALLY IS: a press that repaints must still repaint while held.
     * NOT "the two carry identical declarations" — that was the first wording and it forbids a
     * divergence the site deliberately needs. The current sport chip presses to a readable label
     * on its inverted fill and holds to the accent border alone, because holding the label
     * change would sit at 1.37:1 for the whole navigation. Identical-declarations reds on that,
     * i.e. it forbids the accessibility fix it was meant to permit.
     *
     * The overlap requirement is what stops the weaker form being trivially satisfiable: a twin
     * has to touch at least one property the press touches, so it cannot "repaint" with something
     * unrelated and call the obligation discharged.
     */
    //
    // `transition` IS EXCLUDED, and a mutation is why. Every press here also declares
    // `transition: none` (the snap gate above requires it), so counting it made the overlap
    // satisfiable by a twin that repaints NOTHING: replacing the chips' held declarations with
    // `letter-spacing` still shared `transition` and the gate went green. A transition is not
    // ink — it says how a change is timed, not that there is one.
    const PAINTS_NOTHING = new Set(["transition", "transition-property", "transition-duration",
                                    "transition-timing-function", "transition-delay", "will-change"]);
    const props = (bodies: string[]) => new Set(
        bodies.flatMap((b) => b.split(";")).map((d) => d.split(":")[0].trim())
            .filter((p) => p && !PAINTS_NOTHING.has(p)),
    );

    it.each(builtPages())("gives every held-eligible link's press a twin that outlives it (%s)", (page) => {
        const doc = parseHTML(read(page)).document;
        const rules = parseRules(pageCss(page));
        const matching = (el: Element, state: RegExp) => rules
            .filter((r) => r.selectors.some((sel) => state.test(sel) && el.matches(reach(sel))))
            .map((r) => declSet(r.body));

        let checked = 0;
        for (const a of [...doc.querySelectorAll("a")]) {
            if (!scriptWouldHold(a)) continue;
            const press = matching(a, ACTIVE);
            if (!press.length) continue;
            checked++;
            const held = matching(a, HELD);
            const where = `${page}: <a href="${a.getAttribute("href")}">`;
            expect(
                held.length,
                `${where} repaints on :active but has no [data-leaving] twin, so its press vanishes `
                + "the instant the finger lifts and the reader waits with nothing. Add the twin in the "
                + "same shortcut (uno.config.ts) or beside the rule that draws the press.",
            ).toBeGreaterThan(0);
            const shared = [...props(held)].filter((p) => props(press).has(p));
            expect(
                shared.length,
                `${where} has a [data-leaving] rule, but it touches none of the properties the press `
                + `touches (held: ${[...props(held)].join(",")}; press: ${[...props(press)].join(",")}), `
                + "so the held state is not the press outliving the finger — it is something else.",
            ).toBeGreaterThan(0);
        }
        expect(checked, `${page}: no link both draws a press and is held — this assertion is vacuous`).toBeGreaterThan(0);
    });

    it("draws the press on a run of words, not merely a rule that exists", () => {
        // AN EXISTENCE CHECK IS SATISFIED BY THE DEFECT. `.text-link:active {}` ships a rule
        // and paints nothing, which is precisely the state this idiom was measured in at 0
        // changed pixels. So the declaration is what is asserted.
        const rules = parseRules(pageCss()).filter(
            (r) => r.selectors.some((sel) => /\.text-link\b/.test(sel) && ACTIVE.test(sel)),
        );
        expect(rules.length, "`text-link` ships no :active rule — on a phone it acknowledges a tap with nothing").toBeGreaterThan(0);
        expect(
            rules.some((r) => (decl(r.body, "color") ?? "").includes("--accent")),
            "`text-link`'s :active paints no accent ink; the rule exists but the press is invisible",
        ).toBe(true);
    });

    it("snaps the press ink instead of ramping it over the colour transition", () => {
        /*
         * THE ONE CHANNEL THAT NEEDED THIS. Both shortcuts carry `transition-colors
         * duration-300`, and `color` really is in the emitted property list — so on
         * `cubic-bezier(.4,0,.2,1)` a reader gets 8.5% of the accent at a 50ms tap and 36.7%
         * at 90ms. Every press that already worked comes from `transform`, `box-shadow` or
         * `outline`, none of which is in any transition list, which is why they were
         * instantaneous and this one would not have been.
         *
         * A PIXEL PROBE CANNOT SEE THIS, which is why it is asserted statically: the diff
         * thresholds far below 8.5% of the delta, so a ramped press and a snapped one both
         * come back as "something changed".
         */
        for (const page of builtPages()) {
            for (const r of parseRules(pageCss(page))) {
                const gated = r.selectors.some((sel) => ACTIVE.test(sel) || HELD.test(sel));
                if (!gated || decl(r.body, "color") === undefined) continue;
                const transition = decl(r.body, "transition") ?? decl(r.body, "transition-property");
                expect(
                    transition,
                    `${page}: ${r.selectors.join(",")} paints press ink but does not cancel the inherited `
                    + "300ms colour transition, so the press fades in over three times the length of a tap. "
                    + "Pair `active:transition-none` and `data-[leaving]:transition-none` with the ink.",
                ).toBe("none");
            }
        }
    });

    it.each(builtPages())("only clears the held press on a RESTORE, not on every load (%s)", (page) => {
        /*
         * THE ONE ASSERTION IN THIS FILE THAT READS SCRIPT RATHER THAN CSS, and it is here
         * because the defect it names actually shipped and no gate saw it.
         *
         * `pageshow` fires on EVERY presentation of a document, including the ordinary first
         * load, immediately after `load` — measured at 44ms warm and 468ms on Slow-4G against
         * the built site. Registered unguarded it deleted the hold of any tap that landed
         * before `load`, and cleared the 8s fallback with it, so the feature was off for
         * precisely the reader it exists for: the one whose page is still loading when they
         * tap. A device check does not catch it, because a human taps a page that has settled.
         *
         * A text assertion is a blunt instrument and is the right one here: there is no browser
         * in this suite, the handler is four tokens long, and the failure it guards is a
         * silently-absent conditional rather than anything a DOM could show.
         */
        // Comments are NOT stripped from an `is:inline` script, and the handler carries a long
        // one — a fixed-width window after the event name matched nothing on any page and broke
        // the baseline. Strip comments first, then the statement is four tokens.
        const script = read(page)
            .replace(/\/\*[\s\S]*?\*\//g, "")
            .replace(/^\s*\/\/.*$/gm, "");
        const handler = script.match(/addEventListener\(\s*["']pageshow["'][\s\S]*?\}\s*\)\s*;/);
        expect(handler, `${page} registers no pageshow handler — the held press now survives a `
            + "bfcache restore, so a reader who goes back finds a control still drawn pressed").not.toBeNull();
        expect(
            /\bpersisted\b/.test(handler![0]),
            `${page} clears the held press on EVERY pageshow, not only a bfcache restore. `
            + "pageshow fires on the ordinary first load too, so this deletes the hold of any tap "
            + "that lands before `load` — the slow-connection reader the whole mechanism is for. "
            + "Guard it with `if (event.persisted)`.",
        ).toBe(true);
    });

    it("keeps the platform's own tap flash, and keeps it last", () => {
        /*
         * The preflight sets `-webkit-tap-highlight-color: transparent` on `html, :host`, and
         * both it and the override are one element selector — equal specificity, so ORDER is
         * the entire mechanism. Asserting only that the declaration ships would pass on a
         * build where the preflight still wins, which is the build this fixes.
         */
        const css = pageCss();
        const rules = parseRules(css).filter((r) => decl(r.body, "-webkit-tap-highlight-color") !== undefined);
        expect(rules.length, "nothing sets -webkit-tap-highlight-color — the preflight's `transparent` is unopposed").toBeGreaterThan(1);
        const winner = (decl(rules[rules.length - 1].body, "-webkit-tap-highlight-color") ?? "").trim();
        // The WHOLE value, not a substring of it — `color-mix(in srgb, var(--accent) 18%,
        // transparent)` legitimately names `transparent` as the thing it mixes toward, and a
        // substring test therefore reds on exactly the correct value. (It did, first run.)
        expect(
            winner === "transparent" || /^rgba?\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\)$/.test(winner),
            `the last tap-highlight rule in the sheet resolves to ${winner} — a press paints nothing on a `
            + "touch device that has no other affordance for it",
        ).toBe(false);
        expect(winner, "the surviving tap highlight is not the themed one").toContain("--accent");
    });

});

describe("hashed assets are cached forever, and are hashed", () => {
    it("declares the immutable header for /_astro/", () => {
        /*
         * ASSERTED AGAINST THE EMITTED ARTIFACT, not against the source file, and that is
         * the whole point of the port. The old form read `netlify.toml` — a file the host
         * parsed and the build never touched, so the assertion proved a rule was WRITTEN
         * rather than SHIPPED. `public/_headers` is copied verbatim by Astro, so reading
         * `dist/_headers` proves the header reached the output the deploy uploads. It also
         * survives the next host change: nothing here names a platform.
         */
        // Asked with existsSync rather than by reading, because `read` throws ENOENT and a
        // stack trace does not tell you WHICH file the deploy will be missing or why it
        // matters. The first draft of this line asserted on the contents and the message
        // below was unreachable.
        expect(existsSync("dist/_headers"), "dist/_headers is missing — public/_headers did not "
            + "reach the build, so Cloudflare Pages will serve /_astro/ with no cache header at "
            + "all").toBe(true);
        // Parsed by `headerRules` above, which carries the argument for why the grammar is
        // the host's rather than one this file invented.
        const rule = headerRules("dist/_headers").get("/_astro/*");
        expect(rule, "dist/_headers installs no rule for exactly /_astro/*; every hashed asset "
            + "costs a render-blocking round trip to be told it has not changed (measured 168ms "
            + "and 175ms, transferSize 300 — a 304 carrying no content)").toBeDefined();
        // Byte equality is DELIBERATE and is stricter than HTTP: `public,max-age=31536000,immutable`
        // means the same thing to every cache and would redden here. The gate's job is the bytes
        // the deploy installs, not their semantics — loosen it and it stops being able to see a
        // value that drifted. The calibration that shows this parser bought something over the
        // old one is commenting the `cache-control:` line out of `public/_headers`: RED here,
        // GREEN under both the shipped-in-#101 and the pre-#101 assertions.
        expect(rule!["cache-control"], "the /_astro/* rule exists but does not cache immutably — "
            + "a narrowed, overridden or removed cache-control here is the same regression as "
            + "having no rule at all").toBe("public, max-age=31536000, immutable");
    });

    it("only emits content-addressed filenames there, which is what makes that safe", () => {
        /*
         * THE PRECONDITION IS THE THING WORTH GATING, not the header. `immutable` for a year is
         * correct exactly while a URL can never mean two things, and that holds because Astro
         * puts a hash of the file's own contents in its name. The day one asset lands there
         * without a hash, this rule serves a stale file for a year and nothing else would say so.
         */
        const files = readdirSync("dist/_astro");
        expect(files.length, "dist/_astro is empty — this assertion is vacuous").toBeGreaterThan(0);
        const unhashed = files.filter((f) => !/\.[A-Za-z0-9_-]{8,}\.[a-z0-9]+$/.test(f));
        expect(unhashed, "these /_astro/ assets carry no content hash, so the immutable header in "
            + "dist/_headers would pin a stale file for a year").toEqual([]);
    });

    it("ships nothing at the root of dist/ but the files it is supposed to", () => {
        /*
         * THE ARTIFACT IS SUPPOSED TO BE INERT, and a filename is what breaks that. Cloudflare
         * Pages reads `_worker.js` as advanced-mode server code and `_routes.json` as
         * routing configuration — both arriving from `public/`, which is PR-authored, and
         * neither validated at deploy time: `wrangler pages deploy` appends the directory
         * and lets the server decide. So the deploy jobs' "no repository source runs" only
         * covers the RUNNER; these two would run at the edge instead.
         *
         * This site is a static build with no adapter and should never grow either. Asserted
         * here rather than in the workflow because an assertion about the artifact belongs
         * with the rest of them, and because this way it is caught locally before it ships.
         *
         * IT WAS A DENY-LIST OF THOSE TWO NAMES AND IS NOW AN ALLOW-LIST, because a deny-list
         * is a claim that the dangerous set is known and finished, and this one was neither.
         * Pages honours FOUR control files at this root: those two, `_headers` — which the
         * site ships on purpose and other assertions in this file read — and `_redirects`,
         * which the deny-list never mentioned and which can rewrite every URL the site serves.
         * `_redirects` NEEDED NO CHANGE TO BECOME REACHABLE, and an earlier draft of this note
         * blamed `include-hidden-files: true` for it — wrongly, since that flag governs
         * dot-prefixed paths and `_redirects` is not one. Anything placed in `public/` has always
         * reached the root of `dist/` and shipped. What the flag did widen is the dot-prefixed
         * half: a hidden directory now travels to the host too, and `.github/workflows/ci.yml`
         * carries the argument. Both halves land in the set this assertion holds.
         *
         * THAT HALF STOPPED BEING HYPOTHETICAL, and it is why the directory list below is no
         * longer two entries. `.well-known/` is emitted by a route rather than by `public/`, which
         * changes nothing about the upload: `include-hidden-files: true` is the only reason those
         * bytes reach the deploy at all, so removing it now 404s a published security contact on a
         * run this whole file would still call green.
         *
         * A DENY-LIST FAILS SILENTLY AND AN ALLOW-LIST FAILS LOUDLY, which is the whole trade.
         * Adding a legitimate root file — a `security.txt`, a verification token, a fifth
         * control file Cloudflare introduces — reddens here and must be added below on
         * purpose. That cost is the intended one: the deny-list's failure mode was saying
         * nothing at all.
         *
         * ROUTED PAGES ARE DIRECTORIES AND ARE LISTED SEPARATELY, so that adding a page and
         * adding a file to the host's control surface fail with different messages rather than
         * as one undifferentiated set difference.
         */
        const ALLOWED_FILES = [
            // `design.md` and `training.md` are routes, not public assets: each serves the
            // markdown twin of a page at the URL the convention asks for, which is the page's
            // own plus the extension. They land here rather than under a directory for the same
            // reason `llms.txt` does — a file at the root is what the URL says, and no such name
            // is one Cloudflare Pages reads as configuration.
            //
            // THE TWIN OF EACH YEAR IS NOT HERE, and that asymmetry is the routing rather than an
            // omission: `/training/2025.md` sits inside the `training` directory below.
            // `/training.md` cannot, because a rest parameter matches zero segments only where it is
            // a whole path segment, so that family needs two endpoint files where `/design` needed one.
            // `design_tokens.json` IS THE NAME THE DESIGN.md FORMAT'S OWN EXAMPLES USE beside a
            // DESIGN.md, which is what makes it findable by a tool that globs for it — the same
            // reason `llms.txt` and `robots.txt` sit here under names nobody chose either.
            // `_redirects` IS CONFIGURATION, AND DELIBERATE: it sends an address the site used to have to
            // the page that holds the same thing now, and a short link to a profile. The tests after this one hold what is in it.
            "_headers", "_redirects", "404.html", "design.md", "design_tokens.json", "favicon.ico", "index.html",
            "llms.txt", "preview.jpg", "resume.pdf", "robots.txt", "sitemap-0.xml",
            "sitemap-index.xml", "training.md",
        ];
        /*
         * `brand` HOLDS THE MARK AS FILES, and it is a directory rather than three root assets
         * so that a consumer can be told one place to look. All three are prerendered SVG, and
         * one of them — `mark.svg` — is what every page's `<link rel="icon">` points at.
         */
        const ALLOWED_DIRECTORIES = [".well-known", "_astro", "brand", "design", "training"];

        const entries = readdirSync("dist", {withFileTypes: true});
        expect(entries.length, "dist/ is empty — this assertion is vacuous").toBeGreaterThan(0);

        const files = entries.filter((e) => !e.isDirectory()).map((e) => e.name).sort();
        expect(files, "the set of files at the root of dist/ is not what it was. Cloudflare Pages "
            + "treats `_worker.js`, `_routes.json` and `_redirects` at this root as executable "
            + "configuration rather than static files — server code, routing, and a rewrite of every "
            + "URL the site serves — so this build would stop being the inert artifact the deploy "
            + "jobs assume. If the file above is a legitimate new root asset, add it to ALLOWED_FILES "
            + "deliberately; if an adapter was added on purpose, the deploy design needs revisiting "
            + "and not this assertion").toEqual([...ALLOWED_FILES].sort());

        const directories = entries.filter((e) => e.isDirectory()).map((e) => e.name).sort();
        expect(directories, "the set of directories at the root of dist/ is not what it was — a route "
            + "was added or removed. Add it to ALLOWED_DIRECTORIES if that was the intent")
            .toEqual([...ALLOWED_DIRECTORIES].sort());
    });

    /**
     * A REDIRECT WINS OVER A FILE AT THE SAME ADDRESS, so one that names a live page would take that
     * page off the site, and one that lands on a missing page is a dead link with an extra step.
     */
    const built = (path: string) => existsSync(`dist${path}`) && !path.endsWith("/") || existsSync(`dist${path.replace(/\/?$/, "/")}index.html`);
    const redirects = () => read("dist/_redirects").split("\n").filter((l) => l.trim() !== "" && !l.startsWith("#")).map((l) => l.trim().split(/\s+/));

    it("redirects only addresses that are no page, each to a page that is there or a profile in LINKS", () => {
        const rules = redirects();
        expect(rules.length, "no redirects — this would check nothing").toBeGreaterThan(0);
        const short = new Map(LINKS.flatMap((l) => [[`/${l.short}`, l.link], [`/${l.short}/`, l.link]]));
        for (const [from, to, status] of rules) {
            expect(from, "one address at a time, never a pattern").toMatch(/^\/[^*:]+$/);
            expect(built(from), `${from} is a page, and the redirect would hide it`).toBe(false);
            expect(status, `${from}: 302 for a short link, whose target may change; 301 for a page that moved for good`).toBe(short.has(from) ? "302" : "301");
            if (short.has(from)) expect(to, `${from} is not where LINKS says`).toBe(short.get(from));
            expect(built(to) || (short.has(from) && to.startsWith("https://")), `${from} leads to ${to}, which is not there`).toBe(true);
        }
        const from = rules.map(([address]) => address);
        expect(from.filter((address, i) => from.indexOf(address) !== i), "the host takes the first of two rules, so the second is dead").toEqual([]);
        expect([...short.keys()].filter((address) => !from.includes(address)), "every entry of LINKS has its short link").toEqual([]);
    });

    /**
     * AN ADDRESS ONCE PUBLISHED KEEPS WORKING. This list is typed, not derived: a derived one would forget an
     * address together with the page. Add to it, and never take one out.
     */
    it("still answers every address it has published", () => {
        const PUBLISHED = [
            "/", "/design/", "/design.md", "/design_tokens.json", "/llms.txt", "/robots.txt", "/resume.pdf", "/preview.jpg",
            "/sitemap-index.xml", "/.well-known/security.txt", "/brand/mark.svg", "/brand/mark-light.svg", "/brand/mark-dark.svg",
            ...["", "/2022", "/2023", "/2024", "/2025", "/2026", "/2027"].flatMap((year) => [`/training${year}/`, `/training${year}.md`]),
            ...["/training/cycling", "/training/running", "/patches", "/patches/cycling", "/patches/running"].flatMap((old) => [old, `${old}/`, `${old}.md`]),
            ...["/strava", "/github", "/linkedin", "/instagram", "/telegram", "/lastfm", "/resume"].flatMap((short) => [short, `${short}/`]),
        ];
        const moved = redirects().map(([from]) => from);
        expect(PUBLISHED.filter((address) => !built(address) && !moved.includes(address))).toEqual([]);
        // and each short name he may have given out is still the same profile
        expect(LINKS.map(({short, name}) => [short, name.toLowerCase().normalize("NFD").replace(/[^a-z ]/g, "")]).filter(([short, name]) => !name.includes(short))).toEqual([]);
    });

    /**
     * EVERY ADDRESS THE WALL OF BIBS HAD STILL ANSWERS, AND EVERY RACE ON IT IS STILL THERE. A link to one
     * race was `/patches/#<date and name>`. The host keeps the part after `#`, and the script in
     * `TrainingYear.astro` takes it from `/training/` to the race's year; `scripts/gate/browser.mjs`
     * follows one in a browser.
     */
    it("keeps every old address of the wall, and each race's own part of it", () => {
        const rules = read("dist/_redirects").split("\n").filter((l) => l.startsWith("/")).map((l) => l.trim().split(/\s+/));
        const to = new Map(rules.map(([from, target]) => [from, target]));
        for (const sport of ["", "/cycling", "/running"]) {
            expect(to.get(`/patches${sport}`), `/patches${sport}`).toBe("/training/");
            expect(to.get(`/patches${sport}/`), `/patches${sport}/`).toBe("/training/");
            expect(to.get(`/patches${sport}.md`), `/patches${sport}.md`).toBe("/training.md");
        }
        const {document} = parseHTML(read("dist/training/index.html"));
        for (const race of EVENTS) {
            const id = raceAnchor(race), year = id.slice(0, 4);
            expect(parseHTML(read(`dist/training/${year}/index.html`)).document.getElementById(id), id).toBeTruthy();
            expect(document.querySelector(`.year-item[href="/training/${year}/"]`) ?? document.getElementById(id), `/training/ knows no way to ${id}`).toBeTruthy();
        }
    });
});

/**
 * WHAT THE ORIGIN SENDS, AND THAT IT SENDS NOTHING ELSE.
 *
 * The gate above proves the one rule the site cannot ship without. It says nothing about a
 * rule somebody ADDED, and `public/_headers` is a file with no compiler, no schema and no
 * review beyond a diff: a `/*` block pinning every page for a year parses perfectly, ships
 * green, and is discovered when visitors stop seeing updates. So the set is held here, not
 * just one member of it.
 *
 * THESE ARE SECURITY HEADERS AND THEY LIVE IN THE ARTIFACT ON PURPOSE. `calvindotsg.pages.dev`
 * serves these same bytes with none of the zone's controls, so a control configured at the
 * zone reaches one of the two origins the build is fetchable at. The file's own comment carries
 * the argument; this asserts the result.
 *
 * NO CONTENT-SECURITY-POLICY IS PART OF THE INTENT rather than an omission. The standing
 * decision against one is recorded in `plans/README.md`, and an exact-set assertion is what
 * turns that decision into something a diff cannot quietly reverse in either direction.
 */
describe("the headers the artifact carries, and only those", () => {
    /**
     * DERIVED FROM `public/_headers` RATHER THAN RESTATED, for the one rule the assertion
     * below already owns: `/_astro/*`'s VALUE is asserted byte-for-byte by the caching gate
     * above, and writing it here as well would put one fact in two places — the failure this
     * suite spends most of its comments on. What is stated here is the SET: which paths carry
     * rules, and which header names each one sets.
     */
    const EXPECTED: Record<string, string[]> = {
        "/_astro/*": ["cache-control"],
        "/*": ["permissions-policy", "referrer-policy", "x-frame-options"],
    };

    it("installs exactly the rules the repository intends", () => {
        const rules = headerRules("dist/_headers");
        expect(rules.size, "dist/_headers declares no rules at all — this gate is vacuous").toBeGreaterThan(1);

        expect([...rules.keys()].sort(), "the set of paths with header rules in dist/_headers is not "
            + "what this repository intends. A rule here applies to every matching request at both "
            + "origins and nothing else reviews it: add the new path to EXPECTED deliberately, or "
            + "delete the rule").toEqual(Object.keys(EXPECTED).sort());

        for (const [path, names] of Object.entries(EXPECTED)) {
            expect(Object.keys(rules.get(path)!).sort(), `the header names set by ${path} are not what `
                + "this repository intends — a header was added, renamed or dropped").toEqual([...names].sort());
        }
    });

    it("says what it means by each security header, rather than merely having one", () => {
        /*
         * THE NAMES ALONE ARE NOT THE CONTROL. `x-frame-options: SAMEORIGIN` and
         * `x-frame-options: DENY` are the same name and different decisions, and a
         * `permissions-policy` that grants rather than denies reads as protection while
         * being its opposite. The set gate above cannot tell those apart.
         *
         * `referrer-policy` IS DELIBERATELY THE VALUE THE HOST ALREADY SENDS, measured on
         * both origins the day this landed. That is not redundancy: a host default can move
         * under the site without anything here changing, and writing it down moves ownership
         * without moving a byte a reader receives.
         */
        const site = headerRules("dist/_headers").get("/*")!;
        expect(site["x-frame-options"], "the framing header exists but does not refuse framing")
            .toBe("DENY");
        expect(site["referrer-policy"], "the referrer policy must be the value measured in force on "
            + "both origins, so writing it down changes ownership rather than behaviour")
            .toBe("strict-origin-when-cross-origin");
        // Every directive must GRANT NOBODY. A `permissions-policy` naming a feature with a
        // non-empty allow-list is a permission, not a denial, and would ship looking like one.
        const granted = site["permissions-policy"].split(",")
            .map((d) => d.trim()).filter((d) => d !== "" && !/=\(\)$/.test(d));
        expect(granted, "these permissions-policy directives allow a feature rather than denying it")
            .toEqual([]);
        expect(site["permissions-policy"].split(",").length,
            "the permissions-policy denies nothing — this assertion is vacuous").toBeGreaterThan(3);
    });

    it("sets no header name from two rules, because the second one appends rather than replaces", () => {
        /*
         * THE TRAP THIS CLOSES IS NOT SHADOWING, AND CALLING IT THAT GETS THE FIX BACKWARDS.
         * Read out of Cloudflare's own asset server rather than inferred from the docs, which
         * do not say: every rule whose path matches is applied, in the order written in the
         * file, and the host keeps a set of the names it has already written. The FIRST rule
         * to set a name REPLACES whatever the platform put there; a LATER rule setting the
         * same name APPENDS to it.
         *
         * So there is no most-specific-match to rely on and no way to override a broader rule
         * from a narrower one. A second `cache-control` in this file does not beat the
         * `/_astro/*` rule — it produces `public, max-age=31536000, immutable, <the other>`
         * and hands every hashed asset a header no cache was asked to reconcile.
         *
         * THAT IS INVISIBLE IN THE FILE, which is the whole reason for the assertion: both
         * rules are individually correct and the defect only exists in their combination.
         */
        const rules = headerRules("dist/_headers");
        const setBy = new Map<string, string[]>();
        for (const [path, headers] of rules) {
            for (const name of Object.keys(headers)) setBy.set(name, [...(setBy.get(name) ?? []), path]);
        }
        expect(setBy.size, "dist/_headers sets no header at all — this gate is vacuous").toBeGreaterThan(1);
        expect([...setBy].filter(([, paths]) => paths.length > 1).map(([name, paths]) => `${name} (${paths.join(", ")})`),
            "these header names are set by more than one rule in dist/_headers. The second rule does not "
            + "override the first, it appends to it — move the header into exactly one rule").toEqual([]);
    });
});

/**
 * THE ONE SINK ON THIS SITE THAT REACHES A READER WITHOUT ASTRO'S ESCAPING.
 *
 * `BasicLayout.astro` hands the JSON-LD block to `set:html`, which does not escape, and the
 * object it stringifies is assembled from content fields. `JSON.stringify` cannot invent a
 * `<`, so the only way one arrives is a content field carrying one — and `</script>` inside
 * that element closes it, after which everything the field contains is markup.
 *
 * REACHING IT NEEDS REPOSITORY WRITE, so it is a hardening rather than a live hole, and no
 * breakout has been reproduced here. What earns the gate is the shape rather than the risk:
 * seven fields across two modules feed one element, and the person adding an eighth is
 * thinking about schema.org.
 *
 * THE ARTIFACT HALF OF THIS IS VACUOUS ON HEALTHY CONTENT AND THAT IS ADMITTED RATHER THAN
 * HIDDEN. No field contains a `<` today, so "the emitted block contains no raw `<`" would
 * pass with the escape deleted. It is still the right thing to assert — it is the property
 * the reader actually receives, and it is what reddens the day a field does carry one. The
 * SOURCE half is what has a floor today: it fails the moment the escape is removed, with the
 * content unchanged. Neither half alone is the gate.
 */
describe("the JSON-LD block cannot be closed by its own contents", () => {
    const LD = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/;

    it("emits a block that parses, on every page, and reports the site's own facts", () => {
        const pages = builtPages();
        expect(pages.length, "no pages were built — this gate is vacuous").toBeGreaterThan(0);

        for (const page of pages) {
            const match = LD.exec(read(page));
            expect(match, `${page} ships no application/ld+json block — every page is wrapped by the `
                + "layout that emits one").not.toBeNull();
            const body = match![1];

            // THE BYTES A CONSUMER RECEIVES. A raw `<` anywhere in here means the escape did
            // not run; a `</script>` means the element ended early and the parse below is
            // reading a truncated document.
            expect(body.includes("<"), `${page}: the ld+json block contains a raw "<", so a content `
                + "field closed or reopened markup inside a script element").toBe(false);

            const schema = JSON.parse(body) as Record<string, unknown>;
            expect(schema["@type"], `${page}: the ld+json block parses but is not the Person entity `
                + "the layout builds").toBe("Person");
            expect(schema.name, `${page}: the ld+json name must be the site's own`).toBe(METADATA.full_name);
            expect(schema.jobTitle, `${page}: the ld+json job title must be the current role, which is `
                + "the site's only record of it").toBe(CAREER[0].job_name);
        }
    });

    it("keeps the escape on the sink, which is what the block above cannot show", () => {
        // ASSERTED AGAINST THE SOURCE, DELIBERATELY, and it is the only assertion in this file
        // that is. The artifact cannot distinguish "escaped" from "had nothing to escape" while
        // every content field is benign, so deleting the `.replace` ships green — the exact
        // silence this suite exists to prevent. The name of the escape is not asserted, only
        // that the stringify is not handed to `set:html` bare.
        const layout = read("src/layouts/BasicLayout.astro");
        const sink = /set:html=\{JSON\.stringify\(schema\)([^}]*)\}/.exec(layout);
        expect(sink, "the JSON-LD sink in BasicLayout.astro no longer matches the shape this gate "
            + "reads — re-point the assertion rather than deleting it").not.toBeNull();
        expect(sink![1], "JSON.stringify(schema) is handed to set:html unescaped. `set:html` does no "
            + "escaping, so a content field containing </script> closes the element and everything "
            + "after it is markup").toMatch(/\.replace\(/);
    });
});

describe("a control whose label comes from data can narrow to fit the reader", () => {
    /**
     * A CHIP'S LABEL MUST BE ABLE TO BREAK, AND ONLY THE MARKUP CAN SAY SO.
     *
     * `chip` is `inline-flex`, so a bare text child is an ANONYMOUS FLEX ITEM: its automatic
     * minimum width is a whole word, and **no selector can reach it** — not the shortcut, not a
     * descendant rule, not a utility on the anchor. The only fix is an element around the label
     * carrying `break-anywhere`, which is `overflow-wrap: anywhere`: the same break behaviour as
     * the familiar `break-word` but with the INTRINSIC minimum lowered too, and the intrinsic
     * minimum is the whole of the problem.
     *
     * THIS CLASS HAS BITTEN THREE TIMES, WHICH IS WHY IT IS A GATE RATHER THAN A NOTE. The goal
     * cards' call to action lost 42.2px of ink at a 40px root; the page header's markdown chip
     * measured 305.8px against 280px of content width and scrolled every page sideways by 6px;
     * and `/design`'s section index pushed its column to 317px against the same 280px, for 17px
     * of overflow, on the day those headings took longer words. Each was found by measuring a
     * browser, each time after `pnpm test` had gone green.
     *
     * WHY A MARKUP GATE AND NOT A MEASUREMENT. There is no layout engine in this suite, so the
     * property this can hold is not "nothing overflows" but "every label is allowed to break" —
     * which is the precondition, is decidable from the built HTML, and is exactly the edit that
     * was missing all three times. A real overflow is still only caught by a browser; this stops
     * the specific omission that caused all three.
     *
     * EVERY CHIP, EVERY PAGE, NO EXEMPTIONS. `chip-icon` holds a mark rather than a label and is
     * a different class, so it is not in this population at all — the selector asks for `chip` as
     * a whole class token, which `chip-icon` is not.
     */
    it("lets every chip's label break, on every page", () => {
        const pages = builtPages();
        expect(pages.length, "no built pages — this gate would be vacuous").toBeGreaterThan(3);

        const offenders: string[] = [];
        let seen = 0;
        for (const page of pages) {
            const html = read(page);
            for (const m of html.matchAll(/<a\b[^>]*\bclass="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)) {
                if (!m[1]!.split(/\s+/).includes("chip")) continue;
                seen++;
                // Text that is a DIRECT child of the anchor: drop every nested element whole,
                // then any stray tag, and see whether anything is left.
                const bare = m[2]!.replace(/<([a-z]+)\b[^>]*>[\s\S]*?<\/\1>/g, "")
                    .replace(/<[^>]+>/g, "")
                    .replace(/&[a-z]+;|&#\d+;/gi, "")
                    .trim();
                if (bare) offenders.push(`${page}: "${bare.slice(0, 40)}"`);
            }
        }
        expect(seen, "no chips found in the build — this gate would be vacuous").toBeGreaterThan(5);
        expect(offenders,
            "these chips carry their label as bare text. A chip is inline-flex, so bare text is an "
            + "anonymous flex item whose minimum width is a whole word and which no selector can "
            + "reach — at a large root font size the label cannot narrow and pushes the document "
            + "sideways. Wrap the label in <span class=\"break-anywhere\">, as PageHeader.astro and "
            + "the /design section index do")
            .toEqual([]);
    });
});

describe("a next event card keeps its focus ring and its name inside the card", () => {
    /**
     * THE TRACK IS A SCROLL CONTAINER, SO IT CLIPS ON BOTH AXES. A non-visible `overflow-x`
     * makes `overflow-y` compute to `auto` too, and each card fills the track's width, so a
     * ring drawn outside a card's border is cut off at the track's edge. On a coarse pointer
     * the track has no bottom padding and the whole ring went (Codex on #406). The ring is
     * drawn inside the border instead: its offset is negative by at least its own width.
     */
    it("draws a deck card's focus ring inside the card", () => {
        const rings = parseRules(pageCss()).filter((r) => r.selectors.some((sel) => /(^|[^\w-])\.ev(?![\w-])[^\s,]*:focus-visible/.test(sel))
            && lastDecl(r.body, "outline") !== undefined);
        expect(rings.length, "no rule draws a focus ring on a deck card").toBeGreaterThan(0);
        for (const ring of rings) {
            const width = px(lastDecl(ring.body, "outline")!.split(/\s+/).find((t) => px(t) !== null));
            const offset = px(lastDecl(ring.body, "outline-offset") ?? "0px");
            expect(width, `${ring.selectors.join(",")}: the ring's width is not a length`).not.toBeNull();
            expect(offset, `${ring.selectors.join(",")}: the ring's offset is not a length`).not.toBeNull();
            expect(offset! + width!, `${ring.selectors.join(",")}: the ring reaches ${offset! + width!}px past the card's border, `
                + "where the track's scrollport cuts it off").toBeLessThanOrEqual(0);
        }
    });

    /**
     * THE ARROW RIDES ON THE LAST WORD WITHOUT FREEZING IT. Nothing breaks inside a `nowrap`
     * run, not even `overflow-wrap`'s emergency break, so a `nowrap` span holding the whole last
     * word let a long one run out of the card and take the arrow with it (Codex on #406). The
     * glue holds only the word's last character and the arrow; the rest of the word is the
     * name's ordinary text, where it can still break.
     */
    it("glues the arrow to the last character only, and the name still reads whole", () => {
        const doc = parseHTML(read("dist/index.html")).document;
        const cards = [...doc.querySelectorAll('[data-deck="next-event"] .track a.ev')];
        const booked = bookedEvents();
        expect(cards.length, "the deck draws one card per booked race").toBe(booked.length);
        const graphemes = new Intl.Segmenter("en", {granularity: "grapheme"});
        cards.forEach((card, i) => {
            const glue = card.querySelector(".glue");
            expect(glue?.querySelector(".go"), `card ${i + 1}: the arrow is not in the glue`).toBeTruthy();
            expect([...graphemes.segment(glue!.textContent ?? "")].length, `card ${i + 1}: the glue holds "${glue!.textContent}", `
                + "and a nowrap run can never break").toBe(1);
            const name = card.querySelector(".ev-name")?.textContent?.replace(/\s+/g, " ").trim();
            expect(name, `card ${i + 1}: the name no longer reads as the race's name`).toBe(booked[i]!.event.name);
        });
    });
});

describe("the deck's tab stop follows the card on show", () => {
    /**
     * A ROVING TAB STOP, SET ONLY BY THE SCRIPT. The Next button scrolls the deck to a card, but
     * every card kept its place in the tab order, so a reader who then pressed Tab landed on the
     * FIRST card and the deck scrolled back to it (Codex on #406 at fd322c8). Once scrolling
     * settles, the card on show is the deck's one tab stop and the rest take -1. The markup
     * carries no tabindex, so with no script every card is still reached by Tab.
     *
     * The built markup is checked as built. The script is run against a FIXED deck of three cards
     * rather than the built one, because the built deck has as many cards as races are booked,
     * and on a day with one or none every assertion about the script would switch off unseen
     * (Codex on #406 at 7af7eee). Cards are laid out 300px wide with an 8px gap from the track's
     * left edge, and scrolling the track moves them left.
     */
    it("leaves every card in the tab order without the script", () => {
        const {document} = parseHTML(read("dist/index.html"));
        const cards = [...document.querySelectorAll<HTMLElement>('[data-deck="next-event"] .track a.ev')];
        expect(cards.length, "the deck draws one card per booked race").toBe(bookedEvents().length);
        expect(cards.filter((c) => c.hasAttribute("tabindex")).length, "a card leaves the tab order with no script to bring it back")
            .toBe(0);
    });

    it("makes the card on show the one tab stop, from the moment a button is pressed", () => {
        const src = [...read("dist/index.html").matchAll(/<script type="module">([\s\S]*?)<\/script>/g)]
            .map((m) => m[1]).find((s) => s.includes("aria-controls"));
        if (src === undefined) throw new Error("the deck's script is not inlined in dist/index.html");
        const {document, window} = parseHTML(`<!doctype html><html><body><section class="deck" data-deck="next-event"><div>`
            + `<button type="button" class="chip-icon dk" data-dir="-1" aria-controls="ntrack"></button>`
            + `<button type="button" class="chip-icon dk" data-dir="1" aria-controls="ntrack"></button></div>`
            + `<div class="track" id="ntrack" tabindex="0"><a class="ev" href="#a">A</a><a class="ev" href="#b">B</a>`
            + `<a class="ev" href="#c">C</a></div></section></body></html>`);
        const cards = [...document.querySelectorAll<HTMLElement>('[data-deck="next-event"] .track a.ev')];
        const track = document.querySelector<HTMLElement>('[data-deck="next-event"] .track')!;
        const [CARD, GAP] = [300, 8];
        let scrollLeft = 0;
        Object.defineProperty(track, "scrollLeft", {get: () => scrollLeft, set: (v: number) => void (scrollLeft = v)});
        Object.defineProperty(track, "clientWidth", {value: CARD});
        Object.defineProperty(track, "scrollWidth", {value: cards.length * (CARD + GAP) - GAP});
        track.getBoundingClientRect = () => ({left: 0, width: CARD}) as DOMRect;
        // A smooth scroll: nothing moves until `settle()`, as a reader's next key can come first.
        // Timers wait for it too, so a debounce cannot stand in for the scroll ending. A relative
        // scroll starts from where the deck IS, not from where a scroll still on its way will end:
        // that is how a browser does it, and two quick presses of Next used to land on one card
        // (Codex on #406 at c1e5361).
        let pending: number | undefined;
        const clamp = (x: number) => Math.max(0, Math.min(x, track.scrollWidth - CARD));
        track.scrollBy = ((o: {left: number}) => void (pending = clamp(scrollLeft + o.left))) as never;
        track.scrollTo = ((o: {left: number}) => void (pending = clamp(o.left))) as never;
        const timers = new Map<number, () => void>();
        let timerId = 0;
        const fire = () => {
            const due = [...timers.values()];
            timers.clear();
            due.forEach((f) => f());
        };
        const settle = () => {
            if (pending !== undefined) scrollLeft = pending;
            pending = undefined;
            track.dispatchEvent(new DomEvent("scroll") as unknown as Event);
            fire();
            track.dispatchEvent(new DomEvent("scrollend") as unknown as Event);
        };
        cards.forEach((c, i) => {
            c.getBoundingClientRect = () => ({left: i * (CARD + GAP) - scrollLeft, width: CARD}) as DOMRect;
        });
        // linkedom keeps no focus: `focus()` moves this one, and a scroll it asked for is recorded
        let active: Element | null = document.body;
        const scrolledBy: Element[] = [];
        Object.defineProperty(document, "activeElement", {get: () => active});
        for (const el of [track, ...cards, ...document.querySelectorAll<HTMLElement>('[data-deck="next-event"] .dk')]) {
            el.focus = ((o?: {preventScroll?: boolean}) => {
                active = el;
                if (!o?.preventScroll) scrolledBy.push(el);
            }) as never;
        }
        // an arrow key or a trackpad on the track: it scrolls, and focus stays where it was
        const swipe = (to: number) => {
            scrollLeft = to * (CARD + GAP);
            track.dispatchEvent(new DomEvent("scroll") as unknown as Event);
            track.dispatchEvent(new DomEvent("scrollend") as unknown as Event);
        };
        class Quiet {
            observe() {}
        }
        new Function("document", "window", "ResizeObserver", "getComputedStyle", "setTimeout", "clearTimeout", src)(
            document, window, Quiet, () => ({columnGap: `${GAP}px`}),
            (f: () => void) => (timers.set(++timerId, f), timerId), (id: number) => void timers.delete(id));

        const stops = () => cards.map((c) => c.getAttribute("tabindex"));
        const only = (k: number) => cards.map((_, i) => (i === k ? "0" : "-1"));
        expect(stops(), "on load, the first card is the deck's one tab stop").toEqual(only(0));
        const next = document.querySelector<HTMLButtonElement>('[data-deck="next-event"] .dk[data-dir="1"]')!;
        const back = document.querySelector<HTMLButtonElement>('[data-deck="next-event"] .dk[data-dir="-1"]')!;
        const press = (b: HTMLButtonElement) => b.dispatchEvent(new DomEvent("click") as unknown as Event);
        // Codex on #406 at 7af7eee: Tab straight after Next, before the smooth scroll ends
        press(next);
        expect(stops(), "straight after Next, Tab goes to the old card and scrolls the deck back").toEqual(only(1));
        settle();
        expect(stops(), "after Next, Tab still goes to the first card and scrolls the deck back").toEqual(only(1));
        press(next);
        press(next);
        expect(stops(), "a second Next before the first settles went nowhere, or past the last card").toEqual(only(2));
        settle();
        expect(stops(), "after two presses of Next, the last card is the tab stop").toEqual(only(2));
        press(back);
        press(back);
        settle();
        expect(stops(), "after Back, the first card is the tab stop again").toEqual(only(0));

        /*
         * A STALE TIMER MAY NOT UNDO A PRESS (Codex on #406 at c1e5361). The last scroll event
         * of one scroll leaves a 150 ms fallback behind it, and `scrollend` arrives first. If the
         * next press comes before that timer runs, and the timer runs before the new scroll's
         * first event, it puts the tab stop back on the card the deck is leaving.
         */
        press(next);
        scrollLeft = pending!;
        pending = undefined;
        track.dispatchEvent(new DomEvent("scroll") as unknown as Event);
        track.dispatchEvent(new DomEvent("scrollend") as unknown as Event);
        expect(stops(), "the scroll ended, and the second card is not the tab stop").toEqual(only(1));
        press(next);
        fire();
        expect(stops(), "the last scroll's timer put the tab stop back on the card the deck is leaving").toEqual(only(2));
        settle();
        expect(stops(), "after Next, the last card is the tab stop").toEqual(only(2));

        /*
         * FOCUS FOLLOWS THE CARD ON SHOW, BUT ONLY FROM A CARD (Codex on #406 at 7a8d5dd). With a
         * card focused, scrolling the track left focus on a card now out of view: no mark on
         * screen, and Enter opened a race the reader could not see. Focus on the track or on a
         * button is the reader's own place and stays put.
         */
        // named rather than compared as elements: a failing diff of two linkedom nodes overflows the stack
        const focused = () => (active === track ? "track" : active === next ? "next" : active === back ? "back"
            : cards.includes(active as HTMLElement) ? `card ${cards.indexOf(active as HTMLElement) + 1}` : String(active?.tagName));
        cards[0]!.focus();
        scrolledBy.length = 0;
        swipe(1);
        expect(focused(), "a focused card scrolled out of view kept the focus").toBe("card 2");
        expect(scrolledBy.length, "moving focus to the card on show scrolled the page").toBe(0);
        track.focus();
        swipe(0);
        expect(focused(), "focus on the track itself moved").toBe("track");
        next.focus();
        next.dispatchEvent(new DomEvent("click") as unknown as Event);
        expect(focused(), "focus on Next moved off the button").toBe("next");
        expect(stops(), "after Next, the card on show is the tab stop").toEqual(only(1));

        /*
         * A PRESS JUST AFTER A SWIPE COUNTS FROM THE CARD IN VIEW (#417, Codex on #406 at 8e41829).
         * The stop moves only when a scroll settles, so a press before then counted from the card
         * the swipe had left: Next could land on the card already in view. `drift` is a swipe still
         * unsettled, begun by the reader's own input, which is what ends a press's claim.
         */
        const drift = (to: number, input: string) => {
            track.dispatchEvent(Object.assign(new DomEvent(input), {deltaX: 40, deltaY: 0}) as unknown as Event);
            pending = undefined;
            scrollLeft = to * (CARD + GAP);
            track.dispatchEvent(new DomEvent("scroll") as unknown as Event);
        };
        const at = (k: number) => k * (CARD + GAP);
        settle();
        for (const input of ["pointerdown", "wheel", "keydown"]) {
            swipe(0);
            drift(1, input);
            press(next);
            expect(pending, `Next just after a swipe (${input}) to card 2 did not go to card 3`).toBe(at(2));
            expect(stops(), "the tab stop is not the card Next is going to").toEqual(only(2));
            settle();
            drift(1, input);
            press(back);
            expect(pending, `Back just after a swipe (${input}) to card 2 did not go to card 1`).toBe(at(0));
            settle();
            // a press, then a swipe before that press has settled: the swipe wins
            press(next);
            drift(2, input);
            press(back);
            expect(pending, `Back after a swipe (${input}) that overtook Next did not count from card 3`).toBe(at(1));
            settle();
        }
        // scrolling the PAGE with the pointer over the deck is not a swipe of the deck
        swipe(0);
        press(next);
        track.dispatchEvent(Object.assign(new DomEvent("wheel"), {deltaX: 0}) as unknown as Event);
        press(next);
        expect(pending, "a vertical wheel between two quick presses lost one of them").toBe(at(2));
        settle();
        // a trackpad's scroll down the page drifts a few pixels sideways, and is still not a swipe
        swipe(0);
        press(next);
        track.dispatchEvent(Object.assign(new DomEvent("wheel"), {deltaX: 3, deltaY: 60}) as unknown as Event);
        press(next);
        expect(pending, "a scroll down the page with a little sideways drift cancelled a press").toBe(at(2));
        settle();

        /*
         * A SCROLL THE DECK DID NOT ASK FOR STAYS WHERE IT WAS PUT (cloud review of #435). With no
         * swipe before the press there is no snap to fight, so a deck that ends elsewhere was moved
         * by something else, such as `scrollIntoView` or find-in-page. A tap is not a swipe either.
         */
        for (const tap of [false, true]) {
            swipe(0);
            if (tap) track.dispatchEvent(new DomEvent("pointerdown") as unknown as Event);
            press(next);
            pending = undefined;
            swipe(2);
            expect(pending, `the deck undid a scroll it did not start${tap ? ", after a tap" : ""}`).toBeUndefined();
            expect(stops(), "the tab stop is not the card that scroll brought into view").toEqual(only(2));
        }

        /*
         * THE SWIPE'S OWN SNAP CAN WIN OVER THE PRESS. Chromium, after a real touch swipe, sometimes
         * ran the snap to card 2 over the scroll Next had just asked for, and the deck stopped there.
         * So a scroll that ends short of the card is asked for again, twice at most.
         */
        swipe(0);
        drift(1, "pointerdown");
        press(next);
        const overrun = () => {
            pending = undefined;
            track.dispatchEvent(new DomEvent("scroll") as unknown as Event);
            track.dispatchEvent(new DomEvent("scrollend") as unknown as Event);
        };
        for (let ask = 0; ask < 2; ask++) {
            overrun();
            expect(pending, "the swipe's snap ran over Next and the deck stopped short of card 3").toBe(at(2));
            expect(stops(), "the tab stop left the card Next is going to").toEqual(only(2));
        }
        overrun();
        expect(pending, "the deck asks for the same scroll again and again").toBeUndefined();
        expect(stops(), "once the deck gives up, the stop is not the card in view").toEqual(only(1));
    });
});
