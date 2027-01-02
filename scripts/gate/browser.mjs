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
 *   script off a button drawn that only a script can answer, or a patch left closed
 *   scheme    a browser not told which theme the page is in
 *   count     a card row's count a screen reader does not hear, or hears when nothing changed
 *   tap ring  a focus ring left by a finger's tap, or none for the keys that follow
 *   swipe     one swipe that runs through a row of cards
 *   photo     a race photo that cuts the person it is of, lies over the row that opens its patch, has words on its faces, or is soft on a sharp screen;
 *             or, once its card is open, one with too little room to the words under it, or a second one to the row over it
 *   home photo  a finish on the home page whose photo is the wrong cut for the width, is not as tall as its card, or has a word past the card's edge
 *   cards      a card that its photo, name or facts do not open and close, or that a press inside it closes
 *   patch gap  a patch that touches its month's row, as one did behind a patch of the other sport
 *   race link  a link to a race that leaves its patch closed, on arrival or on a page already open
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
    for (const from = Date.now(); ;) {
        const state = await browser.run("document.readyState + ' ' + location.href").catch(() => "");
        if (state === `complete ${url}`) break;
        if (Date.now() - from > 20_000) throw new Error(`${url} did not finish loading in 20 s`);
        await sleep(10);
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

/** A link to one race on the wall of bibs that is gone comes to /training/#<race>, and must end on the race's own year. `first`: stop at the first fault, which is all a proof asks for. */
async function oldLinks(browser, path, first = false) {
    const faults = [];
    const here = await browser.run("location.origin + location.pathname");
    const races = readdirSync(join(DIST, "training"), {withFileTypes: true}).filter((d) => d.isDirectory() && /^\d{4}$/.test(d.name))
        .map((d) => [d.name, /id="(\d{4}-\d\d-\d\d-[^"]+)"/.exec(readFileSync(join(DIST, "training", d.name, "index.html"), "utf8"))?.[1]]).filter(([, id]) => id);
    for (const [year, id] of races) {
        if (first && faults.length > 0) break;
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

/** The same for a race: its patch opens, and stands on the screen. */
async function raceLinks(browser) {
    const here = await browser.run("location.origin + location.pathname");
    const id = await browser.run(`document.querySelector("article:has(.more)")?.id ?? ""`);
    if (!id) return {count: 0, faults: []};
    const faults = [];
    const isOpen = `new Promise((done) => setTimeout(() => { const e = document.getElementById(${JSON.stringify(id)}), r = e.getBoundingClientRect();
        done(e.querySelector(".more").open && r.height > 0 && r.top < innerHeight && r.bottom > 0); }, 200))`;
    await browser.run(`location.hash = ${JSON.stringify(id)}`);
    if (!await browser.run(isOpen)) faults.push(`#${id} stays closed when the address changes`);
    await show(browser, `${here}#${id}`, {width: PHONE});
    if (!await browser.run(isOpen)) faults.push(`#${id} stays closed on arrival`);
    return {count: 1, faults};
}

/** Every photo as it is drawn, against the box its data says must stay whole (`PatchPhoto` in patch-looks.ts). */
const photo = `(async () => { ${PAGE_TOOLS}
    const faults = [], all = [...document.querySelectorAll("img[data-whole]")];
    let looked = 0;
    for (const img of all) {
        const sport = document.querySelector("#sport-" + img.closest("[data-event]").dataset.event);
        if (sport) sport.checked = true;
        // a card with a photo for each kind of screen hides the other one
        if (!img.checkVisibility()) continue;
        looked += 1;
        img.loading = "eager";
        await img.decode();
        const [x, y, w, h] = img.dataset.whole.split(" ").map(Number);
        const style = getComputedStyle(img), r = box(img), clip = box(img.closest("article"));
        // where the whole file would lie, with the part the box cuts away counted in
        const scale = Math.max(r.width / img.naturalWidth, r.height / img.naturalHeight);
        const [wide, high] = [img.naturalWidth * scale, img.naturalHeight * scale];
        const [px, py] = style.objectPosition.split(" ").map((v) => parseFloat(v) / 100);
        const left = r.left + (r.width - wide) * px, top = r.top + (r.height - high) * py;
        const past = {left: Math.max(r.left, clip.left) - (left + x * wide), top: Math.max(r.top, clip.top) - (top + y * high),
            right: left + (x + w) * wide - Math.min(r.right, clip.right), bottom: top + (y + h) * high - Math.min(r.bottom, clip.bottom)};
        for (const [side, px] of Object.entries(past)) if (px > 1) faults.push("the photo in #" + img.closest("article").id + " cuts " + Math.round(px) + " px off its subject at the " + side);
        // the file the page asks for, and the largest there is, on a screen with two pixels to each of these
        const drawn = Math.round(wide), widest = Math.max(...img.srcset.split(",").map((s) => parseInt(s.trim().split(" ")[1], 10)));
        // an original that holds no more pixels is told in the data, and the page then asks for all it has
        const most = "small" in img.dataset && img.naturalWidth >= widest;
        if (scale > 1.02 && !most) faults.push("the photo in #" + img.closest("article").id + " asks for a file " + img.naturalWidth + " px wide and draws it " + drawn + " px wide");
        if (widest < 2 * drawn && !("small" in img.dataset)) faults.push("the photo in #" + img.closest("article").id + " is drawn " + drawn + " px wide and its largest file is " + widest + " px, soft on a sharp screen");
        // words that stand on the photo stay under the faces and the medals its box holds
        const name = img.closest(".wide") && img.closest("article").querySelector(".title");
        if (name && name.getBoundingClientRect().top < top + (y + h) * high - 1) faults.push("the words in #" + img.closest("article").id + " stand on its subject by " + Math.round(top + (y + h) * high - name.getBoundingClientRect().top) + " px");
        // the row that opens and closes the patch, where the photo would take the press
        const more = img.closest("article").querySelector("details");
        if (!more) continue;
        const row = more.querySelector("summary"), was = more.open;
        more.open = true;
        row.scrollIntoView({block: "center"});
        const q = row.getBoundingClientRect();
        if (!document.elementFromPoint(q.right - 4, (q.top + q.bottom) / 2)?.closest("summary")) faults.push("the photo in #" + img.closest("article").id + " lies over the row that opens it");
        // the first words behind the row: 16 px under the photo, and 20 on a screen wider than 900
        const told = document.createTreeWalker(more.querySelector(".full"), NodeFilter.SHOW_TEXT, (text) => text.data.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP).nextNode();
        const lines = document.createRange();
        lines.selectNodeContents(told);
        const room = lines.getBoundingClientRect().top - img.closest(".photo").getBoundingClientRect().bottom, least = innerWidth > 900 ? 20 : 16;
        if (room < least) faults.push("the words behind the row of #" + img.closest("article").id + " start " + room.toFixed(1) + " px under its photo");
        const second = more.querySelector(".close-at img");
        if (second) {
            const gap = second.getBoundingClientRect().top - row.getBoundingClientRect().bottom;
            if (gap < 16) faults.push("the second photo in #" + img.closest("article").id + " stands " + gap.toFixed(1) + " px under the row that opens it");
        }
        more.open = was;
    }
    return {count: looked, faults: first(faults)};
})()`;

/** The finishes on the home page: one cut each, the close one only beside a second column, and top to foot of its card. */
const homePhoto = `(async () => {
    const faults = [], cards = [...document.querySelectorAll("#latest-finish .pictured")], want = innerWidth > 896 ? "side" : "group";
    for (const card of cards) {
        const id = card.getAttribute("href").split("#")[1], shots = [...card.querySelectorAll(".shot")].filter((e) => e.checkVisibility());
        if (shots.length !== 1 || !shots[0].classList.contains(want)) { faults.push(id + " draws " + (shots.map((e) => e.className.replace("shot ", "")).join(" and ") || "no photo") + ", not its " + want + " cut"); continue; }
        const img = shots[0].querySelector("img"), c = card.getBoundingClientRect(), p = img.getBoundingClientRect();
        if (p.top - c.top > 1 || c.bottom - p.bottom > 1 || c.right - p.right > 1) faults.push("the photo of " + id + " is " + Math.round(p.height) + " px high on a card of " + Math.round(c.height));
        // a whole picture in a box less high than it is shrinks, and the card's black shows at its sides
        if (getComputedStyle(img).objectFit === "contain" && p.height * img.getAttribute("width") / img.getAttribute("height") < c.width - 1) faults.push("the photo of " + id + " is narrower than its card");
        const words = document.createRange();
        words.selectNodeContents(card.querySelector(".words"));
        for (const r of words.getClientRects()) if (r.width > 2 && (r.right > c.right + 1 || r.bottom > c.bottom + 1 || (innerWidth > 896 && r.right > p.left + 1))) { faults.push("words of " + id + " run past their place"); break; }
    }
    if (new Set(cards.map((e) => Math.round(e.getBoundingClientRect().height))).size > 1) faults.push("the cards of one row have different heights");
    return {count: cards.length, faults: faults.length > 4 ? [...faults.slice(0, 4), "and " + (faults.length - 4) + " more"] : faults};
})()`;

/** How far each patch stands off the month's row over it. The patch before it can be hidden: a phone shows one sport. */
const patchGap = `(() => {
    const faults = [], seen = [...document.querySelectorAll(".months > *")].filter((e) => e.getClientRects().length);
    const after = seen.map((e, i) => [seen[i - 1], e]).filter(([row, e]) => e.matches(".patch") && row?.matches(".month"));
    for (const [row, e] of after) {
        const gap = e.getBoundingClientRect().top - row.getBoundingClientRect().bottom;
        if (gap < 12) faults.push("#" + e.id + " stands " + Math.round(gap) + " px off its month");
    }
    return {count: after.length, faults};
})()`;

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
 * let off: the browser has to scroll back.
 */
const rows = `(async () => { ${PAGE_TOOLS}
    const faults = [], lists = [...document.querySelectorAll("details")], was = lists.map((d) => d.open);
    let count = 0;
    for (const [i, list] of lists.entries()) {
        const row = list.querySelector(":scope > summary");
        if (!seen(row)) continue;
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

/**
 * EVERY CARD OPENS AND CLOSES FROM ITS TOP: a real press on its photo, its name, its facts and its row, a finger's on a
 * phone, and Enter and Space on the row. It stays where it was pressed. A press in the opened part closes nothing, a drag
 * over the name selects it and no more, and the row at a phone's foot closes the card and shows its top again. A press
 * that moves 12 px on its way is a press: a thumb rolls. A mouse's is stamped 200 ms long, so a Mac drags what is selected
 * as Linux and Windows do at once. `first`: stop after the first card with a fault, which is all a
 * proof asks for.
 */
async function cards(browser, first = false) {
    const faults = [];
    const phone = await browser.run(`innerWidth <= ${PHONE}`);
    const pick = (i, part = "") => `const card = [...document.querySelectorAll("[data-event]:has(> .more)")].filter((e) => e.checkVisibility())[${i}], more = card.querySelector(".more"), row = more.querySelector("summary"), part = ${JSON.stringify(part)};`;
    const all = await browser.run('[...document.querySelectorAll("[data-event]:has(> .more)")].filter((e) => e.checkVisibility()).length');
    const state = (i) => browser.run(`(() => { ${pick(i)} return {id: card.id, open: more.open, top: card.getBoundingClientRect().top, onRow: document.activeElement === row, words: getSelection().toString()}; })()`);
    // the middle of a part's first line, on the screen; nothing where the card has no such part
    const spot = (i, part, still = false) => browser.run(`(async () => { ${pick(i, part)}
        const el = [...card.querySelectorAll(part)].find((e) => e.checkVisibility());
        if (!el) return null;
        if (!${still}) { el.scrollIntoView({block: "center", behavior: "instant"}); ${drawn} }
        const text = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, (n) => n.data.trim() && !n.parentElement.closest(".sr-only") ? 1 : 3).nextNode();
        const range = document.createRange();
        if (text) range.selectNodeContents(text);
        const r = text ? range.getClientRects()[0] : el.getBoundingClientRect();
        return {x: r.x + r.width / 2, y: r.y + r.height / (text ? 2 : 3), left: r.left, right: r.right};
    })()`);
    const mouse = (type, x, y, buttons = 1, late = 0) => browser.send("Input.dispatchMouseEvent", {type, x, y, button: "left", buttons, clickCount: 1, timestamp: Date.now() / 1000 + late});
    const press = async ({x, y}, drift = 0) => {
        if (phone) {
            await browser.run('window.tapped = new Promise((done) => addEventListener("click", () => done(), {capture: true, once: true})); undefined');
            await browser.send("Input.dispatchTouchEvent", {type: "touchStart", touchPoints: [{x, y}]});
            if (drift) await browser.send("Input.dispatchTouchEvent", {type: "touchMove", touchPoints: [{x: x + drift, y}]});
            await browser.send("Input.dispatchTouchEvent", {type: "touchEnd", touchPoints: []});
            // the click follows the finger a moment later, and a tap that makes none gets 60 ms
            await browser.run("Promise.race([window.tapped, new Promise((done) => setTimeout(done, 60))])");
        } else {
            await mouse("mousePressed", x, y);
            for (const share of drift ? [0.5, 1] : []) await mouse("mouseMoved", x + drift * share, y, 1, 0.2);
            await mouse("mouseReleased", x + drift, y, 0, drift ? 0.2 : 0);
        }
        await browser.run(`(async () => { ${drawn} })()`);
    };
    const key = async (name) => {
        const text = {Enter: "\r", " ": " "}[name];
        await browser.send("Input.dispatchKeyEvent", {type: "keyDown", key: name, code: name === " " ? "Space" : name, text, windowsVirtualKeyCode: text.charCodeAt(0)});
        await browser.send("Input.dispatchKeyEvent", {type: "keyUp", key: name, code: name === " " ? "Space" : name, windowsVirtualKeyCode: text.charCodeAt(0)});
        await browser.run(`(async () => { ${drawn} })()`);
    };
    for (let i = 0; i < all && !(first && faults.length > 0); i++) {
        const shut = () => browser.run(`(() => { ${pick(i)} more.open = false; getSelection().removeAllRanges(); })()`);
        await shut();
        for (const part of [".photo", ".title-name, .unearned-title", ".patch-date, .unearned-meta", ".more > summary"]) {
            const at = await spot(i, part);
            if (!at) continue;
            for (const want of [true, false]) {
                const before = await state(i);
                await press(at);
                const after = await state(i);
                if (after.open !== want) faults.push(`a press on ${part} of #${after.id} leaves it ${after.open ? "open" : "closed"}`);
                // closing can end the page before the card can stay
                else if (want && Math.abs(after.top - before.top) > 2) faults.push(`#${after.id} moved ${Math.round(after.top - before.top)} px when its ${part} was pressed`);
            }
            await shut();
            for (const want of [true, false]) {
                await press(at, 12);
                const {id, open} = await state(i);
                if (open !== want) faults.push(`a press on ${part} of #${id} that moved 12 px leaves it ${open ? "open" : "closed"}`);
            }
            await shut();
        }
        // the last line of the photo too, which on a wide card lies under the row that stands on it
        const foot = await browser.run(`(async () => { ${pick(i)}
            const photo = [...card.querySelectorAll(":scope > .photo")].find((e) => e.checkVisibility());
            if (!photo) return null;
            photo.scrollIntoView({block: "end", behavior: "instant"}); scrollBy(0, 80); ${drawn}
            const r = photo.getBoundingClientRect();
            return {x: r.x + r.width / 3, y: r.bottom - 4};
        })()`);
        for (const want of foot ? [true, false] : []) {
            await press(foot);
            const {id, open} = await state(i);
            if (open !== want) faults.push(`a press on the foot of the photo of #${id} leaves it ${open ? "open" : "closed"}`);
        }
        await shut();
        // Chromium lets go of a tap up to 150 ms after it, and a row let go of while Space is down ignores the key
        if (!await browser.run(`(async () => { const from = Date.now(); while (document.querySelector(":active")) { if (Date.now() - from > 5000) return false; ${drawn} } return true; })()`)) faults.push("a press before the keys is not let go of in 5 s");
        for (const name of ["Enter", " "]) for (const want of [true, false]) {
            await browser.run(`(() => { ${pick(i)} row.focus(); })()`);
            await key(name);
            const {id, open} = await state(i);
            if (open !== want) faults.push(`${name === " " ? "Space" : name} on the row of #${id} leaves it ${open ? "open" : "closed"}`);
        }
        await browser.run(`(() => { ${pick(i)} more.open = true; })()`);
        for (const part of [".facts .source", ".strip-at .caption", ".parts-at li"]) {
            const at = await spot(i, part);
            if (!at) continue;
            await press(at);
            const {id, open} = await state(i);
            if (!open) faults.push(`a press in the opened part of #${id} (${part}) closes it`);
        }
        if (phone) {
            const at = await spot(i, ".shut");
            if (at) await press(at);
            const {id, open, top, onRow} = await state(i);
            if (!at || open) faults.push(`the row at the foot of #${id} does not close it`);
            else if (top < -1 || top > await browser.run("innerHeight")) faults.push(`#${id} closes from its foot and its top is not on the screen`);
            else if (!onRow) faults.push(`#${id} closes from its foot and the keys lose their place`);
            continue;
        }
        for (const was of [false, true]) {
            // words still selected would be dragged along, not selected again
            await browser.run(`(() => { ${pick(i)} more.open = ${was}; getSelection().removeAllRanges(); })()`);
            const {y, left, right} = await spot(i, ".title-name, .unearned-title");
            await mouse("mousePressed", left + 1, y);
            for (const share of [0.5, 0.95]) await mouse("mouseMoved", left + (right - left) * share, y);
            await mouse("mouseReleased", left + (right - left) * 0.95, y, 0);
            const {id, open, words} = await state(i);
            if (open !== was) faults.push(`a drag over the name of #${id} ${open ? "opens" : "closes"} it`);
            if (!words) faults.push(`the name of #${id} cannot be selected${was ? " while it is open" : ""}`);
            // what was selected before is no part of the next press
            const at = await spot(i, ".photo", true);
            if (at) await press(at);
            if (at && (await state(i)).open === was) faults.push(`a press on #${id} does nothing while its name is selected`);
        }
        await shut();
    }
    return {count: all, faults: faults.slice(0, 6)};
}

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
            for (const e of document.querySelectorAll(".more > .full")) if (e.closest("article").checkVisibility() && !(e.checkVisibility() && box(e).height > 0)) faults.push(name(e) + " is closed with no script");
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
    "race link": {views: [{width: PHONE}], ask: raceLinks, only: (path) => kindOf(path) === "training"},
    photo: {views: [{width: PHONE}, {width: 360}, {width: 700}, {width: 800}, {width: 1440}], ask: (b) => b.run(photo), only: (path) => kindOf(path) === "training"},
    "home photo": {views: [{width: PHONE}, {width: 360}, {width: 540}, {width: 768}, {width: 900}, {width: 1280}, {width: 1440}], ask: (b) => b.run(homePhoto), only: (path) => path === "/"},
    "patch gap": {views: [...["ride", "run", "swim"].map((sport) => ({width: PHONE, sport})), {width: 1280}], ask: (b) => b.run(patchGap), only: (path) => kindOf(path) === "training"},
    order: {views: [{width: PHONE}], ask: (b, path) => b.run(order(ORDER[kindOf(path)])), only: kindOf},
    rows: {views: [{width: PHONE}, {width: 1280}], ask: (b) => b.run(rows), only: (path) => kindOf(path) === "training"},
    cards: {views: [{width: 1280}, {width: 800}, ...["ride", "run"].map((sport) => ({width: PHONE, sport}))], ask: (b, path, first) => b.run(`innerWidth > ${PHONE}`).then((wide) => wide ? cards(b, first) : withFinger(b, () => cards(b, first))),
        only: (path) => kindOf(path) === "training"},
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
    "race link": [{what: "a patch that will not open", js: 'for (const d of document.querySelectorAll(".more")) new MutationObserver(() => d.open = false).observe(d, {attributeFilter: ["open"]});', on: "/training/2026/"}],
    photo: [
        {what: "a photo cut to the head", needs: "img[data-whole]", css: ".photo img { object-fit: cover !important; height: 40% !important; object-position: 50% 30% !important; }", on: "/training/"},
        {what: "the box moved off to one side", needs: "img[data-whole]", css: ".photo img { width: 40% !important; }", on: "/training/"},
        {what: "a photo that asks for too small a file", needs: "img[data-whole]", js: 'for (const e of document.querySelectorAll(".photo img")) e.sizes = "120px";', on: "/training/"},
        {what: "a photo with no file for a sharp screen", needs: "img[data-whole]", js: 'for (const e of document.querySelectorAll(".photo img")) e.srcset = e.srcset.split(",")[0];', on: "/training/"},
        {what: "a row that lies under the photo", needs: "img[data-whole]", css: '.photographed::before { content: ""; position: absolute; inset: 0; z-index: 3; }', on: "/training/"},
        {what: "words close under the photo", needs: "img[data-whole]", width: 1440, css: ".full { margin-top: -1rem !important; }", on: "/training/"},
        {what: "a second photo close under its row", needs: ".close-at img", css: ".full > .close-at { order: -1; margin-top: -12px !important; }", on: "/training/"},
    ],
    "home photo": [
        {what: "the close cut on a phone", css: ".side { display: block !important; } .group { display: none !important; }", on: "/"},
        {what: "the whole group beside a second column", width: 1280, css: ".group { display: block !important; } .side { display: none !important; }", on: "/"},
        {what: "both cuts at once", width: 1280, css: ".group { display: block !important; }", on: "/"},
        {what: "a photo that stops over the card's foot", css: ".shot img { height: 80% !important; }", on: "/"},
        {what: "black beside the photo", width: 540, css: ".shot img { height: 100% !important; }", on: "/"},
        {what: "words wider than their place", width: 1280, css: ".words, .words * { text-wrap: nowrap !important; }", on: "/"},
    ],
    "patch gap": [{what: "patches with no room over them", needs: '.patch[data-event="ride"]', css: ".patch { margin-top: 0 !important; }", on: "/training/"}],
    order: [
        {what: "blocks moved", css: ".g-ev, .months { order: -1 !important; } .home-top { display: flex !important; flex-direction: column; }"},
        {what: "blocks hidden", css: ".totals, .sports, .up-next, .months, .g-year { display: none !important; }"},
        {what: "the column heads gone with their bars", js: 'for (const e of document.querySelectorAll(".columns, .cell")) e.remove();', on: "/training/"},
        {what: "the sport switch gone", js: 'document.querySelector(".sports").remove(); document.querySelector(".months").classList.add("solo");', on: "/training/"},
    ],
    // moved by hand: anchoring left on moves a row only at some heights of screen and page, so on some days it proved nothing
    rows: [{what: "a row that moves when pressed", js: 'for (const e of document.querySelectorAll("summary")) e.addEventListener("click", () => requestAnimationFrame(() => scrollBy({top: 100, behavior: "instant"})));', on: "/training/2026/"}],
    cards: [
        {what: "a top that only its row opens", js: 'document.addEventListener("click", (e) => { if (e.target.closest("[data-event]") && !e.target.closest("summary")) e.stopPropagation(); }, true);', on: "/training/2026/"},
        {what: "a row that takes no press from a hand that moved", js: 'let x = 0; document.addEventListener("pointerdown", (e) => x = e.clientX, true); document.addEventListener("click", (e) => { if (e.target.closest(".more > summary") && Math.abs(e.clientX - x) > 6) e.preventDefault(); });', on: "/training/2026/"},
        {what: "an opened part that closes its card", js: 'for (const d of document.querySelectorAll(".more")) d.querySelector(".full").addEventListener("click", () => d.open = false);', on: "/training/2026/"},
        {what: "a photo whose foot closes nothing", width: 1280, js: 'document.addEventListener("click", (e) => { const row = e.target.closest("[data-event]")?.querySelector(".more[open] > summary"); if (row && !e.target.closest(".full") && e.clientY > row.getBoundingClientRect().bottom) e.stopPropagation(); }, true);', on: "/training/2026/"},
        {what: "a press that leaves its letters selected", js: "Selection.prototype.removeAllRanges = () => {};", on: "/training/2026/"},
        {what: "a name that cannot be selected", css: "[data-event] { user-select: none !important; }", on: "/training/2026/"},
        {what: "a card with no row at its foot", width: PHONE, sport: "ride", css: ".shut { display: none !important; }", on: "/training/2026/"},
    ],
    print: [{what: "closed rows left closed", css: "@media print { details:not([open])::details-content { content-visibility: hidden !important; display: none !important; } }", on: "/training/"}],
    "print bars": [{what: "the 52 weeks flat in print", css: "@media print { .cols .up::before, .cols .dn::before { transform: scaleY(0) !important; } }", on: "/"}],
    current: [{what: "a page that keeps its old theme", js: 'window.addEventListener("pageshow", () => document.documentElement.dataset.theme = "light");'}],
    "script off": [
        {what: "the theme button drawn", css: ".theme-toggle { visibility: visible !important; }"},
        {what: "a patch left closed", css: ".more::details-content { content-visibility: hidden !important; display: none !important; }", on: "/training/2026/"},
    ],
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
    const failed = [], queue = [];
    // Three browsers take the work from one list, a page at one width or one proof at a time, so the hosted job stays
    // inside its five minutes. Each has its own profile, so a theme one stores is not another's. A check's lines are
    // printed together, when its last part is done. The cards take the longest, so they go first.
    for (const [id, {views, ask, only}] of Object.entries(CHECKS).sort(([a], [b]) => (b === "cards") - (a === "cards"))) {
        const parts = [], proofs = [];
        let looked = 0;
        for (const path of pages.filter(only)) for (const view of views) parts.push(async (browser) => {
            await show(browser, at + path, view);
            const {count, faults} = await ask(browser, path);
            looked += count;
            if (faults.length === 0) passed++;
            else failed.push(`${id} ${path} at ${words(view)}: ${faults.join("; ")}`);
        });
        for (const [i, {what, on, needs, ...broken}] of (process.argv.includes("--prove") ? BREAKS[id] : []).entries()) parts.push(async (browser) => {
            const asked = on ? [on] : ["/", "/training/"];
            const has = async (path) => { await show(browser, at + path, views[0]); return browser.run(`!!document.querySelector(${JSON.stringify(needs)})`); };
            const put = [];
            for (const path of asked) if (!needs || await has(path)) put.push(path);
            for (const path of pages.filter(only).reverse()) if (put.length < asked.length && !put.includes(path) && await has(path)) put.push(path);
            if (put.length === 0) failed.push(`${id} has no page to put ${what} on`);
            proofs[i] = [];
            for (const path of put) {
                await show(browser, at + path, {...views[0], ...broken});
                const {faults} = await ask(browser, path, true);
                if (faults.length > 0) { passed++; proofs[i].push(`  ${what}, caught on ${path}: ${faults[0]}`); }
                else failed.push(`${id} did not notice ${what} on ${path}`);
            }
        });
        let left = parts.length;
        // a check with no page of its own still has to say so
        if (left === 0) failed.push(`${id} looked at nothing, so it proves nothing`);
        for (const part of parts) queue.push(async (browser) => {
            await part(browser);
            if (--left > 0) return;
            if (looked === 0) failed.push(`${id} looked at nothing, so it proves nothing`);
            console.log([`${id}: ${looked} looked at`, ...proofs.flat()].join("\n"));
        });
    }
    const worker = async (browser) => { for (let next; (next = queue.shift());) await next(browser); };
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
