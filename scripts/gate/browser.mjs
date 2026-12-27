#!/usr/bin/env node
/**
 * WHAT ONLY A BROWSER CAN SEE, on the built pages in dist/. The vitest suite reads the markup and the
 * sheet, and each of these five leaves both of them looking right:
 *
 *   chart     a bar that is there and cannot be seen: no size, or no colour against what is behind it
 *   width     a bar drawn at another length than its figure, or in a row that does not fill its place
 *   focus     a control the keyboard reaches with no outline round it
 *   sideways  a page a phone scrolls sideways, at 390 px, and at 320 px with the text at 200 %
 *   order     the blocks of a page in another order on a phone than the one he signed
 *
 * node scripts/gate/browser.mjs          check every page
 * node scripts/gate/browser.mjs --prove  also break each of the five on purpose, on the home page and on
 *                                        the training page, and fail unless its own check catches it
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
        const timer = setTimeout(() => fail(new Error(`${method} did not answer in 30 s`)), 30_000);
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
async function show(browser, url, {width, theme = "light", text = "", css = ""}) {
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
        const sheet = document.createElement("style"); sheet.textContent = ${JSON.stringify(css)}; document.head.append(sheet);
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

/** Bars whose drawn length is a figure, and the channel each is measured against. */
const FILLS = '[[".channel .fill", ".channel"], [".goal .done", ".goal"], [".so-far-fill", ".so-far-bar"]]';

const chart = `(() => { ${PAGE_TOOLS}
    const faults = []; let bars = 0;
    const look = (e, behind, need) => {
        bars++;
        const r = box(e), ratio = contrast(ground(e), ground(behind));
        if (r.width < 0.5 || r.height < 2) faults.push(name(e) + " is " + r.width.toFixed(1) + " by " + r.height.toFixed(1) + " px");
        else if (ratio < need) faults.push(name(e) + " is " + ratio.toFixed(2) + ":1 on its ground, needs " + need + ":1");
    };
    for (const [fill, channel] of ${FILLS}) for (const e of document.querySelectorAll(fill)) {
        if (parseFloat(e.style.width.replace("max(2px,", "")) === 0 || !seen(e.closest(channel))) continue;
        look(e, e.closest(channel).parentElement, 3);
    }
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
    for (const row of document.querySelectorAll(".goal, .so-far-bar")) if (seen(row)) {
        const room = box(row.parentElement).width;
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

/** The blocks of each page from the top of a phone, as signed. A page that lacks one leaves it out. */
const ORDER = {
    home: [".g-who", ".g-year", ".g-ev", ".home-below"],
    training: [".page-head", "h1", ".year-nav", ".totals", ".this-week", ".up-next", ".sports", ".columns", ".month"],
};
const order = (blocks) => `(() => { ${PAGE_TOOLS}
    const at = ${JSON.stringify(blocks)}.map((s) => [s, document.querySelector(s)]).filter(([, e]) => e && seen(e)), faults = [];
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
    for (let i = 0; i < 400; i++) {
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
    return {count: reached.size, faults: faults.slice(0, 3).concat(faults.length > 3 ? [`and ${faults.length - 3} more`] : [])};
}

// ── the run ──────────────────────────────────────────────────────────────────────────────────

const kindOf = (path) => path === "/" ? "home" : path.startsWith("/training/") ? "training" : undefined;
const CHECKS = {
    chart: {views: [{width: 1280}, {width: PHONE, theme: "dark"}], ask: (b) => b.run(chart), only: kindOf},
    width: {views: [{width: 1280}, {width: PHONE}], ask: (b) => b.run(width), only: kindOf},
    focus: {views: [{width: PHONE}, {width: 1280, theme: "dark"}], ask: focus, only: () => true},
    sideways: {views: [{width: PHONE}, {width: 320, text: "200%"}], ask: (b) => b.run(sideways), only: () => true},
    order: {views: [{width: PHONE}], ask: (b, path) => b.run(order(ORDER[kindOf(path)])), only: kindOf},
};

const BREAKS = {
    chart: ".fill, .done, .so-far-fill, .strip .bar { background-color: transparent !important; }",
    width: ".goal, .so-far-bar { flex: 0 0 50% !important; width: 50% !important; } .channel { max-width: 50% !important; }",
    focus: "* { outline: none !important; }",
    sideways: "main > * { min-width: 420px !important; }",
    order: ".g-ev, .months { order: -1 !important; } .home-top { display: flex !important; flex-direction: column; }",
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
    const browser = await open(browserPath);
    const words = ({width: w, theme = "light", text}) => `${w} px ${theme}${text ? `, text ${text}` : ""}`;
    let passed = 0;
    const failed = [];
    try {
        for (const [id, {views, ask, only}] of Object.entries(CHECKS)) {
            let looked = 0;
            for (const path of pages.filter(only)) for (const view of views) {
                await show(browser, at + path, view);
                const {count, faults} = await ask(browser, path);
                looked += count;
                if (faults.length === 0) passed++;
                else failed.push(`${id} ${path} at ${words(view)}: ${faults.join("; ")}`);
            }
            if (looked === 0) failed.push(`${id} looked at nothing, so it proves nothing`);
            console.log(`${id}: ${looked} looked at`);
            if (!process.argv.includes("--prove")) continue;
            for (const path of ["/", "/training/"]) {
                await show(browser, at + path, {...views[0], css: BREAKS[id]});
                const {faults} = await ask(browser, path);
                if (faults.length > 0) { passed++; console.log(`  broken on purpose, caught on ${path}: ${faults[0]}`); }
                else failed.push(`${id} did not notice ${path} broken on purpose`);
            }
        }
    } finally {
        await browser.close();
        server.close();
    }
    for (const line of failed) console.log(`FAIL ${line}`);
    console.log(`${passed} passed, ${failed.length} failed`);
    process.exit(failed.length === 0 ? 0 : 1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
