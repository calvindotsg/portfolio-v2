#!/usr/bin/env node
// Layer D and the rendered signs of plans/design-orchestration.md section 3, on built pages, in headless Chromium over CDP.
// Node built-ins only (global WebSocket and fetch); no npm install. axe-core is vendored in ../vendor/axe-core/.
//
//   a11y_check.mjs [--sizes] [--phones] [--only id,id] [--chrome PATH] <file-or-url>...
//   a11y_check.mjs --fixtures           red fixtures fire their own ids and no other block id; green ones fire none
//   a11y_check.mjs --shots <outdir> <file-or-url>   the eight first-screen PNGs (390x844, 360x780, 1440x900, 1280x800, light and dark)
//
// Default sizes 1440x900 and 390x844; --sizes adds 1280x800 and 360x780; --phones adds those and 440x956, 430x932 and
// 393x852 (every phone width of his checks). The first line names the sizes run, so a saved output shows them (the
// sign-off gate reads it). Themes: light and dark (prefers-color-scheme is
// emulated; a file or http URL with no hash also gets #dark in dark, which the mockups read).
// One line per finding:  <id> <level> <WxH> <theme> <file>: <detail>.  Exit 1 on any block finding, 0 otherwise, 2 when
// no Chromium is found or the page cannot be loaded (no answer by the deadline, or an HTTP 4xx or 5xx).
// Levels: block, warn, review (axe "needs review", for the reviewer).
// Ids: axe, keyboard, motion, alt, title, h1, main, S21, S23, S24, S31, S39, S40 (block); S36, S37 (warn).
// Layout, structure and S36/S37 checks run in the light theme only (the layout does not change with the theme);
// axe, keyboard and motion run in both.
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync, existsSync, mkdtempSync, rmSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join, dirname, resolve, basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createServer } from 'node:http';

const HERE = dirname(fileURLToPath(import.meta.url));
const AXE_PATH = join(HERE, '..', 'vendor', 'axe-core', 'axe.min.js');
const SIZES_DEFAULT = [[1440, 900], [390, 844]];
const SIZES_ALL = [[1440, 900], [1280, 800], [390, 844], [360, 780]];
// --phones: the phone widths of his checks (record 8bffc396 and its widening, 16 Dec): 440, 430, 393, 390 and 360
const SIZES_PHONES = [[1440, 900], [1280, 800], [440, 956], [430, 932], [393, 852], [390, 844], [360, 780]];
const PHONE_WIDTHS = [440, 430, 393, 390, 360];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findChrome(explicit) {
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
async function launch(chromePath, { evMs = 60000 } = {}) {
  const prof = mkdtempSync(join(tmpdir(), 'a11y-prof-'));
  const ch = spawn(chromePath, ['--headless', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
  let port = 0;
  for (let i = 0; i < 100 && !port; i++) {
    try { port = Number(readFileSync(join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0]); } catch { await sleep(100); }
  }
  if (!port) { ch.kill(); throw new Error('the browser did not open a debugging port'); }
  let page;
  for (let i = 0; i < 50 && !page; i++) {
    try { page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.type === 'page'); } catch {}
    if (!page) await sleep(100);
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
  let id = 0; const pend = new Map(); const waiters = [];
  const docs = new Map();   // frameId -> the HTTP status of the last document response in that frame
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
    else if (m.method === 'Network.responseReceived' && m.params.type === 'Document') docs.set(m.params.frameId, m.params.response.status);
    else if (m.method) for (const w of [...waiters]) if (w.method === m.method) { waiters.splice(waiters.indexOf(w), 1); w.res(m); }
  });
  const send = (method, params = {}, ms = 30000) => new Promise((r, j) => {
    const i = ++id;
    const t = setTimeout(() => { pend.delete(i); j(new Error(`${method} did not answer in ${ms / 1000} s`)); }, ms);
    pend.set(i, (m) => { clearTimeout(t); r(m); });
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  const once = (method, ms = 15000) => new Promise((res) => { const w = { method, res }; waiters.push(w); setTimeout(() => { const k = waiters.indexOf(w); if (k >= 0) { waiters.splice(k, 1); res(null); } }, ms); });
  const ev = async (expression, ms = evMs) => {
    let r;
    try { r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, ms); }
    catch { throw new Error(`the page did not answer a check in ${ms / 1000} s (a blocked main thread?)`); }
    if (r.result?.exceptionDetails) throw new Error('page script: ' + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text));
    return r.result?.result?.value;
  };
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: MOVE_REC });   // S40 notes the moves of each load
  const close = () => { try { ws.close(); } catch {} ch.kill(); try { rmSync(prof, { recursive: true, force: true }); } catch {} };
  return { send, ev, once, close, docs };
}

// ---- the probes (run inside the page) ---------------------------------------------------------------------------------
// A name for an element in a finding line.
const LAB = `const lab = (e) => { if (!e) return '?'; const d = e.dataset && e.dataset.blk; const c = typeof e.className === 'string' ? e.className.trim().split(/\\s+/)[0] : ''; return (d ? d : (c ? c : (e.id ? e.id : e.tagName.toLowerCase()))).slice(0, 24); };`;

const STRUCT = `(() => {
  const out = [];
  const imgs = [...document.querySelectorAll('img')];
  for (const i of imgs) {
    if (!i.hasAttribute('alt')) out.push({ id: 'alt', d: 'img with no alt attribute: ' + (i.getAttribute('src') || '').slice(0, 40) });
    else if (/\\.(png|jpe?g|gif|webp|svg|avif)$/i.test(i.alt.trim())) out.push({ id: 'alt', d: 'alt text is a file name: ' + i.alt.slice(0, 40) });
  }
  if (!document.title.trim()) out.push({ id: 'title', d: 'the page has no title' });
  const h1 = document.querySelectorAll('h1').length; if (h1 !== 1) out.push({ id: 'h1', d: h1 + ' h1 elements, need exactly one' });
  const mn = document.querySelectorAll('main,[role="main"]').length; if (mn !== 1) out.push({ id: 'main', d: mn + ' main landmarks, need exactly one' });
  return out; })()`;

const MOTION = `(() => {
  const out = []; const sec = (s) => s.split(',').map((x) => { x = x.trim(); return x.endsWith('ms') ? parseFloat(x) / 1000 : parseFloat(x) || 0; });
  ${LAB}
  for (const e of document.querySelectorAll('*')) for (const ps of [null, '::before', '::after']) {
    const cs = getComputedStyle(e, ps); if (!cs) continue;
    const an = cs.animationName.split(',').map((x) => x.trim()), ad = sec(cs.animationDuration);
    an.forEach((n, i) => { if (n !== 'none' && ad[i % ad.length] > 0.01) out.push(lab(e) + (ps || '') + ' animation ' + n + ' ' + ad[i % ad.length] + 's'); });
    const tp = cs.transitionProperty.split(',').map((x) => x.trim()), td = sec(cs.transitionDuration), tdl = sec(cs.transitionDelay);
    tp.forEach((p, i) => { const d = td[i % td.length]; if (p !== 'none' && d > 0.01) out.push(lab(e) + (ps || '') + ' transition ' + p + ' ' + d + 's'); });
  }
  return [...new Set(out)].slice(0, 12).map((d) => ({ id: 'motion', d })); })()`;

// keyboard: a Tab walk, driven from outside (real key events). BASE is read before the walk; STEP after each Tab.
const KB_BASE = `(() => {
  ${LAB}
  const sig = (e) => { const c = getComputedStyle(e); return [c.outlineStyle, c.outlineWidth, c.outlineColor, c.boxShadow, c.borderTopColor, c.borderBottomColor, c.backgroundColor, c.color, c.textDecorationLine, c.opacity, c.transform].join('|'); };
  const sel = 'a[href],button,input,select,textarea,summary,[tabindex],[contenteditable="true"],audio[controls],video[controls]';
  // checkVisibility() is false inside a closed <details> (its content is content-visibility: hidden), where getClientRects
  // still reports a box: those links are no Tab stop until it opens (fixture a11y-closed-details-green.html)
  const list = [...document.querySelectorAll(sel)].filter((e) => !e.disabled && e.tabIndex >= 0 && e.getClientRects().length && e.checkVisibility({ visibilityProperty: true }) && !e.closest('[inert]'));
  const rkey = (e) => (e.type === 'radio' && e.name ? (e.form ? 'f' + [...document.forms].indexOf(e.form) : 'd') + '|' + e.name : null);
  const stops = list.filter((e, i) => { const k = rkey(e); return !k || list.findIndex((x) => rkey(x) === k) === i; });   // a radio group is one Tab stop
  window.__kb = { list, stops, rkey, base: new Map(list.map((e) => [e, sig(e)])), sig, lab };
  document.activeElement && document.activeElement.blur && document.activeElement.blur(); window.scrollTo(0, 0);
  return stops.length; })()`;
const KB_STEP = `(() => { const e = document.activeElement; const k = window.__kb;
  if (!e || e === document.body || e === document.documentElement) return { body: true };
  const rk = k.rkey(e), i = k.stops.indexOf(rk ? k.stops.find((x) => k.rkey(x) === rk) : e); return { i, lab: k.lab(e) + (e.textContent ? '"' + e.textContent.trim().replace(/\\s+/g, ' ').slice(0, 16) + '"' : ''), changed: k.base.has(e) ? k.sig(e) !== k.base.get(e) : null }; })()`;

// S23 dead space, S24 split groups, S21 phone squeeze; one object back. Ported from the prior art views.mjs.
const LAYOUT = `(() => {
  ${LAB}
  const H = innerHeight, W = innerWidth, DW = window.__devW || innerWidth, phone = DW < 600, out = { S21: [], S23: [], S24: [] };
  // visible: has a box and no ancestor that is a tiny clipped box (a visually hidden text table)
  const vis = (e) => { if (!e.getClientRects().length || !e.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true })) return false; for (let a = e; a && a !== document.body; a = a.parentElement) { const r = a.getBoundingClientRect(), c = getComputedStyle(a); if ((r.width <= 2 || r.height <= 2) && c.overflow !== 'visible') return false; } return true; };
  // ---- S24 split groups
  const gm = [...document.querySelectorAll('[data-grp]')].filter((e) => vis(e) && !e.querySelector('[data-grp]'));
  const runs = (seq) => seq.filter((g, i) => i === 0 || g !== seq[i - 1]);
  const split = (seq) => { const r = runs(seq); return r.length !== new Set(r).size ? r.join('>') : null; };
  const dom = split(gm.map((e) => e.dataset.grp)); if (dom) out.S24.push('HTML order ' + dom);
  const scr = split([...gm].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top || a.getBoundingClientRect().left - b.getBoundingClientRect().left).map((e) => e.dataset.grp));
  if (phone && scr) out.S24.push('screen order ' + scr);
  const box = (g) => { const rs = gm.filter((e) => e.dataset.grp === g).map((e) => e.getBoundingClientRect()); return { t: Math.min(...rs.map((r) => r.top)), b: Math.max(...rs.map((r) => r.bottom)), l: Math.min(...rs.map((r) => r.left)), r: Math.max(...rs.map((r) => r.right)) }; };
  for (const g of new Set(gm.map((e) => e.dataset.grp))) { const B = box(g); for (const e of gm) { if (e.dataset.grp === g) continue; const r = e.getBoundingClientRect(); if (r.top >= B.t - 1 && r.bottom <= B.b + 1 && r.left >= B.l - 1 && r.right <= B.r + 1) { out.S24.push(e.dataset.grp + ' inside ' + g); break; } } }
  // ---- S23 dead space
  for (const c of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(c); if (!/grid|flex/.test(cs.display)) continue;
    const kids = [...c.children].filter((k) => vis(k) && getComputedStyle(k).position !== 'absolute');
    if (kids.length < 2) continue;
    const rg = parseFloat(cs.rowGap) || 0;
    const cols = {};
    for (const k of kids) { const r = k.getBoundingClientRect(); (cols[Math.round(r.left / 8)] ||= []).push([r, k]); }
    // a gap over 48px between two items of one column that a neighbour in another column caused by stretching the rows
    for (const col of Object.values(cols)) {
      col.sort((a, b) => a[0].top - b[0].top);
      for (let i = 1; i < col.length; i++) {
        const p = col[i - 1][0], q = col[i][0], g = q.top - p.bottom - rg;
        if (g <= 48) continue;
        const band = kids.map((o) => o.getBoundingClientRect()).filter((r) => r.top < q.top - 1 && r.bottom > p.bottom + 1);
        if (band.some((r) => r.left < p.right && r.right > p.left)) continue;
        if (band.length && !band.some((r) => r.top < p.top - 1)) continue;
        out.S23.push(lab(c) + ': ' + Math.round(g) + 'px between ' + lab(col[i - 1][1]) + ' and ' + lab(col[i][1]));
      }
    }
    // a box whose empty space is over 48px and over 25% of its height
    for (const k of kids) {
      const ch = [...k.children].filter((x) => vis(x)); if (!ch.length) continue;
      const r = k.getBoundingClientRect(), ks = getComputedStyle(k);
      const b = Math.max(...ch.map((x) => x.getBoundingClientRect().bottom)), t0 = Math.min(...ch.map((x) => x.getBoundingClientRect().top));
      const tail = (r.height - (parseFloat(ks.paddingTop) || 0) - (parseFloat(ks.paddingBottom) || 0) - (parseFloat(ks.borderTopWidth) || 0) * 2) - (b - t0);
      if (tail > 48 && tail > 0.25 * r.height) out.S23.push(lab(k) + ': empty space ' + Math.round(tail) + 'px of ' + Math.round(r.height) + 'px');
    }
    // columns of one band, side by side, whose bottoms differ by over 48px; their section headings more than 8px apart
    const lc = Object.values(cols).filter((col) => !col.every(([, k]) => k.matches('img,picture,svg')));
    const xr = lc.map((col) => [Math.min(...col.map(([r]) => r.left)), Math.max(...col.map(([r]) => r.right))]);
    const sideBySide = lc.length >= 2 && xr.every((a, i) => xr.every((b, j) => i === j || a[1] <= b[0] + 1 || b[1] <= a[0] + 1));
    if (sideBySide && !kids.every((k) => k.matches('a,button,.chip,i,span,b'))) {
      const ends = lc.map((col) => Math.max(...col.map(([r]) => r.bottom)));
      const tops = lc.map((col) => Math.min(...col.map(([r]) => r.top)));
      const shared = Math.max(...tops) < Math.min(...ends);
      if (shared && Math.max(...ends) - Math.min(...ends) > 48) out.S23.push(lab(c) + ': open space ' + Math.round(Math.max(...ends) - Math.min(...ends)) + 'px under the shorter column');
      const SL = 'h2,h3,.label';
      const heads = lc.map((col, ci) => { const h = col.map(([, k]) => (k.matches(SL) ? k : k.querySelector(SL))).find(Boolean); return h && h.getBoundingClientRect().top - tops[ci] < 40 ? h.getBoundingClientRect().top : null; }).filter((x) => x !== null);
      if (shared && heads.length >= 2 && Math.max(...heads) - Math.min(...heads) > 8) out.S23.push(lab(c) + ': column headings ' + Math.round(Math.max(...heads) - Math.min(...heads)) + 'px apart');
    }
    // an orphan: a wrapped row of chips or buttons whose last row holds one item under a first row of 3 or more
    if (kids.every((k) => k.matches('a,button,.chip,summary'))) {
      const rows = {}; for (const k of kids) { const t = Math.round(k.getBoundingClientRect().top); rows[t] = (rows[t] || 0) + 1; }
      const n = Object.keys(rows).sort((a, b) => a - b).map((t) => rows[t]);
      if (n.length > 1 && n[n.length - 1] === 1 && n[0] >= 3) out.S23.push(lab(c) + ': orphan, rows ' + n.join('+'));
    }
  }
  // ---- S21 a desktop layout squeezed onto a phone (390 and 360 wide)
  if (phone) {
    // with no viewport meta a phone keeps a ~980px layout: report it, and run the phone probes on that layout
    if (!document.querySelector('meta[name="viewport"]') || W > DW + 1) out.S21.push('no viewport meta: desktop layout of ' + W + 'px shrunk onto the ' + DW + 'px phone');
    const txt = (e) => e.textContent.replace(/\\s+/g, ' ').trim();
    const rowOf = (p) => {   // visible children of p that sit on one line, side by side, each holding text
      const k = [...p.children].filter((c) => vis(c) && getComputedStyle(c).position !== 'absolute' && txt(c));
      if (k.length < 3) return null;
      const r = k.map((c) => c.getBoundingClientRect());
      if (Math.max(...r.map((x) => x.top)) - Math.min(...r.map((x) => x.top)) > 6) return null;
      return k;
    };
    // columns: 3 or more text cells side by side in each of 3 or more sibling rows (a table, or rows of a grid)
    const seen = new Set();
    for (const p of document.querySelectorAll('body *')) {
      const rows = [...p.children].filter((c) => vis(c) && (c.children.length >= 3 || c.matches('tr')));
      const grp = {};
      for (const r of rows) { const key = r.tagName + '.' + (typeof r.className === 'string' ? r.className.split(/\\s+/)[0] : ''); (grp[key] ||= []).push(r); }
      for (const g of Object.values(grp)) {
        if (g.length < 3) continue;
        const rr = g.map((r) => { const k = r.matches('tr') ? [...r.children].filter(vis) : rowOf(r); return k && k.length >= 3 && !k.every((c) => c.matches('a,button,.chip,summary,i,svg,img')) ? k : null; }).filter(Boolean);
        if (rr.length >= 3) { const key = lab(p); if (!seen.has(key)) { seen.add(key); out.S21.push(Math.max(...rr.map((k) => k.length)) + ' data columns side by side in ' + rr.length + ' rows of ' + lab(p)); } }
      }
    }
    // header row: cells that overlap, run out of their box, or wrap
    for (const hr of document.querySelectorAll('thead tr,[role="row"]:has([role="columnheader"]),.head')) {
      if (!vis(hr)) continue;
      const k = [...hr.children].filter((c) => vis(c) && txt(c)); if (k.length < 2) continue;
      const r = k.map((c) => c.getBoundingClientRect()); let bad = null;
      for (let i = 0; i < k.length && !bad; i++) {
        if (k[i].scrollWidth > k[i].clientWidth + 1 && k[i].clientWidth) bad = 'cell "' + txt(k[i]).slice(0, 16) + '" runs out of its box';
        const lh = parseFloat(getComputedStyle(k[i]).lineHeight) || 16;
        if (!bad && r[i].height > 1.6 * lh + (parseFloat(getComputedStyle(k[i]).paddingTop) || 0) * 2 && txt(k[i]).split(' ').length <= 4 && !k[i].children.length) bad = 'cell "' + txt(k[i]).slice(0, 16) + '" wraps';
        for (let j = i + 1; j < k.length && !bad; j++) if (r[i].left < r[j].right - 2 && r[j].left < r[i].right - 2 && r[i].top < r[j].bottom - 2 && r[j].top < r[i].bottom - 2) bad = 'cells "' + txt(k[i]).slice(0, 12) + '" and "' + txt(k[j]).slice(0, 12) + '" overlap';
      }
      if (bad) out.S21.push('header row of ' + lab(hr.parentElement) + ': ' + bad);
    }
    // near-empty rows before the first content: a run of rows holding at most one short figure, from the start of the list
    const label = /^(w\\d{1,2}|\\d{1,2}[-\\/.]\\d{1,2}|[·.\\-–—]+|ahead)$/i;
    const toks = (r) => { const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT); const t = []; for (let n; (n = w.nextNode());) for (const x of n.nodeValue.split(/\\s+/)) if (x) t.push(x); return t; };
    const empty = (r) => { const t = toks(r).filter((x) => !label.test(x)); return t.length <= 1 && t.join('').length <= 6; };
    for (const p of document.querySelectorAll('body *')) {
      const kids = [...p.children].filter((c) => vis(c) && c.getBoundingClientRect().width >= 0.8 * p.getBoundingClientRect().width); if (kids.length < 8) continue;
      const first = kids.find((c) => !c.matches('.head,thead,th') && txt(c));
      const sameKey = (c) => c.tagName + '.' + (typeof c.className === 'string' ? c.className.split(/\\s+/)[0] : '');
      if (!first) continue;
      const key = sameKey(first); let n = 0;
      for (const c of kids.slice(kids.indexOf(first))) { if (sameKey(c) === key && empty(c)) n++; else break; }
      if (n > 6) out.S21.push(n + ' near-empty rows before the first content in ' + lab(p));
    }
    // running text under 16px
    const small = [...document.querySelectorAll('p,li,dd,blockquote')].filter((e) => vis(e) && txt(e).split(' ').length > 4 && !e.querySelector('p,li') && parseFloat(getComputedStyle(e).fontSize) < 16);
    if (small.length) out.S21.push('running text under 16px: ' + small.length + ' blocks, smallest ' + Math.min(...small.map((e) => parseFloat(getComputedStyle(e).fontSize))) + 'px (' + lab(small[0]) + ')');
  }
  return out; })()`;

// ---- S36 and S37 (warn) -----------------------------------------------------------------------------------------------
const WORDS = `(() => {
  const path = (e) => { const p = []; for (; e && e.nodeType === 1 && e !== document.documentElement; e = e.parentElement) p.unshift(e.tagName.toLowerCase() + ':' + [...e.parentElement.children].indexOf(e)); return p.join('/'); };
  const shown = (e) => e.checkVisibility({ visibilityProperty: true }) && e.getClientRects().length > 0 && e.getBoundingClientRect().height > 0;
  const nw = (e) => (e.textContent.trim().match(/\\S+/g) || []).length;
  const out = [];
  for (const e of document.querySelectorAll('body *')) {
    if (e.closest('nav,[role="navigation"],script,style,noscript,template')) continue;
    if (nw(e) < 40) continue;
    if ([...e.children].some((c) => nw(c) >= 40)) continue;   // the deepest block holding 40 words
    out.push({ p: path(e), shown: shown(e), words: nw(e), t: e.textContent.trim().replace(/\\s+/g, ' ').slice(0, 40) });
  }
  return out; })()`;

const STUBS = `(() => {
  ${LAB}
  const out = [];
  const lines = (e) => {   // words grouped into visual lines, by the top of each word's box
    const tw = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); const ws = [];
    for (let n; (n = tw.nextNode());) { const re = /\\S+/g; let m; while ((m = re.exec(n.nodeValue))) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); const b = r.getClientRects()[0]; if (b && b.width) ws.push({ t: m[0], top: b.top, h: b.height, l: b.left, rt: b.right }); } }
    const L = []; for (const w of ws) { const last = L[L.length - 1]; if (last && Math.abs(w.top - last.top) < 0.5 * w.h) { last.w.push(w); } else L.push({ top: w.top, w: [w] }); }
    return L; };
  for (const e of document.querySelectorAll('p,li,h1,h2,h3,figcaption,blockquote')) {
    if (!e.getClientRects().length || e.closest('nav,[role="navigation"]')) continue;
    if ([...e.children].some((c) => /^(P|UL|OL|DIV|H[1-6])$/.test(c.tagName))) continue;
    const L = lines(e); if (L.length < 2) continue;
    const last = L[L.length - 1].w, total = L.reduce((a, l) => a + l.w.length, 0);
    const isHead = /^H[1-3]$/.test(e.tagName);
    if (isHead) { if (L.length > 3) continue; const lw = last[last.length - 1].rt - last[0].l, bw = e.getBoundingClientRect().width; if (last.length <= 2 && lw < 0.25 * bw) out.push(lab(e) + ' heading of ' + L.length + ' lines ends on "' + last.map((x) => x.t).join(' ') + '"'); }
    else if (last.length === 1 && total >= 5) out.push(lab(e) + ' paragraph of ' + L.length + ' lines ends on the lone word "' + last[0].t + '"');
  }
  return out.slice(0, 10); })()`;

// ---- S31 (link arrows), S39 (sport tabs), S40 (one moving moment, in view on load): his 16-17 Dec rulings -------------
// S31, built for one part, the arrow: links of one kind (items of one container, the same item tag and the same first two
// classes, or the same data-kind) carry an arrow on all of them or on none. Row 2989, record b3128783 ("Link with
// arrow"), and record 1928d431 ("as long as you are consistent").
const ARROWS = `(() => {
  ${LAB}
  const out = [];
  const AR = /[\\u2190-\\u21ff\\u27f5-\\u27ff\\u2b05-\\u2b07\\u203a\\u00bb]/;
  const txt = (e) => e.textContent.replace(/\\s+/g, ' ').trim();
  const arrowed = (a) => {
    const t = txt(a); if (t && (AR.test(t.slice(-1)) || AR.test(t[0]))) return true;
    for (const e of [a, ...a.querySelectorAll('*')]) {
      const c = typeof e.className === 'string' ? e.className : (e.className && e.className.baseVal) || '';
      if (e !== a && /(^|\\s)(go|arrow)(\\s|$)|(^|[\\s-])arrow-|ri-arrow|icon-arrow/.test(c)) return true;
      for (const ps of ['::before', '::after']) { const s = getComputedStyle(e, ps); if (s.content && s.content !== 'none' && s.content !== 'normal' && AR.test(s.content)) return true; }
    }
    return false; };
  const shown = (e) => e.getClientRects().length && e.checkVisibility({ visibilityProperty: true });
  const seen = new Set();
  for (const p of document.querySelectorAll('body *')) {
    const items = [];
    for (const c of p.children) {
      if (!shown(c)) continue;
      const a = c.matches('a[href]') ? c : (c.querySelectorAll('a[href]').length === 1 ? c.querySelector('a[href]') : null);
      if (a && shown(a) && !seen.has(a)) items.push([c, a]);
    }
    if (items.length < 2) continue;
    const kinds = {};
    for (const [c, a] of items) { const cl = (typeof a.className === 'string' ? a.className : '').trim().split(/\\s+/).slice(0, 2).join('.'); const k = a.dataset.kind || (c.tagName + '|' + cl); (kinds[k] ||= []).push(a); }
    for (const list of Object.values(kinds)) {
      if (list.length < 2) continue;
      list.forEach((a) => seen.add(a));
      const yes = list.filter(arrowed), no = list.filter((a) => !arrowed(a));
      if (yes.length && no.length) out.push(lab(p) + ': ' + yes.length + ' of ' + list.length + ' links of one kind carry an arrow; "' + txt(yes[0]).slice(0, 20) + '" has one, "' + txt(no[0]).slice(0, 20) + '" has none');
    }
  }
  return out.slice(0, 8); })()`;

// S39: a sport-scoped label shows only on its own sport's tab. Tabs are [role="tab"][data-sport]; a label carries the
// data-sport of its race. After each tab is pressed, a shown element with text whose data-sport is another sport (not
// "all") is a finding. Row 3003, record 5910b337 (swim rows showed a ride and a run patch line).
const SPORT_TABS = `(async () => {
  const out = [];
  // only shown tabs count, at first and at each press: a hidden desktop tablist may come first in the DOM (fixture
  // s39-hidden-desktop-tabs-green.html, Codex P2 on 71cce73)
  const shown = (t) => t.isConnected && t.getClientRects().length && t.checkVisibility({ visibilityProperty: true });
  const tabs = [...document.querySelectorAll('[role="tab"][data-sport]')].filter(shown);
  if (tabs.length < 2) return out;
  const was = (tabs.find((t) => t.getAttribute('aria-selected') === 'true') || tabs[0]).dataset.sport;
  // each tab is found again by its sport before each press: a view may re-render its tablist, and a press on a detached
  // old node reaches no delegated listener (fixture s39-tablist-rerender-red.html, Codex P2 on fcb14c0)
  const live = (sp) => [...document.querySelectorAll('[role="tab"][data-sport]')].find((t) => t.dataset.sport === sp && shown(t));
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  // the labels are read again after each press: a tab may re-render its panel (fixture s39-panel-rerender-red.html)
  const labels = () => [...document.querySelectorAll('[data-sport]')].filter((e) => !e.matches('[role="tab"]') && !e.closest('[role="tablist"]'));
  for (const sp of [...new Set(tabs.map((t) => t.dataset.sport))]) {
    const t = live(sp); if (!t) { out.push('the ' + sp + ' tab is gone after another tab was pressed'); continue; }
    t.click(); await frame();
    const bad = labels().filter((e) => { const s = e.dataset.sport; return s && s !== sp && s !== 'all' && e.textContent.trim() && e.getClientRects().length && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && e.getBoundingClientRect().height > 0; });
    if (bad.length) out.push('the ' + sp + ' tab shows ' + bad.length + ' label' + (bad.length > 1 ? 's' : '') + ' of another sport: ' + bad.slice(0, 2).map((e) => e.dataset.sport + ' "' + e.textContent.trim().replace(/\\s+/g, ' ').slice(0, 30) + '"').join(', '));
  }
  const back = live(was); if (back) { back.click(); await frame(); }
  return out; })()`;

// S40: one moving moment, in view on load. The recorder below is installed before any page script; it notes each CSS
// animation and each transition of a moving property that starts while the page loads. Moves that share a data-moment
// ancestor, or one keyframes name, are one moment. More than one moment is a finding; so is the moment, or the h1, not
// wholly in the first screen at scroll 0. His 16 Dec words, record 0a8f2d93 ("one moving moment" per page; "should the
// moving moment be visible upon page load including no mobile view?") and record 4d22eb14 (on load, mobile: "my
// profile photo is cut off").
const MOVE_REC = `(() => { if (window.__moves) return; window.__moves = [];
  const MOVE = /^(transform|translate|scale|rotate|opacity|offset|clip-path|stroke-dash|left|top|right|bottom|width|height|inset|margin|motion)/;
  addEventListener('animationstart', (e) => window.__moves.push({ el: e.target, k: 'animation ' + e.animationName }), true);
  addEventListener('transitionstart', (e) => { if (MOVE.test(e.propertyName)) window.__moves.push({ el: e.target, k: 'transition ' + e.propertyName }); }, true);
})();`;
const MOMENT = `(() => {
  ${LAB}
  const out = []; const H = innerHeight, W = innerWidth;
  const moves = [...(window.__moves || [])];
  // getAnimations also holds CSS animations and transitions that have not started yet (a delay past the first read):
  // each joins under its own key, so one already seen by the recorder is the same move (fixture s40-delayed-second-red.html)
  const MV = /^(transform|translate|scale|rotate|opacity|offset|clip-path|stroke-dash|left|top|right|bottom|width|height|inset|margin|motion)/;
  for (const a of document.getAnimations ? document.getAnimations() : []) {
    const el = a.effect && a.effect.target; if (!el || !['running', 'pending'].includes(a.playState)) continue;
    if (typeof CSSAnimation !== 'undefined' && a instanceof CSSAnimation) moves.push({ el, k: 'animation ' + a.animationName });
    else if (typeof CSSTransition !== 'undefined' && a instanceof CSSTransition) { if (MV.test(a.transitionProperty)) moves.push({ el, k: 'transition ' + a.transitionProperty }); }
    else moves.push({ el, k: 'script animation' });
  }
  // One moment = the moves joined by one element (its own data-moment host, or itself: an opacity and a transform
  // entrance of one element are one), or by one keyframes name (a stagger). Joined as a union, by identity, never by a
  // class label, so two elements that share a class stay two moments (fixtures s40-fade-slide-green.html and
  // s40-two-elements-one-class-red.html).
  const up = new Map(); const find = (x) => { while (up.get(x) !== x) x = up.get(x); return x; };
  const join = (a, b) => { up.set(find(a), find(b)); };
  const node = (x) => { if (!up.has(x)) up.set(x, x); return x; };
  const first = new Map();
  for (const m of moves) {
    if (!m.el || !m.el.isConnected || m.el === document.documentElement || m.el === document.body) continue;
    const el = node(m.el.closest('[data-moment]') || m.el);
    if (!first.has(el)) first.set(el, m.k);
    if (m.k.startsWith('animation ')) join(el, node(m.k));
  }
  // each moment keeps all its elements: a stagger is judged on every part, not on the one that started first
  const roots = new Map(); for (const [el, k] of first) { const r = find(el); if (!roots.has(r)) roots.set(r, { el, k, all: [] }); roots.get(r).all.push(el); }
  const g = [...roots.values()];
  if (g.length > 1) out.push(g.length + ' moving moments on load: ' + g.slice(0, 4).map((x) => lab(x.el) + ' (' + x.k + ')').join(', '));
  const whole = (e) => { const r = e.getBoundingClientRect(); return r.top >= -1 && r.bottom <= H + 1 && r.left >= -1 && r.right <= W + 1 && r.height > 0; };
  // the moment is in view when, each way, half of it shows in the first screen or it fills half that screen (a tall band
  // can never be whole); a moment past the side edge fails (fixture s40-moment-off-right-red.html)
  const half = (lo, hi, max) => { const v = Math.max(0, Math.min(hi, max) - Math.max(lo, 0)); return hi > lo && (v >= 0.5 * (hi - lo) || v >= 0.5 * max); };
  const seen = (e) => { const r = e.getBoundingClientRect(); return half(r.top, r.bottom, H) && half(r.left, r.right, W); };
  // a moment of several elements is in view when the parts in view hold at least half its area (start order and which
  // part is first do not matter; fixture s40-stagger-mostly-below-red.html, Codex P2 on 71cce73)
  const area = (e) => { const r = e.getBoundingClientRect(); return Math.max(0, r.width) * Math.max(0, r.height); };
  const inView = (m) => { const tot = m.all.reduce((s, e) => s + area(e), 0); return tot > 0 && m.all.filter(seen).reduce((s, e) => s + area(e), 0) >= 0.5 * tot; };
  if (g.length === 1 && !inView(g[0])) out.push('the moving moment ' + lab(g[0].el) + ' is not in view on load (less than half of it in the first screen)');
  const h1 = document.querySelector('h1');
  if (h1 && h1.getClientRects().length && !whole(h1)) out.push('the h1 "' + h1.textContent.trim().slice(0, 24) + '" is not wholly in the first screen on load');
  return out; })()`;

// ---- the run ----------------------------------------------------------------------------------------------------------
function toUrl(a) { return /^(https?|file):/.test(a) ? a : pathToFileURL(resolve(a)).href; }

// The probes run only once the target document itself reports readyState complete. A load event can belong to the
// about:blank before it, and a page whose load never ends is a load failure, never a pass (Codex P1 on 6ba433f4).
async function load(b, url, w, h, theme, reduced, ms = 15000) {
  await b.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }, { name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }] });
  const u = theme === 'dark' && !url.includes('#') ? url + '#dark' : url;
  // One deadline covers the navigation and the readiness polling: a server that never sends headers holds Page.navigate.
  const end = Date.now() + ms, left = () => Math.max(1, end - Date.now());
  const late = () => new Error(`cannot load ${url}: the page did not finish loading in ${ms / 1000} s`);
  let nav;
  try {
    await b.send('Page.navigate', { url: 'about:blank' }, left());
    b.docs.clear();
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
}

async function keyboard(b, f) {
  const n = await b.ev(KB_BASE);
  const seen = []; const noRing = new Set(); let trap = null; const idx = new Set();
  for (let k = 0; k < n + 4; k++) {
    await b.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    const s = await b.ev(KB_STEP);
    if (s.body) { if (k === 0) { seen.push('(body)'); continue; } break; }   // focus left the page: the walk ended
    if (seen.length && seen[seen.length - 1] === s.lab && s.i === [...idx].pop()) { trap = 'focus stuck on ' + s.lab; break; }
    if (idx.has(s.i) && s.i >= 0) { trap = idx.size < n ? 'focus cycles over ' + idx.size + ' of ' + n + ' stops and never leaves (back to ' + s.lab + ')' : 'focus wraps from the last stop back to ' + s.lab + ' without leaving the page'; break; }
    seen.push(s.lab); if (s.i >= 0) idx.add(s.i);
    if (s.changed === false) noRing.add(s.lab);
  }
  const out = [];
  if (trap) out.push({ id: 'keyboard', d: 'keyboard trap: ' + trap });
  if (noRing.size) out.push({ id: 'keyboard', d: 'no visible focus change on ' + [...noRing].slice(0, 4).join(', ') + (noRing.size > 4 ? ' and ' + (noRing.size - 4) + ' more' : '') });
  if (!trap && n && idx.size < n) out.push({ id: 'keyboard', d: 'Tab reached ' + idx.size + ' of ' + n + ' focusable elements' });
  return out;
}

// axe reads colours as drawn, so a fade read halfway is a contrast failure the page never shows at rest: under load
// s40-fade-slide-green.html's .6 s fade was read mid-way and failed three gates (19 Dec). Wait for every finite
// animation and transition to end, twice over in case one ending starts another, and give up at SETTLE_MS. An
// endless one (a pulse) is never waited on. Fixture axe-slow-fade-green.html, a 3 s fade, is red without this wait.
const SETTLE_MS = 10000;
const SETTLE = `(async () => {
  const end = Date.now() + ${SETTLE_MS};
  for (let round = 0; round < 3; round++) {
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
  return (document.getAnimations ? document.getAnimations() : []).filter((a) => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming?.().endTime)).length;
})()`;

async function axe(b, src) {
  const still = await b.ev(SETTLE, SETTLE_MS + 5000);
  await b.ev(src);
  const r = await b.ev(`axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}}).then(r=>({v:r.violations.map(x=>({id:x.id,impact:x.impact,n:x.nodes.length,t:x.nodes.slice(0,2).map(n=>n.target.join(' '))})),inc:r.incomplete.map(x=>({id:x.id,n:x.nodes.length}))}))`);
  const f = r.v.filter((x) => x.id !== 'document-title').map((x) => ({ id: 'axe', d: `${x.id} (${x.impact}, ${x.n} node${x.n > 1 ? 's' : ''}) ${x.t.join(' | ').slice(0, 100)}` }));
  for (const x of r.inc) f.push({ id: 'axe', level: 'review', d: `needs review: ${x.id} (${x.n} node${x.n > 1 ? 's' : ''}); send the screenshot to the fresh reviewer` });
  if (still) f.push({ id: 'axe', level: 'review', d: `${still} animation${still > 1 ? 's' : ''} still running after ${SETTLE_MS / 1000} s; axe read the page mid-motion` });
  return f;
}

const WARN = new Set(['S36', 'S37']);
const PROBE_IDS = ['axe', 'keyboard', 'motion', 'alt', 'title', 'h1', 'main', 'S21', 'S23', 'S24', 'S31', 'S36', 'S37', 'S39', 'S40'];
async function checkPage(b, arg, opt, axeSrc, keep36) {
  const url = toUrl(arg), name = basename(arg), found = [];
  const add = (size, theme, list) => { for (const x of list) found.push({ id: x.id, level: x.level || (WARN.has(x.id) ? 'warn' : 'block'), size, theme, file: name, d: x.d }); };
  const want = (id) => !opt.only || opt.only.includes(id);
  for (const [w, h] of opt.sizes) {
    const size = `${w}x${h}`;
    for (const theme of want('axe') || want('keyboard') || want('motion') ? ['light', 'dark'] : ['light']) {
      await load(b, url, w, h, theme, false, opt.loadMs);
      // S40 first, before axe and the Tab walk start transitions of their own
      if (theme === 'light' && want('S40')) add(size, theme, (await b.ev(MOMENT)).map((d) => ({ id: 'S40', d })));
      if (want('axe')) add(size, theme, await axe(b, axeSrc));
      if (want('keyboard')) add(size, theme, await keyboard(b, name));
      if (theme === 'light') {
        add(size, theme, (await b.ev(STRUCT)).filter((x) => want(x.id)));
        await b.ev('window.__devW = ' + w);
        const L = await b.ev(LAYOUT);
        for (const id of ['S21', 'S23', 'S24']) if (want(id)) add(size, theme, L[id].map((d) => ({ id, d })));
        if (want('S37')) add(size, theme, (await b.ev(STUBS)).map((d) => ({ id: 'S37', d })));
        if (want('S31')) add(size, theme, (await b.ev(ARROWS)).map((d) => ({ id: 'S31', d })));
        if (want('S39')) add(size, theme, (await b.ev(SPORT_TABS)).map((d) => ({ id: 'S39', d })));   // last: it presses the tabs
        if (want('S36')) keep36[size] = await b.ev(WORDS);
      }
      if (want('motion')) {
        await load(b, url, w, h, theme, true, opt.loadMs);
        add(size, theme, await b.ev(MOTION));
      }
    }
  }
  // S36: 40 words or more shown at the widest size and hidden at the narrowest, navigation aside
  const sz = Object.keys(keep36).map((k) => [Number(k.split('x')[0]), k]).sort((a, c) => a[0] - c[0]);
  if (want('S36') && sz.length >= 2 && sz[0][0] < 600 && sz[sz.length - 1][0] >= 1000) {
    const narrow = keep36[sz[0][1]], wide = keep36[sz[sz.length - 1][1]];
    const nmap = new Map(narrow.map((x) => [x.p, x]));
    for (const x of wide) if (x.shown && nmap.get(x.p) && !nmap.get(x.p).shown) found.push({ id: 'S36', level: 'warn', size: sz[0][1], theme: 'light', file: name, d: `${x.words} words shown at ${sz[sz.length - 1][1]} and hidden here: "${x.t}"` });
  }
  return found;
}

function line(f) { return `${f.id} ${f.level} ${f.size} ${f.theme} ${f.file}: ${f.d}`; }

// ---- fixtures -------------------------------------------------------------------------------------------------------
// ids: block ids the fixture must fire (and no other block id anywhere); at: sizes where an id must fire; has: text that
// must appear in some finding line. A green fixture fires no block id. Mockups are run with --only so that a check which
// does not belong to the fixture's point (an old mockup's own contrast) does not hide the id under test.
const S4 = ['1440x900', '1280x800', '390x844', '360x780'];
const FX = [
  // axe's image-alt is kept, so the no-alt page fires both its own alt probe and axe
  { f: 'a11y-no-alt-red.html', ids: ['alt', 'axe'] },
  { f: 'a11y-shadow-img-red.html', ids: ['axe'], has: ['image-alt'] },
  { f: 'a11y-low-contrast-red.html', ids: ['axe'], has: ['color-contrast'] },
  { f: 'a11y-focus-trap-red.html', ids: ['keyboard'], has: ['keyboard trap'] },
  { f: 'a11y-no-focus-ring-red.html', ids: ['keyboard'], has: ['no visible focus change'] },
  { f: 'a11y-motion-red.html', ids: ['motion'] },
  { f: 'a11y-no-title-red.html', ids: ['title'] },
  { f: 'a11y-two-h1-red.html', ids: ['h1'] },
  { f: 'a11y-no-main-red.html', ids: ['main'] },
  { f: 'a11y-tab-wrap-red.html', ids: ['keyboard'], has: ['without leaving the page'] },
  { f: 's21-no-viewport-red.html', ids: ['S21'], at: { S21: ['390x844', '360x780'] }, has: ['no viewport meta'] },
  { f: 's21-rest-rows-red.html', ids: ['S21'], at: { S21: ['390x844', '360x780'] }, has: ['near-empty rows'], warns: ['S37'] },
  { f: 's21-year-v22-red.html', ids: ['S21'], at: { S21: ['390x844', '360x780'] }, only: ['S21', 'S23', 'S24'] },
  { f: 'c2-v6-red.html', ids: ['S23', 'S24'], at: { S23: ['1440x900', '1280x800'], S24: S4 }, has: ['67px between asideb and links', 'links: orphan, rows 6+1', 'HTML order who>year>who>year'], only: ['S23', 'S24'] },
  { f: 'c2-v7-red.html', ids: ['S23'], at: { S23: ['1440x900', '1280x800'] }, has: ['open space 161px under the shorter column'], only: ['S23', 'S24'] },
  { f: 'three-cards-red.html', ids: ['S23'], at: { S23: S4 }, only: ['S21', 'S23', 'S24'] },
  // --phones: S21 fires at every phone width of his checks, 440 to 360, and never at the two desktop sizes
  { f: 's21-no-viewport-red.html', sizes: SIZES_PHONES, ids: ['S21'], at: { S21: ['440x956', '430x932', '393x852', '390x844', '360x780'] }, has: ['no viewport meta'], only: ['S21'] },
  { f: 's31-arrow-mixed-red.html', sizes: SIZES_PHONES, ids: ['S31'], at: { S31: ['1440x900', '1280x800', '440x956', '430x932', '393x852', '390x844', '360x780'] }, has: ['"Home" has one, "My training" has none'], warns: ['S37'] },
  { f: 's39-sport-tabs-red.html', ids: ['S39'], at: { S39: S4 }, has: ['the swim tab shows 2 labels of another sport'] },
  { f: 's40-three-moments-red.html', ids: ['S40'], at: { S40: S4 }, has: ['3 moving moments on load'] },
  { f: 's40-h1-below-fold-red.html', ids: ['S40'], at: { S40: S4 }, has: ['h1 "Calvin" is not wholly in the first screen'] },
  // Codex P2s on 8e13ef7: a tab that re-renders its panel; two elements sharing a class are two moments; a moment past the
  // side edge (on a phone the page is shrunk to fit, which S21 reports, so S40's side rule is proven at the desktop sizes)
  { f: 's39-panel-rerender-red.html', ids: ['S39'], at: { S39: S4 }, has: ['the swim tab shows 1 label of another sport: ride'] },
  { f: 's40-two-elements-one-class-red.html', ids: ['S40'], at: { S40: S4 }, has: ['2 moving moments on load'] },
  { f: 's40-moment-off-right-red.html', ids: ['S40'], at: { S40: ['1440x900', '1280x800'] }, has: ['moving moment chart is not in view on load'], only: ['S40'] },
  // Codex P2s on fcb14c0: a view that re-renders its tablist (only Swim is wrong; Run must not be blamed); a second moment
  // whose animation waits past the first read
  { f: 's39-tablist-rerender-red.html', ids: ['S39'], at: { S39: S4 }, has: ['the swim tab shows 1 label of another sport: ride'], not: ['the run tab shows'] },
  { f: 's40-delayed-second-red.html', ids: ['S40'], at: { S40: S4 }, has: ['2 moving moments on load'] },
  { f: 's40-moment-below-fold-red.html', ids: ['S40'], at: { S40: S4 }, has: ['moving moment chart is not in view on load'] },
  // Codex P2s on 71cce73: a stagger is judged on all its parts, not the one that started first; a hidden tablist that
  // comes first in the DOM is never pressed in place of the shown one
  { f: 's40-stagger-mostly-below-red.html', ids: ['S40'], at: { S40: S4 }, has: ['is not in view on load'], only: ['S40'] },
  { f: 's36-hidden-text-red.html', ids: [], warns: ['S36'] },
  { f: 's37-stub-red.html', ids: [], warns: ['S37'] },
  { f: 'a11y-green.html', green: true, warns: [] },
  { f: 'a11y-radio-green.html', green: true },
  { f: 'three-cards-green.html', green: true, only: ['S21', 'S23', 'S24'] },
  // the v8 C2 carries notes at 14.4px; the S21 text-size clause as written fires on them, so it is ignored here (said in the PR)
  { f: 'c2-v8-green.html', green: true, only: ['S21', 'S23', 'S24'], ignore: ['running text under 16px'] },
  { f: 's21-p2-green.html', green: true, only: ['S21', 'S23', 'S24'] }, 
  { f: 's21-p1-green.html', green: true, only: ['S21', 'S23', 'S24'] },
  // the links of a closed <details> are no Tab stops (the "Tab 32 of 43" checker fault on /training 2026, 17 Dec)
  { f: 'a11y-closed-details-green.html', green: true, warns: [] },
  { f: 's31-arrow-same-green.html', green: true, sizes: SIZES_PHONES, warns: ['S37'] },
  { f: 's39-sport-tabs-green.html', green: true, warns: [] },
  { f: 's39-hidden-desktop-tabs-green.html', green: true, warns: [] },
  { f: 's40-one-moment-green.html', green: true, warns: [] },
  { f: 's40-fade-slide-green.html', green: true, warns: [] },   // one element, opacity and transform: one moment
  // a 3 s fade: axe waits for it to end (red before the wait, the 19 Dec gate flake); two sizes keep the run short
  { f: 'axe-slow-fade-green.html', green: true, warns: [], sizes: SIZES_DEFAULT },
  { f: 's36-shown-green.html', green: true, warns: [] },
  { f: 's37-ok-green.html', green: true, warns: [] },
];

async function fixtures(chrome) {
  const dir = join(HERE, 'fixtures', 'rendered'); const problems = []; let nred = 0, ngreen = 0;
  const b = await launch(chrome); const axeSrc = readFileSync(AXE_PATH, 'utf8');
  try {
    for (const x of FX) {
      const p = join(dir, x.f);
      if (!existsSync(p)) { problems.push(`missing fixture ${x.f}`); continue; }
      const opt = { sizes: x.sizes || SIZES_ALL, only: x.only };
      const found = (await checkPage(b, p, opt, axeSrc, {})).filter((f) => !(x.ignore || []).some((t) => f.d.includes(t)));
      const block = found.filter((f) => f.level === 'block'), warn = found.filter((f) => f.level === 'warn');
      const ids = [...new Set(block.map((f) => f.id))].sort();
      if (x.green) {
        ngreen++;
        if (block.length) problems.push(`${x.f}: green fixture fires ${ids.join(',')}: ${line(block[0])}`);
        const w0 = warn.find((w) => !(x.warns || []).includes(w.id)); if (w0) problems.push(`${x.f}: green fixture warns ${line(w0)}`);
        continue;
      }
      nred++;
      const want = [...x.ids].sort();
      if (ids.join() !== want.join()) problems.push(`${x.f}: block ids fired [${ids}] but expected [${want}]`);
      for (const [id, sizes] of Object.entries(x.at || {})) {
        const got = new Set(block.filter((f) => f.id === id).map((f) => f.size));
        const miss = sizes.filter((s) => !got.has(s)), extra = [...got].filter((s) => !sizes.includes(s));
        if (miss.length || extra.length) problems.push(`${x.f}: ${id} fires at [${[...got]}] but expected [${sizes}]`);
      }
      for (const t of x.has || []) if (!found.some((f) => f.d.includes(t))) problems.push(`${x.f}: no finding says "${t}"`);
      for (const t of x.not || []) if (found.some((f) => f.d.includes(t))) problems.push(`${x.f}: a finding says "${t}", which is false here`);
      for (const w of x.warns || []) if (!warn.some((f) => f.id === w)) problems.push(`${x.f}: warn ${w} did not fire`);
      if (x.warns && !x.ids.length && block.length) problems.push(`${x.f}: a warn fixture fires a block id: ${ids}`);
      console.log(`${x.f}: block [${ids}] warn [${[...new Set(warn.map((f) => f.id))]}]`);
    }
  } finally { b.close(); }
  // Served pages that must be refused, never checked: each is green as far as it is seen, so a run that checks it passes.
  // Each runs in its own browser (a page that blocks its main thread can stall the tab for good) under a watchdog, so a
  // checker that hangs on it fails here instead of hanging the gate (Codex P1s on 6ba433f4 and e048560c).
  // Only the two cases whose refusal is a load timeout get the short 2 s limit; every other case loads under the normal
  // 15 s one, so a machine busy with other gates cannot turn a slow load into the wrong refusal.
  const PAGE = '<!doctype html><html lang="en"><head><title>Served</title><meta name="viewport" content="width=device-width"></head><body><main><h1>Served</h1><p>Part one.</p>';
  const SERVED = [
    // the load never ends: the red part (an image with no alt) comes only after the stall
    { n: 'stalled page', re: /cannot load/, loadMs: 2000, h: (req, res) => { res.writeHead(200, { 'Content-Type': 'text/html' }); res.write(PAGE + ' '.repeat(4096)); const t = setTimeout(() => res.end('<img src="me.png" width="40" height="40"></main></body></html>'), 30000); req.on('close', () => clearTimeout(t)); } },
    // the server takes the connection and never sends the response headers, so Page.navigate itself never returns
    { n: 'no response headers', re: /cannot load/, loadMs: 2000, h: () => {} },
    // the page loads, then blocks its main thread, so every evaluation after it waits for ever. The block starts on the
    // checker's own signal, the first read of readyState that says complete, never on a clock: blocking 100 ms after load
    // raced the readiness poll, and a loaded machine saw the block first and read it as a load failure (#964, #965, #966)
    { n: 'main thread blocked', re: /did not answer/, h: (req, res) => { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(PAGE + '<script>const rs = Object.getOwnPropertyDescriptor(Document.prototype, "readyState").get; Object.defineProperty(document, "readyState", { get() { const s = rs.call(this); if (s === "complete") setTimeout(() => { for (;;) {} }, 0); return s; } });</script></main></body></html>'); } },
    // an HTTP error is a successful navigation to Chromium; the styled error page would pass every check
    { n: 'HTTP 404 page', re: /HTTP 404/, h: (req, res) => { res.writeHead(404, { 'Content-Type': 'text/html' }); res.end(PAGE + '</main></body></html>'); } },
    { n: 'HTTP 500 page', re: /HTTP 500/, h: (req, res) => { res.writeHead(500, { 'Content-Type': 'text/html' }); res.end(PAGE + '</main></body></html>'); } },
    // the same page with a 200 is checked and passes: the HTTP check refuses only an error status
    { n: 'HTTP 200 page', green: true, h: (req, res) => { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(PAGE + '</main></body></html>'); } },
  ];
  for (const x of SERVED) {
    if (x.green) ngreen++; else nred++;
    const srv = createServer(x.h); await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    const bs = await launch(chrome, { evMs: 3000 });
    let res, dog;
    try {
      const url = `http://127.0.0.1:${srv.address().port}/page.html`;
      const watchdog = new Promise((r) => { dog = setTimeout(() => r('hung'), 30000); });
      try { res = await Promise.race([checkPage(bs, url, { sizes: [[1440, 900]], only: ['alt', 'title', 'h1', 'main'], loadMs: x.loadMs || 15000 }, axeSrc, {}), watchdog]); }
      catch (e) { res = e; }
    } finally { clearTimeout(dog); bs.close(); srv.closeAllConnections?.(); srv.close(); }
    const got = res === 'hung' ? 'a hang past 30 s' : res instanceof Error ? 'error "' + res.message + '"' : res.length + ' findings';
    if (x.green) { if (!Array.isArray(res) || res.length) problems.push(`${x.n}: expected a clean check, got ${got}`); else console.log(`${x.n}: checked, 0 findings`); }
    else if (!(res instanceof Error) || !x.re.test(res.message)) problems.push(`${x.n}: expected a refusal matching ${x.re}, got ${got}`);
    else console.log(`${x.n}: refused (${res.message})`);
  }
  console.log(`a11y_check fixtures: ${nred} red, ${ngreen} green, ${problems.length} problems`);
  for (const p of problems) console.log('PROBLEM ' + p);
  if (problems.length) return 1;
  console.log('fixtures ok'); return 0;
}

// ---- main -----------------------------------------------------------------------------------------------------------
// ---- shots ----------------------------------------------------------------------------------------------------------
// The eight first-screen PNGs shots.sh promises, taken here in headless Chromium: cmux 2.0 dropped the browser verbs
// shots.sh drove (viewport, goto, eval and screenshot on a surface, and --profile on `browser open`), and headless gives
// exact sizes, a real dark preference and no window in Calvin's way. Dark is set the three ways a page's toggle reads
// it: the emulated preference and #dark (load), then localStorage `theme` and `data-theme`. Exit 1 when a PNG is missing
// or the wrong size. It also exits 1 when the stored `theme` differs after the second load. Such a page resets the
// key on start, so its dark shot would show a light page under a dark name. shots() skips that shot; shots.sh made
// the same check until 19 Dec.
const SHOT_SIZES = [[390, 844], [360, 780], [1440, 900], [1280, 800]];
async function shots(exe, arg, outdir) {
  mkdirSync(outdir, { recursive: true });
  const b = await launch(exe); let bad = 0;
  try {
    for (const [w, h] of SHOT_SIZES) {
      for (const theme of ['light', 'dark']) {
        const url = toUrl(arg);
        await load(b, url, w, h, theme, false);
        await b.ev(`localStorage.setItem('theme','${theme}')`);
        await load(b, url, w, h, theme, false);
        const f = join(outdir, `${w}x${h}-${theme}.png`);
        const stored = await b.ev(`localStorage.getItem('theme')`);
        if (stored !== theme) {
          rmSync(f, { force: true });   // drop an older run's PNG, so it cannot stand in for this one
          console.error(`${f}: the theme key reads '${stored}' after the reload, not '${theme}'; no shot taken`); bad++; continue;
        }
        await b.ev(`document.documentElement.dataset.theme='${theme}'; document.documentElement.style.colorScheme='${theme}'; scrollTo(0,0)`);
        await sleep(1000);
        const r = await b.send('Page.captureScreenshot', { format: 'png' });
        const png = Buffer.from(r.result?.data || '', 'base64');
        writeFileSync(f, png);
        const gw = png.length >= 24 ? png.readUInt32BE(16) : 0, gh = png.length >= 24 ? png.readUInt32BE(20) : 0;
        if (gw === w && gh === h) console.log(`${f} ${w}x${h} ok`); else { console.error(`${f} wanted ${w}x${h} got ${gw}x${gh}`); bad++; }
      }
    }
  } catch (e) { console.error('a11y_check --shots: ' + e.message); return 2; } finally { b.close(); }
  if (bad) { console.error(`shots: ${bad} of 8 shots are missing, the wrong size or not taken under their theme`); return 1; }
  console.log(`shots: 8 shots in ${outdir}`); return 0;
}

async function main() {
  const argv = process.argv.slice(2); const opt = { sizes: SIZES_DEFAULT, only: null }; const files = []; let fx = false, chrome, shotDir;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--sizes') { if (opt.sizes !== SIZES_PHONES) opt.sizes = SIZES_ALL; }
    else if (a === '--phones') opt.sizes = SIZES_PHONES;
    else if (a === '--fixtures') fx = true;
    else if (a === '--only') {
      // an unknown or empty id would make every probe skip and the run pass with nothing checked (Codex P2 on 6ba433f4)
      opt.only = (argv[++i] || '').split(',');
      const bad = opt.only.filter((x) => !PROBE_IDS.includes(x));
      if (bad.length) { console.error(`a11y_check: unknown --only id ${bad.map((x) => '"' + x + '"').join(', ')}; ids: ${PROBE_IDS.join(',')}`); return 2; }
    }
    else if (a === '--chrome') chrome = argv[++i];
    else if (a === '--shots') shotDir = argv[++i];
    else if (a.startsWith('--')) { console.error('usage: a11y_check.mjs [--sizes] [--phones] [--only id,id] <file-or-url>... | --fixtures'); return 2; }
    else files.push(a);
  }
  if (!fx && !files.length) { console.error('usage: a11y_check.mjs [--sizes] [--phones] [--only id,id] <file-or-url>... | --fixtures'); return 2; }
  const exe = findChrome(chrome);
  if (!exe) { console.error('a11y_check: no Chromium found (looked for chrome-headless-shell under ~/Library/Caches/ms-playwright, --chrome and A11Y_CHROME); nothing was checked'); return 2; }
  if (shotDir !== undefined) {
    if (!shotDir || files.length !== 1) { console.error('usage: a11y_check.mjs --shots <outdir> <file-or-url>'); return 2; }
    return shots(exe, files[0], shotDir);
  }
  if (!existsSync(AXE_PATH)) { console.error('a11y_check: vendored axe-core missing at ' + AXE_PATH); return 2; }
  if (fx) return fixtures(exe);
  const b = await launch(exe); const axeSrc = readFileSync(AXE_PATH, 'utf8'); let blocks = 0;
  console.log(`a11y_check: sizes ${opt.sizes.map(([w, h]) => w + 'x' + h).join(' ')}${opt.only ? '; only ' + opt.only.join(',') : ''}`);
  try {
    for (const f of files) {
      for (const x of await checkPage(b, f, opt, axeSrc, {})) { console.log(line(x)); if (x.level === 'block') blocks++; }
    }
  } catch (e) { console.error('a11y_check: ' + e.message); return 2; } finally { b.close(); }
  console.log(blocks ? `a11y_check: ${blocks} block finding${blocks > 1 ? 's' : ''}` : 'a11y_check: no block findings');
  return blocks ? 1 : 0;
}

process.exit(await main());
