// The headless Chromium session the rendered tools share: a11y_check.mjs, look.mjs and phone_checks.mjs.
// Node built-ins only (global WebSocket and fetch); no npm install.
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync, existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join, resolve, extname, sep } from 'node:path';
import { constants } from 'node:os';
import { pathToFileURL } from 'node:url';
import { createServer } from 'node:http';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Every browser this process started goes with it: an exit or a signal that skipped close() left headless Chromium running
// with no parent. SIGKILL cannot be caught, so a caller that times a tool out sends SIGTERM first.
const open = new Map();
let most = 0;
export const mostOpen = () => most;
// DESIGN_BROWSERS caps how many browsers a tool runs at once, on a busy machine. Anything but a whole number from 1 up
// means one: no worker at all would check nothing and read as a pass (Codex P2 on 067cebe0).
export const pool = (n) => { const v = process.env.DESIGN_BROWSERS; return v ? Math.min(n, /^\d+$/.test(v) ? Math.max(1, Number(v)) : 1) : n; };
const discard = (ch) => { const prof = open.get(ch); open.delete(ch); ch.kill(); try { rmSync(prof, { recursive: true, force: true }); } catch {} };
process.on('exit', () => { for (const ch of [...open.keys()]) discard(ch); });
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(128 + constants.signals[s]));

export function findChrome(explicit) {
  const c = [explicit, process.env.A11Y_CHROME].filter(Boolean);
  const cache = join(homedir(), 'Library', 'Caches', 'ms-playwright');
  if (existsSync(cache)) {
    for (const d of readdirSync(cache).filter((x) => x.startsWith('chromium_headless_shell')).sort().reverse()) {
      const base = join(cache, d);
      for (const sub of readdirSync(base)) c.push(join(base, sub, 'chrome-headless-shell'));
    }
  }
  return c.find((p) => existsSync(p) && statSync(p).isFile());
}

// ---- the CDP session ------------------------------------------------------------------------------------------------
// Every CDP call has a deadline: a page that never answers (no response headers, a blocked main thread) is a failure,
// never a hang (Codex P1 on e048560c). evMs bounds one evaluation; axe.run on a long page takes a few seconds.
export async function launch(chromePath, { evMs = 60000, onNew = '' } = {}) {
  const prof = mkdtempSync(join(tmpdir(), 'a11y-prof-'));
  const ch = spawn(chromePath, ['--headless', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
  open.set(ch, prof); most = Math.max(most, open.size);
  let port = 0;
  for (let i = 0; i < 100 && !port; i++) {
    try { port = Number(readFileSync(join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0]); } catch { await sleep(100); }
  }
  if (!port) { discard(ch); throw new Error('the browser did not open a debugging port'); }
  let page;
  for (let i = 0; i < 50 && !page; i++) {
    try { page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.type === 'page'); } catch {}
    if (!page) await sleep(100);
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
  let id = 0; const pend = new Map(); const waiters = [];
  const docs = new Map();   // frameId -> the HTTP status of the last document response in that frame
  const failed = [], asked = new Map(), pending = new Set();   // requests of the current page: those that failed, all, and those not over
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data), p = m.params;
    if (m.method === 'Network.requestWillBeSent') { asked.set(p.requestId, { url: p.request.url, type: p.type }); if (PARTS.includes(p.type)) pending.add(p.requestId); }
    if (m.method === 'Network.loadingFinished' || m.method === 'Network.loadingFailed') pending.delete(p.requestId);
    if (m.method === 'Network.responseReceived' && p.response.status >= 400) failed.push({ url: p.response.url, type: p.type, why: `answered ${p.response.status}` });
    if (m.method === 'Network.loadingFailed' && !p.canceled && asked.has(p.requestId)) failed.push({ ...asked.get(p.requestId), why: `failed (${p.errorText})` });
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
    else if (m.method === 'Network.responseReceived' && m.params.type === 'Document') docs.set(m.params.frameId, m.params.response.status);
    else if (m.method) for (const w of [...waiters]) if (w.method === m.method) { waiters.splice(waiters.indexOf(w), 1); w.res(m); }
  });
  const send = (method, params = {}, ms = 30000) => new Promise((r, j) => {
    const i = ++id;
    const t = setTimeout(() => { pend.delete(i); j(new Error(`${method} did not answer in ${ms / 1000} s`)); }, ms);
    // a command the browser refuses is an error: text that never grew must not read as a page that fits (Codex P1 on 6a5c3e3)
    pend.set(i, (m) => { clearTimeout(t); if (m.error) j(new Error(`${method} was refused: ${m.error.message}`)); else r(m); });
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  const once = (method, ms = 15000) => new Promise((res) => { const w = { method, res }; waiters.push(w); setTimeout(() => { const k = waiters.indexOf(w); if (k >= 0) { waiters.splice(k, 1); res(null); } }, ms); });
  const ev = async (expression, ms = evMs) => {
    let r;
    try { r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, ms); }
    catch (e) { throw /was refused/.test(e.message) ? e : new Error(`the page did not answer a check in ${ms / 1000} s (a blocked main thread?)`); }
    if (r.result?.exceptionDetails) throw new Error('page script: ' + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text));
    return r.result?.result?.value;
  };
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  if (onNew) await send('Page.addScriptToEvaluateOnNewDocument', { source: onNew });
  const close = () => { try { ws.close(); } catch {} discard(ch); };
  return { send, ev, once, close, docs, failed, pending, pid: ch.pid };
}

export function toUrl(a) { return /^(https?|file):/.test(a) ? a : pathToFileURL(resolve(a)).href; }

// The probes run only once the target document itself reports readyState complete. A load event can belong to the
// about:blank before it, and a page whose load never ends is a load failure, never a pass (Codex P1 on 6ba433f4).
export async function load(b, url, w, h, theme, reduced, ms = 15000) {
  await b.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }, { name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }] });
  const u = theme === 'dark' && !url.includes('#') ? url + '#dark' : url;
  // One deadline covers the navigation and the readiness polling: a server that never sends headers holds Page.navigate.
  const end = Date.now() + ms, left = () => Math.max(1, end - Date.now());
  const late = () => new Error(`cannot load ${url}: the page did not finish loading in ${ms / 1000} s`);
  let nav;
  try {
    await b.send('Page.navigate', { url: 'about:blank' }, left());
    b.docs.clear(); b.failed.length = 0; b.pending.clear();
    nav = await b.send('Page.navigate', { url: u }, left());
  } catch { throw late(); }
  if (nav.result?.errorText) throw new Error(`cannot load ${url}: ${nav.result.errorText}`);
  for (;;) {
    let st = null;
    try { st = await b.ev(`document.readyState + ' ' + location.href`, Math.min(left(), 5000)); } catch {}   // the context is swapped mid-navigation
    if (st && st.startsWith('complete ') && st.slice(9) !== 'about:blank') break;
    if (Date.now() > end) throw late();
    await sleep(100);
  }
  // Chromium counts a 404 or 500 as a successful navigation; its error page is not the page asked for (Codex P1 on e048560c)
  const status = b.docs.get(nav.result?.frameId);
  if (status >= 400) throw new Error(`cannot load ${url}: HTTP ${status}`);
  await sleep(350);
  lost(b, u);
}

// Reload the page load() opened. An error page that answers the reload is a failure, as in load(): it can be shorter than
// the page asked for and pass a scroll check (Codex P2 on c11a888b).
export async function reload(b, ms = 15000) {
  const frame = (await b.send('Page.getFrameTree')).result?.frameTree?.frame?.id, end = Date.now() + ms;
  await b.ev('window.__old = 1'); b.docs.clear(); b.failed.length = 0; b.pending.clear(); await b.send('Page.reload');
  let at = '';
  while (!at) {
    if (Date.now() > end) throw new Error(`the reload did not finish in ${ms / 1000} s`);
    await sleep(50);
    try { at = await b.ev(`!window.__old && document.readyState === 'complete' ? location.href : ''`, 5000); } catch {}   // the context is swapped mid-navigation
  }
  const status = b.docs.get(frame);
  if (at.startsWith('chrome-error:')) throw new Error('the reload failed: no page came back');
  if (status >= 400) throw new Error(`the reload failed: HTTP ${status}`);
  lost(b, at);
}

// axe reads colours as drawn, so a fade read halfway is a contrast failure the page never shows at rest: under load
// s40-fade-slide-green.html's .6 s fade was read mid-way and failed three gates (19 Dec). Wait for every finite
// animation and transition to end, and for any that an ending starts, and give up at SETTLE_MS. An
// endless one (a pulse) is never waited on. Fixture axe-slow-fade-green.html, a 3 s fade, is red without this wait.
export const SETTLE_MS = 10000;
export const SETTLE = `(async () => {
  const end = Date.now() + ${SETTLE_MS};
  for (;;) {
    const live = (document.getAnimations ? document.getAnimations() : []).filter((a) => {
      if (!['running', 'pending'].includes(a.playState)) return false;
      const t = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming() : null;
      return !t || Number.isFinite(t.endTime);
    });
    if (!live.length) return 0;
    const left = end - Date.now(); if (left <= 0) return live.length;
    await Promise.race([Promise.all(live.map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, left))]);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  }
})()`;


// A picture or a measurement taken mid-motion is false evidence, so a page still moving at SETTLE_MS is an error
// (Codex P2 on bc63620). axe in a11y_check.mjs prints a review line instead.
export async function settle(b) {
  const n = await b.ev(SETTLE, SETTLE_MS + 5000);
  if (n) throw new Error(`the page still moves after ${SETTLE_MS / 1000} s (${n} animation${n > 1 ? 's' : ''})`);
}

// A stylesheet, script, font or image of the page's own origin that did not load: the page checked is not the page a
// visitor gets (a sub-page served from its own folder loses /s.css). The icon is not one of these types.
const PARTS = ['Stylesheet', 'Script', 'Font', 'Image'];
export function lost(b, url) {
  const here = new URL(url), mine = (u) => (here.protocol === 'file:' ? u.startsWith('file:') : new URL(u).origin === here.origin);
  const x = b.failed.find((f) => PARTS.includes(f.type) && mine(f.url));
  if (x) throw new Error(`cannot load ${url}: its ${x.type.toLowerCase()} ${new URL(x.url).pathname} ${x.why}. For a page inside a built site, serve the site's root folder and pass the page's URL`);
}

// A scroll or a press asks for more: a lazy image, a stylesheet a script adds, and the font that stylesheet names. Wait
// until none is on its way for 200 ms, then look for a lost one (Codex P2 on 067cebe0).
export async function arrived(b, url, ms = 15000) {
  for (let still = 0, end = Date.now() + ms; still < 200; still += 50) {
    if (b.pending.size) still = -50;
    if (Date.now() > end) throw new Error(`cannot load ${url}: ${b.pending.size} of its parts did not finish loading in ${ms / 1000} s`);
    await sleep(50);
  }
  lost(b, url);
}

// A built page folder over http, as a visitor gets it: a module script or a fetch does not run from file://.
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
export async function serve(arg) {
  if (/^(https?|file):/.test(arg)) return { url: arg, close() {} };
  if (!existsSync(arg)) throw new Error('no such page: ' + arg);
  const dir = statSync(arg).isDirectory(), root = dir ? resolve(arg) : resolve(arg, '..'), page = dir ? 'index.html' : resolve(arg).slice(root.length + 1);
  if (!existsSync(join(root, page))) throw new Error('no index.html in ' + arg);
  const srv = createServer((q, s) => {
    let f; try { f = join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); } catch { s.writeHead(400); return s.end(); }
    if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
    if (!f.startsWith(root + sep) || !existsSync(f)) { s.writeHead(404); return s.end(); }
    s.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); s.end(readFileSync(f));
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${srv.address().port}/${encodeURIComponent(page)}`, close() { srv.close(); srv.closeAllConnections(); } };
}

// Runs inside the page (its source is sent): the elements whose text goes past the device width W and is cut there by an
// ancestor that no reader can scroll, so the page does not get wider and a width check passes. The same past the left
// edge, where the page itself never scrolls either. Not reported: an ellipsis, a visually hidden box, a hidden or inert
// part, a carousel that names itself, a marquee that never ends, and text wholly off the left (a skip link, a closed drawer).
export function cutText(W) {
  const out = new Set(), walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) {
    const e = n.parentElement;
    if (!n.textContent.trim() || out.has(e) || e.closest('script,style,noscript,[inert],[aria-hidden="true"],[aria-roledescription="carousel"]') || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    const g = document.createRange(); g.selectNodeContents(n);
    const rects = [...g.getClientRects()].filter((r) => r.width > 0);
    let right = Math.max(0, ...rects.map((r) => r.right + scrollX));
    let left = right > 0 ? Math.min(0, ...rects.map((r) => r.left + scrollX)) : 0;
    for (let p = e; p && left < -1; p = p.parentElement) {
      if (p.getAnimations().some((a) => !Number.isFinite(a.effect?.getComputedTiming().endTime))) break;
      const s = getComputedStyle(p), r = p.getBoundingClientRect(), root = p === document.body || p === document.documentElement;
      if (root) { if (s.direction !== 'rtl' || /hidden|clip/.test(s.overflowX)) out.add(e); break; }   // only a right-to-left page scrolls that way
      if (s.overflowX === 'visible') continue;
      if (r.width <= 2) break;
      const box = r.left + scrollX, scrolls = /auto|scroll/.test(s.overflowX);
      // what a scroller can still bring in from its left: all it has scrolled past
      const more = scrolls ? p.scrollLeft + (s.direction === 'rtl' ? p.scrollWidth - p.clientWidth : 0) : 0;
      if (left < box - more - 1) { out.add(e); break; }
      left = Math.max(left, box);
    }
    if (out.has(e)) continue;
    for (let p = e; p && right > W + 1; p = p.parentElement) {
      if (p.getAnimations().some((a) => !Number.isFinite(a.effect?.getComputedTiming().endTime))) break;
      const s = getComputedStyle(p), r = p.getBoundingClientRect(), root = p === document.body || p === document.documentElement;
      if (s.overflowX === 'visible') continue;
      if (s.overflowX === 'auto' || s.overflowX === 'scroll') { if (root) break; right = Math.min(right, r.right + scrollX); continue; }   // scrolls: only its own window can be cut
      if (s.textOverflow === 'ellipsis' || r.width <= 2) break;
      if (root || right > r.right + scrollX + 1) { out.add(e); break; }
    }
  }
  return [...out];
}

// The browser's own text size. Code and other monospace text has a size of its own (13 px beside 16), so both grow.
export const textSize = (b, px) => b.send('Page.setFontSizes', { fontSizes: { standard: px, fixed: Math.round(px * 13 / 16) } });
