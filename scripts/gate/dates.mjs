/*
 * dates.mjs <new folder>: builds the site and runs its suite on the days that change it with no commit, so a day that
 * would turn a good build red is known before it comes (#480). Each day gets a copy of the checkout of its own in the
 * folder, named by the day, and the copies stay: ./gate runs the design signs over each one's dist/.
 *
 * TWO DAYS: the day after the next race, and the next 1 January, when the year turns and the year's races are over.
 * The day after each race in between failed in the same ways when all were built, and each takes time.
 *
 * SOME TESTS FAIL ON A LATER DAY BY DESIGN, and REMINDERS names them. Each prints as a note, with the first
 * of the days it fails on. Any other failure is red, and so is a name here that no test has any more.
 *
 * GATE_DAY=<YYYY-MM-DD> NODE_OPTIONS="--import <this file>" puts a node process, and each one it starts, on that day at
 * noon in Singapore. So no module of the site has to know of a day that is not today.
 */
import {execFileSync, spawn} from "node:child_process";
import {constants, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync} from "node:fs";
import {dirname, join, resolve} from "node:path";
import process from "node:process";
import {fileURLToPath} from "node:url";

if (process.env.GATE_DAY) {
    const Real = Date;
    const shift = Real.parse(`${process.env.GATE_DAY}T04:00:00Z`) - Real.now();
    globalThis.Date = class Date extends Real {
        constructor(...args) {
            if (args.length) super(...args);
            else super(Real.now() + shift);
        }

        static now() {
            return Real.now() + shift;
        }
    };
}

const REMINDERS = {
    "publishes a machine-readable security contact that has not lapsed": "the contact needs its yearly look (SECURITY.expires)",
    "leaves no long-past race with nothing behind its bib": "a race needs its result within 30 days",
    "names each sport and its scale on that sport's own tallest bar, and nowhere else": "no training is stored for that year yet",
    "opens on the latest week with training, not simply this week": "no training is stored for that year yet",
};
const root = resolve(import.meta.dirname, "../..");
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const git = (...args) => execFileSync("git", args, {cwd: root, encoding: "utf8"});

async function days() {
    const today = iso(Date.now() + 8 * 3600_000);
    const races = join(root, "src/data/races");
    const files = readdirSync(races).filter((name) => /^\d.*\.ts$/.test(name));
    const ends = await Promise.all(files.map(async (file) => {
        const {default: race} = await import(join(races, file));
        return race.end_date ?? race.date;
    }));
    const after = ends.filter((end) => end >= today).sort().slice(0, 1).map((end) => iso(Date.parse(end) + 24 * 3600_000));
    return [...new Set([...after, `${Number(today.slice(0, 4)) + 1}-01-01`])].sort();
}

/** The checkout as it is now, uncommitted work included. The packages are links, and what a run caches stays in its copy. */
function copy(to) {
    for (const file of git("ls-files", "-z", "--cached", "--others", "--exclude-standard").split("\0")) {
        if (!file || !existsSync(join(root, file))) continue;
        mkdirSync(dirname(join(to, file)), {recursive: true});
        copyFileSync(join(root, file), join(to, file), constants.COPYFILE_FICLONE);
    }
    mkdirSync(join(to, "node_modules"));
    for (const name of readdirSync(join(root, "node_modules"))) {
        if (!name.startsWith(".") || name === ".bin" || name === ".pnpm") symlinkSync(join(root, "node_modules", name), join(to, "node_modules", name));
    }
    // tests/docs-drift.test.ts asks git for the file list
    writeFileSync(join(to, ".git"), `gitdir: ${git("rev-parse", "--absolute-git-dir")}`);
}

/** Runs the suite on a day. Returns the titles of every test, and what failed. */
async function suite(day, out) {
    const cwd = join(out, day);
    copy(cwd);
    const env = {...process.env, NO_COLOR: "1", GATE_DAY: day, NODE_OPTIONS: `--import ${join(cwd, "scripts/gate/dates.mjs")}`};
    const child = spawn("pnpm", ["test", "--reporter=dot", "--reporter=json", "--outputFile=suite.json"], {cwd, env, stdio: ["ignore", "pipe", "pipe"]});
    let log = "";
    for (const stream of [child.stdout, child.stderr]) stream.on("data", (part) => { log += part; });
    const code = await new Promise((done) => child.on("close", done));
    const home = join(cwd, "dist/index.html");
    if (!existsSync(join(cwd, "suite.json")) || !existsSync(home)) return {day, titles: [], failed: [{title: `the suite did not run:\n${log.slice(-1500)}`}]};
    const {testResults} = JSON.parse(readFileSync(join(cwd, "suite.json"), "utf8"));
    const tests = testResults.flatMap((file) => file.assertionResults);
    const failed = tests.filter((test) => test.status === "failed").map((test) => ({title: test.title, why: test.failureMessages[0]}));
    for (const file of testResults) {
        if (file.status === "failed" && !file.assertionResults.some((test) => test.status === "failed")) failed.push({title: file.name, why: file.message});
    }
    // the JSON report leaves out an error thrown outside a test
    const stray = log.indexOf("Unhandled Errors");
    if (stray >= 0) failed.push({title: `an error outside any test:\n${log.slice(stray, stray + 800)}`});
    if (!readFileSync(home, "utf8").includes(`<meta name="build-date" content="${day}"`)) failed.push({title: "the build is not of that day"});
    if (code !== 0 && !failed.length) failed.push({title: `no test failed, and the run ended with exit ${code}:\n${log.slice(-800)}`});
    return {day, titles: tests.map((test) => test.title), failed};
}

async function main() {
    const out = resolve(process.argv[2]);
    const results = await Promise.all((await days()).map((day) => suite(day, out)));

    let red = 0;
    const first = new Map(), verdicts = [];
    for (const {day, failed} of results) {
        const others = failed.filter(({title}) => !(title in REMINDERS));
        for (const {title} of failed) {
            if (title in REMINDERS && !first.has(REMINDERS[title])) first.set(REMINDERS[title], day);
        }
        for (const {title, why = ""} of others) console.log(`${day} FAIL ${title}\n  ${why.split("\n")[0].slice(0, 300)}`);
        red += others.length;
        // ./gate shows the end of the output, so each day has its one line there, after every detail
        verdicts.push(others.length ? `${day} FAIL suite, ${others.length}: ${others.map(({title}) => title.split("\n")[0]).join("; ").slice(0, 300)}` : `${day} suite ok`);
    }
    for (const line of verdicts) console.log(line);
    for (const [reason, day] of first) console.log(`note: a build on ${day} is red by design: ${reason}`);
    const titles = new Set(results.flatMap((result) => result.titles));
    for (const name of Object.keys(REMINDERS)) {
        if (!titles.has(name)) { red += 1; console.log(`REMINDERS names a test that is gone: ${name}`); }
    }
    process.exit(red ? 1 : 0);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
