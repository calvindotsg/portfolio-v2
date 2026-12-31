#!/usr/bin/env node
/**
 * WHAT ONLY A BROWSER CAN SEE, on the built pages in dist/. The vitest suite reads the markup and the
 * sheet, and each of these leaves both of them looking right:
 *
 *   chart     a figure with no bar, or a bar nobody can see: no size, or no colour against what is behind it
 *   width     a bar drawn at another length than its figure, or in a row that does not fill its place
 *   focus     a control the keyboard cannot reach, or reaches with no outline round it
 *   sideways  a page a phone scrolls sideways, at 390 px, and at 320 px with the text at 200 %
 *   order     a block of a page hidden on a phone, or in another order than the one he signed
 *   rows      a row that moves from under the press that opened it
 *   print     a printed page that leaves out what is closed
 *   print bars  a printed page whose bars were still waiting to be seen, so they print as empty room
 *   current   a page that shows an old theme after Back or a change of the system's
 *   script off a button drawn that only a script can answer
 *   scheme    a browser not told which theme the page is in
 *   count     a card row's count a screen reader does not hear, or hears when nothing changed
 *   tap ring  a focus ring left by a finger's tap, or none for the keys that follow
 *   swipe     one swipe that runs through a row of cards
 *   month link  a link to a month that leaves it closed, on arrival or on a page already open
 *
 * node scripts/gate/browser.mjs          check every page
 * node scripts/gate/browser.mjs --prove  also break the home page and the training page on purpose, in every
 *                                        way BREAKS lists, and fail unless the check it is under catches it
 *
 * A closed month hides its weeks, its events and their links, so every check but one opens them all; a phone
 * shows one sport at a time, so the bars are read once for each sport.
 *
 * The last line is "N passed, 0 failed", which is what ./gate requires. Node built-ins only. The browser
 * is A11Y_CHROME, or on a Mac the newest Playwright headless shell, as for the accessibility row.
 */
import {spawn} from "node:child_process";
import {existsSync, mkdtempSync, readdirSync, readFileSync, rmSync} from "node:fs";
import {createServer} from "node:http";
import {homedir, tmpdir} from "node:os";
import {extname, join} from "node:path";
import process from "node:process";
import {fileURLToPath} from "node:url";

const DIST = "dist";
const PHONE = 390;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

function findBrowser() {
    if (process.env.A11Y_CHROME) return process.env.A11Y_CHROME;
    const cache = join(homedir(), "Library", "Caches", "ms-playwright");
    if (!existsSync(cache)) return undefined;
    return readdirSync(cache).filter((d) => d.startsWith("chromium_headless_shell")).sort().reverse()
        .flatMap((d) => readdirSync(join(cache, d)).map((sub) => join(cache, d, sub, "chrome-headless-shell")))
        .find((p) => existsSync(p));
}

const TYPES = {".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".webp": "image/webp", ".avif": "image/avif", ".png": "image/png"};
const serve = () => new Promise((done) => {
    const server = createServer((request, response) => {
        const path = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
        const file = join(DIST, path.endsWith("/") ? `${path}index.html` : path);
        if (path.split("/").includes("..") || !existsSync(file)) return response.writeHead(404).end();
        response.writeHead(200, {"content-type": TYPES[extname(file)] ?? "application/octet-stream"}).end(readFileSync(file));
    });
    server.listen(0, "127.0.0.1", () => done({server, at: `http://127.0.0.1:${server.address().port}`}));
});

async function open(path) {
    const profile = mkdtempSync(join(tmpdir(), "browser-check-"));
    const child = spawn(path, ["--headless", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "about:blank"], {stdio: "ignore"});
    const portFile = join(profile, "DevToolsActivePort");
    for (let i = 0; i < 200 && !existsSync(portFile); i++) await sleep(100);
    if (!existsSync(portFile)) {
        child.kill("SIGKILL");
        throw new Error("the browser did not open a debugging port");
    }
    await sleep(100);
    const port = readFileSync(portFile, "utf8").split("\n")[0];
    const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page");
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((done, fail) => { socket.addEventListener("open", done); socket.addEventListener("error", fail); });
    const waiting = new Map();
    let last = 0;
    socket.addEventListener("message", (event) => {
        const message = JSON.parse(event.data);
        if (!waiting.has(message.id)) return;
        waiting.get(message.id)(message);
        waiting.delete(message.id);
    });
    const send = (method, params = {}) => new Promise((done, fail) => {
        const id = ++last;
        const timer = setTimeout(() => fail(new Error(`${method} did not answer in 2 minutes`)), 120_000);
        waiting.set(id, (message) => { clearTimeout(timer); done(message); });
        socket.send(JSON.stringify({id, method, params}));
    });
    const run = async (expression) => {
        const {result} = await send("Runtime.evaluate", {expression, returnByValue: true, awaitPromise: true});
        if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
        return result.result.value;
    };
    await send("Page.enable");
    // Asked politely, this browser has stayed alive for minutes on a loaded Mac, so it is ended outright.
    const close = async () => {
        const gone = new Promise((done) => child.once("exit", done));
        socket.close();
        child.kill("SIGKILL");
        await gone;
        rmSync(profile, {recursive: true, force: true, maxRetries: 5, retryDelay: 100});
    };
    return {send, run, close};
}

/** Load a page at a width, in a theme, with a stylesheet added to it. Motion is off, so nothing is read half way. */
async function show(browser, url, {width, theme = "light", text = "", lists = false, sport = "", css = "", js = ""}) {
    await browser.send("Emulation.setDeviceMetricsOverride", {width, height: 900, deviceScaleFactor: 1, mobile: width < 600});
    await browser.send("Emulation.setEmulatedMedia", {features: [{name: "prefers-color-scheme", value: theme}, {name: "prefers-reduced-motion", value: "reduce"}]});
    await browser.send("Page.navigate", {url: "about:blank"});
    await browser.send("Page.navigate", {url});
    for (let i = 0; ; i++) {
        const state = await browser.run("document.readyState + ' ' + location.href").catch(() => "");
        if (state === `complete ${url}`) break;
        if (i > 200) throw new Error(`${url} did not finish loading in 20 s`);
        await sleep(100);
    }
    await browser.run(`(async () => {
        document.documentElement.style.fontSize = ${JSON.stringify(text)};
        const sheet = document.createElement("style"); sheet.dataset.added = ""; sheet.textContent = ${JSON.stringify(css)}; document.head.append(sheet);
        if (${lists}) for (const e of document.querySelectorAll("details")) e.open = true;
        const pick = document.getElementById(${JSON.stringify(`sport-${sport}`)}); if (pick) pick.checked = true;
        ${js}
        await document.fonts.ready;
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    })()`);
}

// ── inside the page ──────────────────────────────────────────────────────────────────────────

const PAGE_TOOLS = `
    const box = (e) => e.getBoundingClientRect();
    const seen = (e) => e.checkVisibility() && box(e).height > 0;
    const paint = document.createElement("canvas").getContext("2d", {willReadFrequently: true});
    const rgba = (colour) => { paint.clearRect(0, 0, 1, 1); paint.fillStyle = "#000"; paint.fillStyle = colour; paint.fillRect(0, 0, 1, 1); const d = paint.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
    const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3]));
    const ground = (e) => { const layers = []; for (let x = e; x; x = x.parentElement) { const c = rgba(getComputedStyle(x).backgroundColor); c[3] *= Number(getComputedStyle(x).opacity); layers.unshift(c); } return layers.reduce((under, c) => over(c, under), [255, 255, 255]); };
    const light = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    const name = (e) => { const near = e.closest("[id]"); return (e.className || e.tagName) + (near ? " in #" + near.id : "") + " " + (e.getAttribute("style") || ""); };
    const first = (faults) => faults.slice(0, 3).concat(faults.length > 3 ? ["and " + (faults.length - 3) + " more"] : []);`;

/** Bars whose drawn length is a figure, the channel each is measured against, and the figure's own element. */
const FILLS = '[[".channel .fill", ".channel"], [".goal .done", ".goal"]]';
const FIGURES = '[[".cell .value", (e) => e.closest(".cell"), ".fill.some"], [".total > .figure", (e) => e.closest(".total:has(.goal)"), ".done"], [".so-far-figure b", (e) => e.closest(".so-far-head").parentElement, ".done"]]';

const chart = `(() => { ${PAGE_TOOLS}
    const faults = []; let bars = 0;
    const look = (e, behind, need) => {
        bars++;
        const r = box(e), ratio = contrast(ground(e), ground(behind));
        if (r.width < 0.5 || r.height < 2) faults.push(name(e) + " is " + r.width.toFixed(1) + " by " + r.height.toFixed(1) + " px");
        else if (ratio < need) faults.push(name(e) + " is " + ratio.toFixed(2) + ":1 on its ground, needs " + need + ":1");
    };
    for (const [fill, channel] of ${FILLS}) for (const e of document.querySelectorAll(fill)) {
        // a month's or week's fill is there with nothing done too, and only .some has a figure
        if (e.matches(".fill:not(.some)") || !seen(e.closest(channel))) continue;
        const row = e.closest(channel);
        look(e, row.parentElement, 3);
        // the grey it is laid over: the part still to do has its own piece in a goal's row
        const grey = contrast(ground(e), ground(row.querySelector(".room") ?? row));
        if (grey < 1.5) faults.push(name(e) + " is " + grey.toFixed(2) + ":1 on its channel, needs 1.5:1");
    }
    for (const [figure, rowOf, fill] of ${FIGURES}) for (const e of document.querySelectorAll(figure)) {
        const row = rowOf(e), km = parseFloat((e.textContent.match(/\\d[\\d,.]*/)?.[0] ?? "0").replaceAll(",", ""));
        if (row && seen(row) && km > 0 && !row.querySelector(fill)) faults.push(name(e) + " says " + km + " and has no bar");
    }
    // the home page's 52 weeks: each bar is its cell's own ::before, as tall as the cell's --h says
    for (const e of document.querySelectorAll(".cols .up, .cols .dn")) {
        const c = getComputedStyle(e, "::before"), stated = parseFloat(getComputedStyle(e).getPropertyValue("--h"));
        if (!(stated > 0)) continue;
        bars++;
        const tall = parseFloat(c.height), ratio = contrast(over(rgba(c.backgroundColor), ground(e)), ground(e));
        if (c.content === "none" || !(tall > 0) || /^matrix\\(1, 0, 0, 0,/.test(c.transform)) faults.push("a week's bar is not drawn, " + e.className + " " + stated);
        else if (ratio < 3) faults.push("a week's bar is " + ratio.toFixed(2) + ":1 on its ground, needs 3:1");
    }
    if (document.querySelector(".g-year") && document.querySelectorAll(".cols .up").length < 52) faults.push("the last 52 weeks are not all there");
    const parts = [...document.querySelectorAll(".event-part")];
    if (document.querySelector(".swatch") && parts.length === 0) faults.push("the key names a stripe and no bar has one");
    for (const e of parts) if (seen(e.closest(".channel")) && getComputedStyle(e).backgroundImage === "none") faults.push(name(e) + " has no stripes");
    for (const e of document.querySelectorAll(".strip .bar")) if (seen(e.closest(".strip"))) look(e, e.parentElement, 3);
    return {count: bars, faults: first(faults)};
})()`;

const width = `(() => { ${PAGE_TOOLS}
    const faults = []; let bars = 0;
    for (const [fill, channel] of ${FILLS}) for (const e of document.querySelectorAll(fill)) {
        const row = e.closest(channel); if (!seen(row)) continue; bars++;
        const share = parseFloat(e.style.width.replace("max(2px,", "")), want = box(row).width * share / 100;
        if (Math.abs(box(e).width - want) > 2) faults.push(name(e) + " is " + box(e).width.toFixed(1) + " px, its figure is " + want.toFixed(1));
    }
    // a row of its own fills its block; a month's or week's channel runs up to its figure
    for (const row of document.querySelectorAll(".goal")) if (seen(row)) {
        // on the home page the block is the whole column, so a wrapper that shrinks with its bar is seen too
        const room = box(row.closest(".so-far") ?? row.parentElement).width;
        if (box(row).width < room - 1) faults.push(name(row) + " is " + box(row).width.toFixed(0) + " of " + room.toFixed(0) + " px");
    }
    for (const row of document.querySelectorAll(".cell .channel")) if (seen(row)) {
        const gap = box(row.parentElement.querySelector(".value")).left - box(row).right, em = parseFloat(getComputedStyle(document.documentElement).fontSize);
        if (gap > em * 1.5) faults.push(name(row) + " stops " + gap.toFixed(0) + " px short of its figure");
    }
    return {count: bars, faults: first(faults)};
})()`;

const sideways = `(() => { ${PAGE_TOOLS}
    const root = document.documentElement, past = root.scrollWidth - root.clientWidth, faults = [];
    if (past > 0) {
        const wide = [...document.querySelectorAll("body *")].filter((e) => box(e).right > root.clientWidth + 0.5);
        faults.push("the page is " + past + " px wider than the screen: " + (wide.length ? name(wide.at(-1)) : "nothing found"));
    }
    for (const e of [root, document.body]) if (/hidden|clip/.test(getComputedStyle(e).overflowX)) faults.push(e.tagName + " hides what is past its edge, so this check cannot see it");
    return {count: 1, faults};
})()`;

/**
 * Two blocks a page leaves out by rule, each with the proof, read from another part of the page than the one that is
 * gone: a year with one sport's figure has nothing to choose, and a year whose months are all ahead has no bar to head.
 */
const ABSENT = `{
    ".sports": () => document.querySelectorAll(".total > .figure").length === 1,
    ".columns": () => document.querySelector(".month") && !document.querySelector(".month > summary:not(.ahead)"),
}`;
/** The blocks of each page from the top of a phone, as signed. A "?" marks one that not every page has. */
const ORDER = {
    home: [".g-who", ".g-year", ".g-ev", ".home-below"],
    training: [".page-head", "h1", ".year-nav", ".totals", "?.this-week", "?.up-next", ".sports", ".columns", ".month"],
};
const order = (blocks) => `(() => { ${PAGE_TOOLS}
    const faults = [], at = [], absent = ${ABSENT};
    for (const asked of ${JSON.stringify(blocks)}) {
        const s = asked.replace("?", ""), e = document.querySelector(s);
        if (e && seen(e)) at.push([s, e]);
        else if (!e && absent[s]?.()) continue;
        else if (e || s === asked) faults.push(s + (e ? " is hidden" : " is not on the page"));
    }
    for (let i = 1; i < at.length; i++) if (box(at[i][1]).top < box(at[i - 1][1]).bottom - 1) faults.push(at[i][0] + " starts above the end of " + at[i - 1][0]);
    const months = [...document.querySelectorAll(".month")].map((e) => box(e).top);
    if (months.some((top, i) => i > 0 && top < months[i - 1])) faults.push("the months are out of order");
    return {count: at.length, faults};
})()`;

/** Tab through the page. The outline may be on the control, or on the label that draws a radio. */
async function focus(browser) {
    const faults = [];
    const reached = new Set();
    await browser.run("document.activeElement?.blur(); window.scrollTo(0, 0)");
    for (let i = 0; i < 1000; i++) {
        for (const type of ["rawKeyDown", "keyUp"]) await browser.send("Input.dispatchKeyEvent", {type, key: "Tab", code: "Tab", windowsVirtualKeyCode: 9});
        const stop = await browser.run(`(() => { ${PAGE_TOOLS}
            const e = document.activeElement;
            if (!e || e === document.body) return null;
            window.stops ??= []; if (!window.stops.includes(e)) window.stops.push(e);
            const drawn = [e, ...(e.labels ?? []), ...e.querySelectorAll("*")].concat(e.matches("input") && e.parentElement ? [e.parentElement, ...e.parentElement.children] : []);
            const ringed = drawn.some((x) => { const c = getComputedStyle(x); if (!seen(x) || c.outlineStyle === "none") return false;
                // "auto" is the browser's own ring, which it draws to be seen on any ground
                // and a ring drawn inside a card stands on the card, not on the page
                const behind = ground(parseFloat(c.outlineOffset) < 0 ? x : x.parentElement);
                return c.outlineStyle === "auto" || parseFloat(c.outlineWidth) >= 2 && contrast(over(rgba(c.outlineColor), behind), behind) >= 3; });
            return {index: window.stops.indexOf(e), name: name(e), ringed};
        })()`);
        if (stop === null || reached.has(stop.index)) break;
        reached.add(stop.index);
        if (!stop.ringed) faults.push(`${stop.name} has no outline a reader can see`);
    }
    // one radio stands for its group, and one card for its deck, whose buttons move the stop (Deck.astro)
    faults.push(...await browser.run(`(() => { ${PAGE_TOOLS}
        const set = (e) => e.type === "radio" ? e.name : e.parentElement?.closest(".track");
        const sets = new Set((window.stops ?? []).map(set));
        // a deck's button at that end of its row can do nothing, so it is not drawn (Deck.astro). Nothing else may be hidden in place
        const atEnd = (e) => { const track = e.matches(".dk") && document.getElementById(e.getAttribute("aria-controls"));
            return track && (Number(e.dataset.dir) < 0 ? track.scrollLeft <= 2 : track.scrollLeft >= track.scrollWidth - track.clientWidth - 2); };
        return [...document.querySelectorAll('a[href], button, input, select, summary, [tabindex="0"]')]
            .filter((e) => seen(e) && !atEnd(e) && !e.disabled && !e.closest("[inert]") && !(window.stops ?? []).includes(e) && !(set(e) && sets.has(set(e))))
            .map((e) => name(e) + " is out of the keyboard's reach");
    })()`));
    return {count: reached.size, faults: faults.slice(0, 3).concat(faults.length > 3 ? [`and ${faults.length - 3} more`] : [])};
}

/** A link to one race on the wall of bibs that is gone comes to /training/#<race>, and must end on the race's own year. */
async function oldLinks(browser) {
    const faults = [];
    const here = await browser.run("location.origin + location.pathname");
    const races = readdirSync(join(DIST, "training"), {withFileTypes: true}).filter((d) => d.isDirectory() && /^\d{4}$/.test(d.name))
        .map((d) => [d.name, /id="(\d{4}-\d\d-\d\d-[^"]+)"/.exec(readFileSync(join(DIST, "training", d.name, "index.html"), "utf8"))?.[1]]).filter(([, id]) => id);
    for (const [year, id] of races) {
        if (await browser.run("location.origin + location.pathname") !== here) await show(browser, here, {width: PHONE});
        await browser.run(`location.hash = ${JSON.stringify(id)}`);
        let at = "";
        for (let i = 0; i < 50; i++) {
            at = await browser.run(`document.readyState === "complete" && document.getElementById(${JSON.stringify(id)}) ? "there" : location.pathname`).catch(() => "");
            if (at === "there") break;
            await sleep(100);
        }
        if (at !== "there") faults.push(`#${id} stays on ${at}, not ${year}`);
    }
    return {count: races.length, faults};
}

/** A link to a month opens it, on arrival and on a page already open: a browser opens only what holds its target. */
async function monthLinks(browser) {
    const here = await browser.run("location.origin + location.pathname");
    const id = await browser.run(`document.querySelector("details.month:not([open])[id]")?.id ?? ""`);
    if (!id) return {count: 0, faults: []};
    const faults = [];
    const isOpen = `new Promise((done) => setTimeout(() => done(document.getElementById(${JSON.stringify(id)}).open), 120))`;
    await browser.run(`location.hash = ${JSON.stringify(id)}`);
    if (!await browser.run(isOpen)) faults.push(`#${id} stays closed when the address changes`);
    await show(browser, `${here}#${id}`, {width: PHONE});
    if (!await browser.run(isOpen)) faults.push(`#${id} stays closed on arrival`);
    return {count: 1, faults};
}

// ── what a press, a restore and a printer do ─────────────────────────────────────────────────

const frames = "await new Promise((done) => setTimeout(done, 120));";
// two frames drawn: enough for a layout and the scroll that follows it, and the rows are too many to wait longer on
const drawn = "await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));";

/**
 * Press each row that opens and see that it stays where it was pressed. A page that ends before the row can stay is
 * let off: the browser has to scroll back. So is a card's day list once the card is two columns, whose foot is
 * aligned with its strip, so the list opens upward into the room there.
 */
const rows = `(async () => { ${PAGE_TOOLS}
    const faults = [], lists = [...document.querySelectorAll("details")], was = lists.map((d) => d.open);
    let count = 0;
    for (const [i, list] of lists.entries()) {
        const row = list.querySelector(":scope > summary"), card = list.closest(".patch");
        if (!seen(row) || (card && getComputedStyle(card).display === "grid")) continue;
        lists.forEach((d, k) => d.open = was[k]);
        row.scrollIntoView({block: "center", behavior: "instant"});
        ${drawn}
        const before = box(row).top;
        row.click();
        ${drawn}
        count++;
        const moved = box(row).top - before;
        const atEnd = moved > 0 && scrollY >= document.documentElement.scrollHeight - innerHeight - 1;
        if (Math.abs(moved) > 2 && !atEnd) faults.push("row " + i + " (" + row.textContent.trim().slice(0, 24).replace(/\\s+/g, " ") + ") moved " + Math.round(moved) + " px");
    }
    lists.forEach((d, k) => d.open = was[k]);
    return {count, faults: first(faults)};
})()`;

/** A printed page holds what is closed. */
async function print(browser) {
    await browser.send("Emulation.setEmulatedMedia", {media: "print"});
    try {
        return await browser.run(`(async () => { ${PAGE_TOOLS}
            ${frames}
            const faults = []; let count = 0;
            for (const list of document.querySelectorAll("details")) for (const part of list.children) {
                if (part.tagName === "SUMMARY" || getComputedStyle(part).display === "none") continue;
                count++;
                if (!part.checkVisibility() || box(part).height === 0) faults.push(name(list) + " prints closed");
            }
            return {count, faults: first(faults)};
        })()`);
    } finally {
        await browser.send("Emulation.setEmulatedMedia", {media: ""});
    }
}

/** Bars that draw in when first seen are there on a page printed before that. */
async function printBars(browser) {
    const url = await browser.run("location.href");
    // the reload drops the sheet `show` added, which is how a fault is put on this check
    const added = await browser.run("document.querySelector('style[data-added]').textContent");
    // a window too short to show them, with motion allowed: the draw-in is armed and never starts
    await browser.send("Emulation.setDeviceMetricsOverride", {width: PHONE, height: 200, deviceScaleFactor: 1, mobile: true});
    await browser.send("Emulation.setEmulatedMedia", {features: [{name: "prefers-reduced-motion", value: "no-preference"}]});
    try {
        await browser.send("Page.reload");
        await sleep(300);
        for (let i = 0; i < 100 && await browser.run("document.readyState + ' ' + location.href").catch(() => "") !== `complete ${url}`; i++) await sleep(100);
        const flat = `(() => {
            const bars = [...document.querySelectorAll(".cols .up, .cols .dn")].filter((e) => parseFloat(getComputedStyle(e).getPropertyValue("--h")) > 0).map((e) => [e, "::before"])
                .concat([...document.querySelectorAll(".strip .bar")].map((e) => [e, null]));
            return [bars.length, bars.filter(([e, part]) => /^matrix\\(1, 0, 0, 0,/.test(getComputedStyle(e, part).transform)).length];
        })()`;
        await browser.run(`{ const sheet = document.createElement("style"); sheet.textContent = ${JSON.stringify(added)}; document.head.append(sheet); }`);
        const [, waiting] = await browser.run(flat);
        await browser.send("Emulation.setEmulatedMedia", {media: "print", features: [{name: "prefers-reduced-motion", value: "no-preference"}]});
        const [bars, missing] = await browser.run(flat);
        const faults = missing > 0 ? [`${missing} of ${bars} bars print flat`] : [];
        if (waiting === 0) faults.push("no bar was waiting to draw in, so this proves nothing");
        return {count: bars, faults};
    } finally {
        await browser.send("Emulation.setEmulatedMedia", {media: ""});
    }
}

/**
 * A page shows the reader's theme as it is now: the system's, or what this tab pressed. This browser has the
 * back/forward cache switched off by its host, so the restore is sent to the page as its event.
 */
async function current(browser) {
    const faults = [];
    const read = `JSON.stringify([document.documentElement.dataset.theme, document.getElementById("theme-toggle").getAttribute("aria-pressed")])`;
    const expect = async (when, theme) => {
        await sleep(300);
        const got = await browser.run(read);
        const want = JSON.stringify([theme, String(theme === "dark")]);
        if (got !== want) faults.push(`${when} it shows ${got}, not ${want}`);
    };
    const system = (theme) => browser.send("Emulation.setEmulatedMedia", {features: [{name: "prefers-color-scheme", value: theme}, {name: "prefers-reduced-motion", value: "reduce"}]});
    try {
        // what another page of this tab left behind, and then Back to this one
        await browser.run(`sessionStorage.setItem("theme", "dark"); window.dispatchEvent(new PageTransitionEvent("pageshow", {persisted: true}))`);
        await expect("restored by Back", "dark");
        await browser.run("sessionStorage.clear()");
        await system("dark");
        await expect("after the system turned dark", "dark");
        await system("light");
        await expect("after the system turned light", "light");
        await browser.run(`document.getElementById("theme-toggle").click()`);
        await system("dark");
        await system("light");
        await expect("pressed, then the system changed twice", "dark");
    } finally {
        await browser.run("sessionStorage.clear()");
    }
    return {count: 1, faults};
}

/** With script off, no button that only a script can answer is drawn. */
async function scriptOff(browser) {
    const url = await browser.run("location.href");
    // the reload drops the sheet `show` added, which is how a fault is put on this check
    const added = await browser.run("document.querySelector('style[data-added]').textContent");
    await browser.send("Emulation.setScriptExecutionDisabled", {value: true});
    try {
        await browser.send("Page.reload");
        await sleep(300);
        for (let i = 0; i < 100 && await browser.run("document.readyState + ' ' + location.href").catch(() => "") !== `complete ${url}`; i++) await sleep(100);
        await browser.run(`{ const sheet = document.createElement("style"); sheet.textContent = ${JSON.stringify(added)}; document.head.append(sheet); }`);
        return await browser.run(`(() => { ${PAGE_TOOLS}
            const all = [...document.querySelectorAll("button:not(form button, [popovertarget], [command])")];
            const faults = all.filter((e) => e.checkVisibility({visibilityProperty: true})).map((e) => name(e) + " is drawn and does nothing");
            return {count: all.length, faults: first(faults)};
        })()`);
    } finally {
        await browser.send("Emulation.setScriptExecutionDisabled", {value: false});
    }
}

/** The page tells the browser which theme it is in, so scrollbars and native parts match. */
const scheme = `(() => {
    const theme = document.documentElement.dataset.theme, told = getComputedStyle(document.documentElement).colorScheme;
    return {count: 1, faults: told === theme ? [] : ["color-scheme is " + told + " on the " + theme + " page"]};
})()`;

/** A card row's count is heard when it changes, and says nothing as the page loads. */
const count = `(async () => {
    const faults = [], tracks = [...document.querySelectorAll(".deck .track")];
    for (const track of tracks) {
        const at = track.closest(".deck").querySelector(".place");
        // one card has no buttons and no count: a single booked race is a valid page
        if (!at) {
            if (track.children.length > 1) faults.push("a row of " + track.children.length + " cards has no count");
            continue;
        }
        if (at.closest("[aria-hidden]")) faults.push("the count is hidden from a screen reader");
        if (at.getAttribute("aria-live") !== "polite" || at.getAttribute("aria-atomic") !== "true") faults.push("the count is not a polite live region read whole");
        let writes = 0;
        const watch = new MutationObserver((seen) => writes += seen.length);
        watch.observe(at, {childList: true, characterData: true, subtree: true});
        // the row settles again, as it does on a load or a resize, with the same card on show
        track.dispatchEvent(new Event("scroll"));
        await new Promise((done) => setTimeout(done, 300));
        if (writes > 0) faults.push("the count is written again though it did not change");
        const was = at.textContent;
        at.closest(".deck").querySelector('.dk[data-dir="1"]').click();
        await new Promise((done) => setTimeout(done, 500));
        if (at.textContent === was) faults.push("Next did not change the count");
        watch.disconnect();
    }
    return {count: tracks.length, faults: [...new Set(faults)]};
})()`;

/** Run `what` with a finger in place of the mouse. */
async function withFinger(browser, what) {
    await browser.send("Emulation.setTouchEmulationEnabled", {enabled: true});
    try {
        return await what();
    } finally {
        await browser.send("Emulation.setTouchEmulationEnabled", {enabled: false});
    }
}

/** A finger's tap picks a week and leaves no ring round it; the keys then draw one. */
const tapRing = (browser) => withFinger(browser, async () => {
    const faults = [];
    const ring = () => browser.run(`(() => { const l = document.activeElement?.labels?.[0]; return !!l && getComputedStyle(l).outlineStyle !== "none"; })()`);
    for (const week of [20, 30]) {
        const at = await browser.run(`(async () => {
            const l = document.querySelectorAll(".scrub .cols label.c")[${week}];
            l.scrollIntoView({block: "center", behavior: "instant"});
            ${frames}
            const r = l.getBoundingClientRect();
            return {x: r.x + r.width / 2, y: r.y + r.height / 2};
        })()`);
        await browser.send("Input.dispatchTouchEvent", {type: "touchStart", touchPoints: [at]});
        await browser.send("Input.dispatchTouchEvent", {type: "touchEnd", touchPoints: []});
        await sleep(400);
        if (!await browser.run("document.activeElement?.matches('.scrub input')")) faults.push(`a tap on week ${week} picked nothing`);
        if (await ring()) faults.push(`a tap on week ${week} leaves a ring round it`);
    }
    for (const type of ["rawKeyDown", "keyUp"]) await browser.send("Input.dispatchKeyEvent", {type, key: "ArrowLeft", code: "ArrowLeft", windowsVirtualKeyCode: 37});
    await sleep(300);
    if (!await ring()) faults.push("an arrow key after a tap draws no ring");
    return {count: 2, faults};
});

/**
 * A scroll thrown far past the next card stops there, so one swipe moves a row one card. The throw is a relative
 * scroll, which snaps as a swipe's fling does: a gesture made up by the browser moves nothing on Linux.
 */
const swipe = `(async () => {
    const faults = [], tracks = [...document.querySelectorAll(".deck .track")];
    for (const [i, track] of tracks.entries()) {
        track.scrollIntoView({block: "center", behavior: "instant"});
        track.scrollBy({left: track.clientWidth * 2.6, behavior: "instant"});
        await new Promise((done) => setTimeout(done, 500));
        const step = track.firstElementChild.getBoundingClientRect().width + parseFloat(getComputedStyle(track).columnGap);
        const card = 1 + Math.round(track.scrollLeft / step), cards = track.children.length;
        // a row of one card has nowhere to go
        if (card !== Math.min(2, cards)) faults.push("one long scroll takes row " + (i + 1) + " from card 1 to card " + card + " of " + cards);
    }
    return {count: tracks.length, faults};
})()`;

// ── the run ──────────────────────────────────────────────────────────────────────────────────

const kindOf = (path) => path === "/" ? "home" : path.startsWith("/training/") ? "training" : undefined;
const SPORTS = ["ride", "run", "swim"].map((sport) => ({width: PHONE, lists: true, sport}));
const CHECKS = {
    chart: {views: [{width: 1280, lists: true}, {width: PHONE, theme: "dark", lists: true, sport: "ride"}, ...SPORTS.slice(1)], ask: (b) => b.run(chart), only: kindOf},
    width: {views: [{width: 1280, lists: true}, ...SPORTS], ask: (b) => b.run(width), only: kindOf},
    focus: {views: [{width: PHONE, lists: true}, {width: 1280, theme: "dark"}], ask: focus, only: () => true},
    // each sport in turn: a phone draws one, and which one a page opens on changes with the calendar
    sideways: {views: SPORTS.flatMap((view) => [view, {...view, width: 320, text: "200%"}]), ask: (b) => b.run(sideways), only: () => true},
    "old links": {views: [{width: PHONE}], ask: oldLinks, only: (path) => path === "/training/"},
    "month link": {views: [{width: PHONE}], ask: monthLinks, only: (path) => kindOf(path) === "training"},
    order: {views: [{width: PHONE}], ask: (b, path) => b.run(order(ORDER[kindOf(path)])), only: kindOf},
    rows: {views: [{width: PHONE}, {width: 1280}], ask: (b) => b.run(rows), only: (path) => kindOf(path) === "training"},
    print: {views: [{width: 1280}], ask: print, only: (path) => path === "/training/"},
    "print bars": {views: [{width: PHONE}], ask: printBars, only: (path) => path === "/" || path === "/design/"},
    current: {views: [{width: PHONE}], ask: current, only: (path) => path === "/" || path === "/training/"},
    "script off": {views: [{width: PHONE}], ask: scriptOff, only: () => true},
    scheme: {views: [{width: 1280}, {width: PHONE, theme: "dark"}], ask: (b) => b.run(scheme), only: () => true},
    count: {views: [{width: PHONE}], ask: (b) => b.run(count), only: (path) => path === "/"},
    "tap ring": {views: [{width: PHONE}], ask: tapRing, only: (path) => path === "/"},
    swipe: {views: [{width: PHONE}], ask: (b) => b.run(swipe), only: (path) => path === "/"},
};

/**
 * Each check's own faults, put on a good page. `on` keeps one to the page that has its subject. `needs` names a subject
 * that comes and goes: on 1 January this year has no bar yet, so the fault is put on the newest page that has one.
 */
const BARS = ".fill, .done";
const DRAWN = ".fill.some, .done";
const BREAKS = {
    chart: [
        {what: "bars with no colour", needs: DRAWN, css: `${BARS}, .strip .bar { background-color: transparent !important; }`},
        {what: "bars in their channel's grey", needs: DRAWN, css: `:root { --track: #888 !important; } ${BARS} { background-color: #888 !important; }`},
        {what: "bars gone from the page", needs: DRAWN, js: `for (const e of document.querySelectorAll("${BARS}")) e.remove();`},
        {what: "the 52 weeks' bars flat", css: ".cols .up::before, .cols .dn::before { transform: scaleY(0) !important; }", on: "/"},
        {what: "stripes gone", needs: ".event-part", css: ".event-part { background: none !important; }", on: "/training/"},
    ],
    width: [
        {what: "half-width bars", css: ".goal { flex: 0 0 50% !important; width: 50% !important; } .channel { max-width: 50% !important; }"},
        {what: "a home bar's wrapper at half", css: ".so-far-bar { width: 50% !important; }", on: "/"},
    ],
    focus: [
        {what: "no outline", css: "* { outline: none !important; }"},
        {what: "nothing to Tab to", js: 'for (const e of document.querySelectorAll("a, button, input, summary, [tabindex]")) e.tabIndex = -1;'},
        {what: "a link hidden in place", js: 'document.querySelector("main a[href]").style.visibility = "hidden";'},
        {what: "both buttons of a deck hidden", css: ".dk { visibility: hidden !important; }", on: "/"},
    ],
    sideways: [
        {what: "wide blocks", css: "main > * { min-width: 420px !important; }"},
        {what: "wide week lists", css: ".weeks { min-width: 900px !important; }", on: "/training/"},
    ],
    "old links": [{what: "a page that does not pass the link on", js: 'for (const e of document.querySelectorAll(".year-item")) e.removeAttribute("href");', on: "/training/"}],
    "month link": [{what: "a month that will not open", js: 'for (const d of document.querySelectorAll("details.month")) new MutationObserver(() => d.open = false).observe(d, {attributeFilter: ["open"]});', on: "/training/"}],
    order: [
        {what: "blocks moved", css: ".g-ev, .months { order: -1 !important; } .home-top { display: flex !important; flex-direction: column; }"},
        {what: "blocks hidden", css: ".totals, .sports, .up-next, .months, .g-year { display: none !important; }"},
        {what: "the column heads gone with their bars", js: 'for (const e of document.querySelectorAll(".columns, .cell")) e.remove();', on: "/training/"},
        {what: "the sport switch gone", js: 'document.querySelector(".sports").remove(); document.querySelector(".months").classList.add("solo");', on: "/training/"},
    ],
    // anchoring off on the root alone leaves it working on every out-of-flow box, which is how the rows moved
    // and only a page long enough to scroll shows it: a finished year, since this year's is short in January
    rows: [{what: "anchoring left on", css: "*, ::before, ::after { overflow-anchor: auto !important; } html { overflow-anchor: none !important; }", on: "/training/2026/"}],
    print: [{what: "closed rows left closed", css: "@media print { details:not([open])::details-content { content-visibility: hidden !important; display: none !important; } }", on: "/training/"}],
    "print bars": [{what: "the 52 weeks flat in print", css: "@media print { .cols .up::before, .cols .dn::before { transform: scaleY(0) !important; } }", on: "/"}],
    current: [{what: "a page that keeps its old theme", js: 'window.addEventListener("pageshow", () => document.documentElement.dataset.theme = "light");'}],
    "script off": [{what: "the theme button drawn", css: ".theme-toggle { visibility: visible !important; }"}],
    scheme: [{what: "no color-scheme", css: "html { color-scheme: normal !important; }"}],
    count: [{what: "a silent count", js: 'for (const e of document.querySelectorAll(".place")) e.setAttribute("aria-hidden", "true");', on: "/"}],
    "tap ring": [{what: "a ring on any focus", css: ".scrub input:focus + .c { outline: 2px solid red !important; }", on: "/"}],
    swipe: [{what: "rows a swipe runs through", css: ".track > * { scroll-snap-stop: normal !important; }", on: "/"}],
};

async function main() {
    const pages = readdirSync(DIST, {recursive: true, encoding: "utf8"}).filter((f) => f.endsWith(".html")).sort()
        .map((f) => `/${f.replace(/index\.html$/, "")}`);
    const browserPath = findBrowser();
    if (!browserPath || !existsSync(browserPath)) {
        console.log("browser: no Chromium found; set A11Y_CHROME");
        process.exit(2);
    }
    const {server, at} = await serve();
    const words = ({width: w, theme = "light", text}) => `${w} px ${theme}${text ? `, text ${text}` : ""}`;
    let passed = 0;
    const failed = [];
    // Three browsers take the checks from one list, so the hosted job stays inside its five minutes. Each has its own
    // profile, so a theme one stores is not another's. A check's lines are printed together, when it is done.
    const queue = Object.entries(CHECKS);
    const worker = async (browser) => {
        for (let next; (next = queue.shift());) {
            const [id, {views, ask, only}] = next;
            const lines = [];
            let looked = 0;
            for (const path of pages.filter(only)) for (const view of views) {
                await show(browser, at + path, view);
                const {count, faults} = await ask(browser, path);
                looked += count;
                if (faults.length === 0) passed++;
                else failed.push(`${id} ${path} at ${words(view)}: ${faults.join("; ")}`);
            }
            if (looked === 0) failed.push(`${id} looked at nothing, so it proves nothing`);
            lines.push(`${id}: ${looked} looked at`);
            for (const {what, on, needs, ...broken} of process.argv.includes("--prove") ? BREAKS[id] : []) {
                const asked = on ? [on] : ["/", "/training/"];
                const has = async (path) => { await show(browser, at + path, views[0]); return browser.run(`!!document.querySelector(${JSON.stringify(needs)})`); };
                const put = [];
                for (const path of asked) if (!needs || await has(path)) put.push(path);
                for (const path of pages.filter(only).reverse()) if (put.length < asked.length && !put.includes(path) && await has(path)) put.push(path);
                if (put.length === 0) failed.push(`${id} has no page to put ${what} on`);
                for (const path of put) {
                    await show(browser, at + path, {...views[0], ...broken});
                    const {faults} = await ask(browser, path);
                    if (faults.length > 0) { passed++; lines.push(`  ${what}, caught on ${path}: ${faults[0]}`); }
                    else failed.push(`${id} did not notice ${what} on ${path}`);
                }
            }
            console.log(lines.join("\n"));
        }
    };
    const browsers = await Promise.all([1, 2, 3].map(() => open(browserPath)));
    try {
        await Promise.all(browsers.map(worker));
    } finally {
        await Promise.all(browsers.map((browser) => browser.close()));
        server.close();
    }
    for (const line of failed) console.log(`FAIL ${line}`);
    console.log(`${passed} passed, ${failed.length} failed`);
    process.exit(failed.length === 0 ? 0 : 1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
