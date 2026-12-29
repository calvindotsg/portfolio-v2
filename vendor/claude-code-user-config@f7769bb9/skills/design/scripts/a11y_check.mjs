#!/usr/bin/env node
// Layer D and the rendered signs of plans/design-orchestration.md section 3, on built pages, in headless Chromium over CDP.
// Node built-ins only (global WebSocket and fetch); no npm install. axe-core is vendored in ../vendor/axe-core/.
//
//   a11y_check.mjs [--sizes] [--phones] [--only id,id] [--chrome PATH] <file-or-url>...
//   a11y_check.mjs ... --beside <file-or-url>   a sibling page: only its head band is read, for S32 (repeat for more)
//   a11y_check.mjs --fixtures           red fixtures fire their own ids and no other block id; green ones fire none
//   a11y_check.mjs --fixtures s31 s32   only the fixtures whose name starts so; it never says "fixtures ok"
//   a11y_check.mjs --shots <outdir> <file-or-url>   the eight first-screen PNGs (390x844, 360x780, 1440x900, 1280x800, light and dark)
//
// Default sizes 1440x900 and 390x844; --sizes adds 1280x800 and 360x780; --phones adds those and 440x956, 430x932 and
// 393x852 (every phone width of his checks). The first line names the sizes run, so a saved output shows them (the
// sign-off gate reads it). Themes: light and dark (prefers-color-scheme is
// emulated; a file or http URL with no hash also gets #dark in dark, which the mockups read).
// One line per finding:  <id> <level> <WxH> <theme> <file>: <detail>.  Exit 1 on any block finding, 0 otherwise, 2 when
// no Chromium is found or the page cannot be loaded (no answer by the deadline, or an HTTP 4xx or 5xx).
// Levels: block, warn, review (axe "needs review", for the reviewer).
// Ids: axe, keyboard, motion, alt, title, h1, main, S21, S23, S24, S26, S31, S32, S38, S39, S40, S42 (block); S36, S37 (warn).
// Layout, structure, S26, S38 and S36/S37 checks run in the light theme only (the layout does not change with the theme);
// axe, keyboard and motion run in both.
import { readFileSync, existsSync, rmSync, mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createServer } from 'node:http';
import { sleep, findChrome, launch as open, toUrl, load, SETTLE, SETTLE_MS, textSize, pool, cutText } from './cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const AXE_PATH = join(HERE, '..', 'vendor', 'axe-core', 'axe.min.js');
const SIZES_DEFAULT = [[1440, 900], [390, 844]];
const SIZES_ALL = [[1440, 900], [1280, 800], [390, 844], [360, 780]];
// --phones: the phone widths of his checks (record 8bffc396 and its widening, 16 Dec): 440, 430, 393, 390 and 360
const SIZES_PHONES = [[1440, 900], [1280, 800], [440, 956], [430, 932], [393, 852], [390, 844], [360, 780]];
const PHONE_WIDTHS = [440, 430, 393, 390, 360];
const launch = (exe, o = {}) => open(exe, { onNew: MOVE_REC, ...o });   // S40 notes the moves of each load

// A press must not leave the page: a tab that is a link to another document would end the run. The listener runs after the
// page's own, so a router that handles the press itself is left alone; only a link the browser would follow is stopped.
const STAY_HERE = `window.__away ??= (addEventListener('click', (ev) => { const a = !ev.defaultPrevented && ev.target.closest && ev.target.closest('a[href],area[href]'); if (!a) return;
  const to = new URL(a.getAttribute('href'), document.baseURI);
  if (to.protocol !== 'javascript:' && to.href.split('#')[0] !== location.href.split('#')[0]) { ev.preventDefault(); window.__away++; } }), 0);`;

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
  // :disabled also reads a <fieldset disabled> around the control (#939, fixture a11y-disabled-fieldset-green.html).
  // checkVisibility() is false inside a closed <details> (its content is content-visibility: hidden), where getClientRects
  // still reports a box: those links are no Tab stop until it opens (fixture a11y-closed-details-green.html)
  const list = [...document.querySelectorAll(sel)].filter((e) => !e.matches(':disabled') && e.tabIndex >= 0 && e.getClientRects().length && e.checkVisibility({ visibilityProperty: true }) && !e.closest('[inert]'));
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
    // the content is the visible element children and the box's own text lines: an item whose only tag is a leading
    // <b> holds its text in a text node, and measuring the <b> alone read the rest of the item as empty
    for (const k of kids) {
      const ch = [...k.children].filter((x) => vis(x)); if (!ch.length) continue;
      const r = k.getBoundingClientRect(), ks = getComputedStyle(k);
      const rs = ch.map((x) => x.getBoundingClientRect());
      for (const n of k.childNodes) if (n.nodeType === 3 && n.nodeValue.trim()) { const rg = document.createRange(); rg.selectNodeContents(n); for (const q of rg.getClientRects()) if (q.width > 1 && q.height > 1) rs.push(q); }
      const b = Math.max(...rs.map((x) => x.bottom)), t0 = Math.min(...rs.map((x) => x.top));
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
    if (!document.querySelector('meta[name="viewport"]')) out.S21.push('no viewport meta: desktop layout of ' + W + 'px shrunk onto the ' + DW + 'px phone');
    else if (W > DW + 1) out.S21.push('the page is wider than the phone: it zoomed out to ' + W + 'px on ' + DW + 'px (S42 names the part)');
    const txt = (e) => e.textContent.replace(/\\s+/g, ' ').trim();
    const level = (k) => { const t = k.map((c) => c.getBoundingClientRect().top); return Math.max(...t) - Math.min(...t) <= 6; };
    const rowOf = (p) => {   // visible children of p that sit on one line, side by side, each holding text
      const k = [...p.children].filter((c) => vis(c) && getComputedStyle(c).position !== 'absolute' && txt(c));
      if (k.length < 3) return null;
      return level(k) ? k : null;
    };
    // a table row whose cells stack on a phone (display: block) is no row of columns (#939, s21-stacked-table-green.html);
    // one that stacks in part counts by its longest line of cells (Codex on #1146, s21-part-stacked-table-red.html)
    const cells = (tr) => {
      const k = [...tr.children].filter(vis), top = (c) => c.getBoundingClientRect().top;
      return k.map((a) => k.filter((c) => top(c) >= top(a) && top(c) - top(a) <= 6)).reduce((m, g) => (g.length > m.length ? g : m), []);
    };
    // columns: 3 or more text cells side by side in each of 3 or more sibling rows (a table, or rows of a grid)
    const seen = new Set();
    for (const p of document.querySelectorAll('body *')) {
      const rows = [...p.children].filter((c) => vis(c) && (c.children.length >= 3 || c.matches('tr')));
      const grp = {};
      for (const r of rows) { const key = r.tagName + '.' + (typeof r.className === 'string' ? r.className.split(/\\s+/)[0] : ''); (grp[key] ||= []).push(r); }
      for (const g of Object.values(grp)) {
        if (g.length < 3) continue;
        const rr = g.map((r) => { const k = r.matches('tr') ? cells(r) : rowOf(r); return k && k.length >= 3 && !k.every((c) => c.matches('a,button,.chip,summary,i,svg,img')) ? k : null; }).filter(Boolean);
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

// ---- S38 text crowding an image, S26 the theme toggle and its clear space ----------------------------------------------
// Text is measured by its line boxes: each visible text node's Range.getClientRects (the TreeWalker walk of hallmark's
// gate 72 in sloplint-render.mjs), never the element's box, so a short line beside a photo reads where it really ends.
const SPACE = `(async () => {
  ${LAB}
  const W = window.__devW || innerWidth, out = { S38: [], S26: [] };
  const vc = new Map();
  // a flat box hides only what it can cut: the walk goes up by outside(), below
  const vis = (e) => { if (vc.has(e)) return vc.get(e); let v = !!e.getClientRects().length && e.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true, opacityProperty: true }); for (let a = e; v && a && a !== document.body; a = outside(a)) { const r = a.getBoundingClientRect(), c = getComputedStyle(a); if ((r.width <= 2 || r.height <= 2) && c.overflow !== 'visible') v = false; } vc.set(e, v); return v; };
  // the overflow boxes that cut an element's content, itself first: [box, overflowX, overflowY]. A fixed box is cut by
  // none of the boxes above it (its frame is the screen).
  const ac = new Map(), rc = new Map();
  const rect = (e) => { if (!rc.has(e)) rc.set(e, e.getBoundingClientRect()); return rc.get(e); };
  // an ancestor that is a fixed box's containing block: its clip and the boxes above it still cut the fixed box
  // (the CSS Transforms, Filter, Containment and Will Change rules: a transform or one of translate, rotate, scale;
  // preserve-3d; content-visibility auto or hidden; a size container, never a scroll-state one)
  const holdsFixed = (c) => c.transform !== 'none' || c.translate !== 'none' || c.rotate !== 'none' || c.scale !== 'none' || c.transformStyle === 'preserve-3d' || c.perspective !== 'none' || c.filter !== 'none' || (c.backdropFilter || 'none') !== 'none' || /paint|layout|strict|content/.test(c.contain) || /auto|hidden/.test(c.contentVisibility || '') || /transform|translate|rotate|scale|perspective|filter/.test(c.willChange) || /size/.test(c.containerType || '');
  // an absolute box's containing block is one of those too, or any positioned ancestor
  const home = (e, abs) => { for (let a = e.parentElement; a && a !== document.body && a !== document.documentElement; a = a.parentElement) { const c = getComputedStyle(a); if (holdsFixed(c) || (abs && c.position !== 'static')) return a; } return null; };
  const fixedHome = (e) => home(e, false);
  // the box above e whose clip can cut e itself: its parent, or for a fixed or absolute e its containing block (none:
  // the screen or the page). The boxes between the two do not cut it (Codex P2 on 61f42be1).
  const outside = (e) => { const p = getComputedStyle(e).position; return p === 'fixed' || p === 'absolute' ? home(e, p === 'absolute') : e.parentElement; };
  const within = (a, e) => { for (let x = e; x; x = outside(x)) if (x === a) return true; return false; };   // e scrolls with a
  const clippers = (e) => { if (!e || e === document.body || e === document.documentElement) return []; if (ac.has(e)) return ac.get(e); const c = getComputedStyle(e); let r = clippers(outside(e)); if (c.overflowX !== 'visible' || c.overflowY !== 'visible') r = [[e, c.overflowX, c.overflowY], ...r]; ac.set(e, r); return r; };
  // the part of the screen where the content of e can show beside other: hidden and clip always cut (a carousel's
  // hidden slides); a scroll container (auto, scroll) cuts only when it does not also hold other, since two things in
  // one scroll container scroll into view together. With no other, every scroll container cuts (what shows at load).
  const clipFor = (e, other) => { const r = { left: -1e9, top: -1e9, right: 1e9, bottom: 1e9 };
    for (const [a, ox, oy] of clippers(e)) { const sh = !!other && within(a, other), b = rect(a);
      if (/hidden|clip/.test(ox) || (!sh && /auto|scroll/.test(ox))) { r.left = Math.max(r.left, b.left); r.right = Math.min(r.right, b.right); }
      if (/hidden|clip/.test(oy) || (!sh && /auto|scroll/.test(oy))) { r.top = Math.max(r.top, b.top); r.bottom = Math.min(r.bottom, b.bottom); } }
    return r; };
  const cut = (q, c) => ({ left: Math.max(q.left, c.left), top: Math.max(q.top, c.top), right: Math.min(q.right, c.right), bottom: Math.min(q.bottom, c.bottom) });
  const some = (q) => q.right - q.left > 1 && q.bottom - q.top > 1;
  // every line of text: [rect, host element], uncut. Each check cuts a line by clipFor(host, the thing it is measured
  // against): the host's own overflow clip counts too (a paragraph cut to one line by overflow:hidden), and a line cut
  // part way is measured by its visible part only.
  const lines = []; const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let t = tw.nextNode(); t; t = tw.nextNode()) {
    const h = t.parentElement; if (!t.nodeValue.trim() || !h || h.closest('script,style,noscript,template,svg') || !vis(h)) continue;
    const rg = document.createRange(); rg.selectNodeContents(t);
    for (const q of rg.getClientRects()) if (q.width > 1 && q.height > 1) lines.push([{ left: q.left, top: q.top, right: q.right, bottom: q.bottom }, h]);
  }
  // the gap between two boxes: 0 or less when they touch or overlap, else the straight-line distance between them
  const gap = (a, b) => { const dx = Math.max(a.left - b.right, b.left - a.right), dy = Math.max(a.top - b.bottom, b.top - a.bottom); return dx <= 0 && dy <= 0 ? Math.max(dx, dy) : Math.hypot(Math.max(dx, 0), Math.max(dy, 0)); };
  const where = (q, b) => q.top >= b.bottom - 0.5 ? 'below' : q.bottom <= b.top + 0.5 ? 'above' : q.left >= b.right - 0.5 ? 'right of' : q.right <= b.left + 0.5 ? 'left of' : 'on';
  const snip = (h) => '"' + h.textContent.trim().replace(/\\s+/g, ' ').slice(0, 24) + '"';
  // ---- S38: an image is an img, a picture, an svg with role img, a video or canvas, or a box with a background image;
  // 48px or more each way, so an icon beside its label is not one. Its extent is the union of the box and each outer
  // box-shadow layer (offset plus spread; the blur is a soft edge and not counted), as the eye reads photo plus plate.
  const need = W <= 900 ? 16 : 20;
  const split = (s) => (s.match(/(?:"(?:\\\\.|[^"])*"|\\((?:"(?:\\\\.|[^"])*"|[^()"]|\\([^()]*\\))*\\)|[^,("])+/g) || []).map((x) => x.trim());   // on its top-level commas
  // the own size of each picture drawn as a no-repeat background: layer -> [width, height]. None for one that does not
  // load, or an SVG with no size of its own (createImageBitmap refuses it), which is drawn as large as its box.
  const natural = new Map();
  await Promise.all([...new Set([...document.querySelectorAll('body *')].flatMap((e) => { const c = getComputedStyle(e); return c.backgroundImage.includes('url(') && c.backgroundRepeat.includes('no-repeat') ? split(c.backgroundImage).filter((l) => /^url\\(/.test(l)) : []; }))].map(async (layer) => {
    const im = new Image(); im.src = layer.replace(/^url\\("?|"?\\)$/g, '').replace(/\\\\(.)/g, '$1');
    const late = new Promise((r) => setTimeout(r, 5000));
    await Promise.race([late, (async () => { try { await im.decode(); (await createImageBitmap(im)).close(); natural.set(layer, [im.naturalWidth, im.naturalHeight]); } catch {} })()]);
  }));
  // a background is a picture when one url() layer can cover the box: not a form control's chevron or search icon, and not
  // a no-repeat layer drawn under 48px one way. An auto size is the picture's own (Codex P2 on 61f42be1).
  const pictured = (e) => { if (e.matches('input,select,textarea')) return false;
    const c = getComputedStyle(e);
    const size = split(c.backgroundSize), rep = split(c.backgroundRepeat), box = e.getBoundingClientRect();
    return split(c.backgroundImage).some((layer, i) => { if (!/^url\\(/.test(layer)) return false;
      if (rep[i % rep.length] !== 'no-repeat') return true;
      const [w, h = 'auto'] = size[i % size.length].split(' '), own = natural.get(layer);
      if (w === 'cover') return true;
      if (w === 'contain') { const k = own ? Math.min(box.width / own[0], box.height / own[1]) : Infinity; return !own || (k * own[0] >= 48 && k * own[1] >= 48); }
      const px = (v, of) => (v.endsWith('%') ? parseFloat(v) / 100 * of : v.endsWith('px') ? parseFloat(v) : Infinity);
      let x = px(w, box.width), y = px(h, box.height);
      if (own && w === 'auto') x = h === 'auto' ? own[0] : y * own[0] / own[1];
      if (own && h === 'auto') y = w === 'auto' ? own[1] : x * own[1] / own[0];
      return x >= 48 && y >= 48; }); };
  const imgs = [...document.querySelectorAll('body *')].filter((e) => (e.matches('img,video,canvas,svg[role="img"]') || (e.matches('picture') && !e.querySelector('img')) || pictured(e)) && vis(e));
  const near38 = new Map();   // text host -> its closest image finding, so a host crowding an image and its wrapper is one
  for (const im of imgs) {
    const b = im.getBoundingClientRect(); if (b.width < 48 || b.height < 48 || !some(cut(b, clipFor(outside(im), im)))) continue;
    const S = { left: b.left, top: b.top, right: b.right, bottom: b.bottom }, plates = [];   // plates: [box, its shadow's extent]
    // the image's own shadow, then each wrapper's: a picture around it, or any box that equals the image's within 1px
    const boxes = [[im, b]];
    for (let a = im.parentElement; a && a !== document.body; a = a.parentElement) {
      const ab = a.getBoundingClientRect();
      const same = Math.abs(ab.left - b.left) <= 1 && Math.abs(ab.top - b.top) <= 1 && Math.abs(ab.right - b.right) <= 1 && Math.abs(ab.bottom - b.bottom) <= 1;
      if (!same && !a.matches('picture')) break; boxes.push([a, ab]);
    }
    for (const [el, eb] of boxes) for (const layer of getComputedStyle(el).boxShadow.split(/,(?![^(]*\\))/)) {
      if (/inset|none/.test(layer)) continue;
      const n = (layer.replace(/(rgba?|hsla?|oklch|oklab|lab|lch|hwb|color)\\([^)]*\\)/g, '').match(/-?[\\d.]+px/g) || []).map(parseFloat);
      if (n.length < 2) continue; const [dx, dy, , sp = 0] = n;
      if (dx === 0 && dy === 0 && sp > 48) continue;   // a scrim (0 0 0 100vmax dims the page), not a plate behind the photo
      const x = { left: eb.left + dx - sp, top: eb.top + dy - sp, right: eb.right + dx + sp, bottom: eb.bottom + dy + sp }; plates.push([el, x]);
      S.left = Math.min(S.left, x.left); S.top = Math.min(S.top, x.top); S.right = Math.max(S.right, x.right); S.bottom = Math.max(S.bottom, x.bottom);
    }
    const worst = new Map();   // host element -> [gap, line, image extent, a shadow counted]
    for (const [q, h] of lines) {
      if (im.contains(h)) continue;                            // text set on its own background image
      if (gap(q, S) >= need - 0.5) continue;                   // cutting only moves the two apart: far before, far after
      // what shows of each beside the other: the line cut by its clips, the image and each shadow cut by the clips of
      // the box that casts it (a frame with overflow:hidden cuts the photo's shadow away)
      const r = cut(q, clipFor(h, im)); if (!some(r)) continue;
      const P = cut(b, clipFor(outside(im), h)); if (!some(P)) continue;
      const V = { ...P };   // what shows of the photo itself, before its shadows: a crop moves its edge in
      let sh = false;
      for (const [el, x] of plates) { const c = cut(x, clipFor(outside(el), h)); if (!some(c)) continue;
        if (c.left < P.left - 0.5 || c.top < P.top - 0.5 || c.right > P.right + 0.5 || c.bottom > P.bottom + 0.5) sh = true;
        P.left = Math.min(P.left, c.left); P.top = Math.min(P.top, c.top); P.right = Math.max(P.right, c.right); P.bottom = Math.max(P.bottom, c.bottom); }
      const cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2;
      if (cx > V.left && cx < V.right && cy > V.top && cy < V.bottom) continue;   // a line set over the photo is another sign's job
      const g = gap(r, P); if (g >= need - 0.5) continue;
      if (!worst.has(h) || g < worst.get(h)[0]) worst.set(h, [g, r, P, sh]);
    }
    for (const [h, [g, q, P, sh]] of worst) if (!near38.has(h) || g < near38.get(h)[0]) near38.set(h, [g, lab(im) + ': ' + lab(h) + ' ' + snip(h) + ' ' + (g <= 0 ? 'touches' : Math.round(g * 10) / 10 + 'px ' + where(q, P)) + ' the image' + (sh ? ' and its shadow' : '') + ', needs ' + need + 'px at ' + W + ' wide']);
  }
  for (const [, [, d]] of near38) out.S38.push(d);
  // ---- S26: a page with a manual theme switch ([data-theme] in a stylesheet) shows its toggle, and no other line of
  // text or control sits within 16px of it (his 28 Nov 09:02 note, record 5ceccd1d)
  // themed: a selector in the list starts with the exact [data-theme] attribute (not data-theme-color), alone or right
  // after :root, html or body, bare or as any argument of :where(), :is() or :not(); a component's '.card [data-theme]'
  // alone does not theme the page
  const pageTheme = /^(:root|html|body)?\\[data-theme\\s*[\\]=~|^$*]/;
  // split a selector list on its top-level commas (a comma inside :where(...) or [...] stays)
  const args = (s) => { const r = []; let d = 0, k = 0; for (let i = 0; i < s.length; i++) { const ch = s[i]; if (ch === '(' || ch === '[') d++; else if (ch === ')' || ch === ']') d--; else if (ch === ',' && d === 0) { r.push(s.slice(k, i)); k = i + 1; } } r.push(s.slice(k)); return r.map((x) => x.trim()); };
  const themes = (x) => { if (pageTheme.test(x)) return true; const m = x.match(/^(?::root|html|body)?:(?:where|is|not)\\(/); if (!m) return false;
    let d = 1, i = m[0].length; for (; i < x.length && d; i++) { if (x[i] === '(') d++; else if (x[i] === ')') d--; }
    return args(x.slice(m[0].length, i - 1)).some(themes); };
  let themed = false;
  for (const sh of document.styleSheets) { let rules; try { rules = sh.cssRules; } catch { continue; } const walk = (rs) => { for (const r of rs) {
    if (r.styleSheet) { let inner = []; try { inner = r.styleSheet.cssRules; } catch {} walk(inner); }   // an @import: its rules are in no other list
    if (r.selectorText && args(r.selectorText).some(themes)) themed = true; if (r.cssRules) walk(r.cssRules); } }; walk(rules); if (themed) break; }
  if (themed) {
    const mode = /\\b(system|auto|automatic|device|default|os)\\b/i;   // the third choice of a switch
    const named = /\\b(theme|dark|light)\\b|colou?r.?scheme|theme-?toggle/i;
    // its name: id, aria-label, title, text, label elements and the text of each aria-labelledby id (hidden ones too)
    const byIds = (e) => (e.getAttribute('aria-labelledby') || '').split(/\\s+/).filter(Boolean).map((i) => (document.getElementById(i) || {}).textContent || '');
    const nameOf = (e) => [e.id, e.getAttribute('aria-label'), e.title, e.textContent, ...[...(e.labels || [])].map((l) => l.textContent), ...byIds(e)].join(' ');
    // shown: visible, inside the page's width and its scroll height (a drawer translated off screen is not), and not
    // wholly cut by an overflow hidden or clip ancestor. A scroll container (auto, scroll) shows what lies in its
    // scrollable area (from its scroll origin: a left-to-right box never scrolls to content left of its start), so the
    // toggle must lie there and the container itself must be on the page. A fixed box (or one inside a fixed drawer)
    // does not move with the page: it must lie inside the screen itself, not the page's scroll height.
    const onPage = (e) => { const b0 = e.getBoundingClientRect(); const r = { left: b0.left, top: b0.top, right: b0.right, bottom: b0.bottom };
      let fixed = false;
      for (let a = e; a && a !== document.documentElement; a = outside(a)) {
        const c = getComputedStyle(a); if (a !== e && /auto|scroll/.test(c.overflowX + ' ' + c.overflowY)) break;
        if (c.position === 'fixed') { fixed = !fixedHome(a); break; } }
      for (let a = outside(e); a && a !== document.body && a !== document.documentElement; a = outside(a)) {
        const c = getComputedStyle(a), b = a.getBoundingClientRect();
        if (/hidden|clip/.test(c.overflowX)) { r.left = Math.max(r.left, b.left); r.right = Math.min(r.right, b.right); }
        if (/hidden|clip/.test(c.overflowY)) { r.top = Math.max(r.top, b.top); r.bottom = Math.min(r.bottom, b.bottom); }
        if (r.right <= r.left || r.bottom <= r.top) return false;
        if (/auto|scroll/.test(c.overflowX + ' ' + c.overflowY)) {
          const x0 = b.left + a.clientLeft - a.scrollLeft - (c.direction === 'rtl' ? a.scrollWidth - a.clientWidth : 0), y0 = b.top + a.clientTop - a.scrollTop;
          if (r.right <= x0 || r.left >= x0 + a.scrollWidth || r.bottom <= y0 || r.top >= y0 + a.scrollHeight) return false;
          return onPage(a);
        }
      }
      if (fixed) return r.right > 0 && r.left < W && r.bottom > 0 && r.top < innerHeight;
      const de = document.documentElement, B = Math.max(de.scrollHeight, innerHeight) - scrollY;
      return r.right > 0 && r.left < W && r.bottom > -scrollY && r.top < B; };
    const shown = (e) => vis(e) && onPage(e);
    // what the eye sees of a toggle: itself, or a label of it when the control is moved off screen and the label is the switch
    const face = (e) => shown(e) ? e : [...(e.labels || [])].find((l) => shown(l));
    const cands = [...document.querySelectorAll('button,[role="button"],[role="switch"],input[type="checkbox"]')].filter((e) => named.test(nameOf(e)));
    const tgs = cands.filter((e) => face(e)), seen = new Set();   // seen: one line for a finding two toggles share
    if (!cands.length) out.S26.push('the page has a [data-theme] switch and no theme toggle (a button, switch or checkbox named for the theme)');
    else if (!tgs.length) out.S26.push('the theme toggle ' + lab(cands[0]) + ' is not visible at ' + W + ' wide');
    for (const tg of tgs) {
      // every toggle that shows: each line and control is measured by what shows of it beside the toggle: cut by its clips, where a scroll
      // container that also holds the toggle does not cut (both scroll into view together; a hidden slide stays cut)
      const near = [];
      // the buttons of one switch (Light, Dark, System) are one toggle: those under one parent or role="group", where the
      // group or at least two of its buttons are named for the theme. One theme button does not take its neighbours in.
      const group = tg.closest('[role="group"],[role="radiogroup"],fieldset') || tg.parentElement;
      const peers = [...group.querySelectorAll('button,[role="button"],[role="radio"]')];
      const groupNamed = group.matches('[role="group"],[role="radiogroup"],fieldset') && named.test([group.getAttribute('aria-label'), ...byIds(group), (group.querySelector('legend') || {}).textContent].join(' '));
      const one = [...group.children].every((k) => k.matches('button,[role="button"],[role="radio"],input,label,legend')) && (peers.filter((e) => named.test(nameOf(e))).length >= 2 || groupNamed);
      const own = [tg, ...(tg.labels || []), ...(one ? peers : [])];
      // the space is measured from this button and from each other one of the switch (Codex P2 on 61f42be1). In a group
      // with no name, a button that names no mode may be a Menu beside the switch: it is not measured from.
      const faces = [...new Set([face(tg), ...(one ? peers.filter((e) => groupNamed || mode.test(nameOf(e))).map(face) : [])])].filter(Boolean);
      for (const fc of faces) { const t = fc.getBoundingClientRect();
      for (const [q, h] of lines) { if (own.some((o) => o.contains(h))) continue; if (gap(q, t) >= 15.5) continue; const r = cut(q, clipFor(h, fc)); if (!some(r)) continue; const T = cut(t, clipFor(fc, h)); if (!some(T)) continue; const g = gap(r, T); if (g < 15.5) near.push([g, lab(h) + ' ' + snip(h)]); }
      const ctl = 'a[href],button,input,select,textarea,summary,[tabindex],[role="button"]';
      for (const c of document.querySelectorAll(ctl)) { if (own.some((o) => o === c || o.contains(c)) || c.contains(tg) || !vis(c)) continue; const r = cut(c.getBoundingClientRect(), clipFor(outside(c), fc)); if (!some(r)) continue; const T = cut(t, clipFor(fc, c)); if (!some(T)) continue; const g = gap(r, T); if (g < 15.5) near.push([g, 'control ' + lab(c)]); }
      }
      for (const [g, d] of near.sort((a, c) => a[0] - c[0])) { if (seen.has(d)) continue; seen.add(d); out.S26.push('theme toggle: ' + d + ' ' + (g <= 0 ? 'touches it' : Math.round(g * 10) / 10 + 'px from it') + ', needs 16px'); }
    }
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
// S31, first part, the arrow: links of one kind (items of one container, the same item tag and the same first two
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

// S31, the other parts: a part shown on one item of a kind is on every item of it (plan section 3, records 3b46e995 and
// af752e4d; miss 2026-12-27-design-block-sign-check-never-built-01, seven patch cards with no link).
// Result cards (on calvin.sg the finisher `article.patch` and the `article.unearned` whose word is DNF, not Booked; in his mockups `article.done` and
// `article.dnf`; anywhere data-same-parts="result") are one kind whose shared parts are
// known, so a lone card on a page is checked too: name, date, place, the Official and Recorded rows, the Results and
// Strava links. Where the race record holds no value the card names the part in data-none ("official results"); a card
// that names a part and shows it as well is a finding, so the marker cannot hide a part that is there. The splits, the
// flag line and the large distance belong to the finisher and are not compared. `.dz-mini` is a specimen of the art only,
// and so is an `article.patch.alone` (calvin.sg/design/) that holds its `.face` and nothing else: with a record in it, or
// without the class, it is a result card.
// Any other kind is one container, the same item tag and first two classes, or one data-same-parts across the page. Its
// parts are each item's links, its [data-part] elements, and the classed elements that are its direct children. A
// data-same-parts is the page's own word that its items hold the same parts, so one item without a part is a finding (the
// name is long since data-kind is a chart type on calvin.sg, which promises nothing). A kind read from classes is
// a guess: it needs 3 items, and the part on more than half of them. Without that, the design page's samples, which
// differ on purpose (one step of a type ramp each), gave 17 false findings on the page he signed.
// A part inside a closed <details> is on the page: one press shows it.
const PARTS = `(() => {
  ${LAB}
  const out = [];
  const txt = (e) => e.textContent.replace(/\\s+/g, ' ').trim();
  const shown = (e) => { for (let d; (d = e.parentElement && e.parentElement.closest('details:not([open])')) && !(e.closest('summary') && e.closest('summary').parentElement === d);) e = d; return e.getClientRects().length > 0 && e.checkVisibility({ visibilityProperty: true }); };
  const none = (e) => (e.dataset.none || '').trim().split(/[\\s,]+/).filter(Boolean);
  // a part of another kind may be named in two words: "a link"
  const names = (e, k) => (' ' + none(e).join(' ') + ' ').includes(' ' + k + ' ');
  const art = (c) => c.classList.contains('dz-mini') || (c.matches('article.patch.alone') && c.children.length === 1 && c.children[0].classList.contains('face'));
  const cards = [...document.querySelectorAll('article.patch, article.unearned:has(> .dnf), article.done, article.dnf, [data-same-parts="result"]')].filter((c) => !art(c) && shown(c));
  const DATE = /\\d{1,2}(\\s*(–|-|to)\\s*\\d{1,2})?\\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\s+20\\d\\d/i;
  const host = (a) => { try { return new URL(a.href).hostname; } catch { return ''; } };
  const NAMES = ['official', 'recorded', 'results', 'strava'];
  for (const c of cards) {
    const leaves = [...c.querySelectorAll('*')].filter((e) => shown(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()));
    const links = [...c.querySelectorAll('a[href]')].filter((a) => shown(a) && (txt(a) || a.getAttribute('aria-label')));
    const strava = links.filter((a) => /(^|\\.)strava\\.com$/.test(host(a)));
    const name = c.querySelector('.nm, .title-name, b, strong, h2, h3, h4, [data-part="name"]');
    const says = (re) => leaves.some((e) => !e.closest('a') && !e.closest('summary') && re.test(txt(e)));
    const part = {
      name: !!name && shown(name) && !!txt(name),
      date: leaves.some((e) => DATE.test(txt(e))),
      place: [...c.querySelectorAll('.fpl, .country, [data-part="place"]')].some((e) => shown(e) && txt(e)) || leaves.some((e) => /20\\d\\d\\s*·\\s*(?!finisher patch)[A-Z]/.test(txt(e))),
      official: says(/^official\\b/i), recorded: says(/^recorded\\b/i),
      results: links.some((a) => !strava.includes(a) && /\\bresults?\\b/i.test(txt(a) + ' ' + (a.getAttribute('aria-label') || ''))),
      strava: strava.length > 0,
    };
    const said = none(c), who = '"' + (name ? txt(name) : lab(c)).slice(0, 40) + '"' + (c.dataset.month ? ' (' + c.dataset.month + ')' : '');
    const what = { official: 'Official row', recorded: 'Recorded row', results: 'Results link', strava: 'Strava link' };
    const miss = Object.keys(part).filter((k) => !part[k] && !said.includes(k)).map((k) => what[k] || k);
    if (miss.length) out.push('result card ' + who + ' shows no ' + miss.join(', no ') + '; show it, or name it in data-none if the record holds none');
    const both = said.filter((k) => part[k]); if (both.length) out.push('result card ' + who + ' says data-none="' + both.join(' ') + '" and shows it');
    const odd = said.filter((k) => !NAMES.includes(k)); if (odd.length) out.push('result card ' + who + ' has data-none "' + odd.join(' ') + '"; it may name only ' + NAMES.join(', '));
  }
  // every other kind
  const kinds = new Map(); const push = (k, e, where) => { if (!kinds.has(k)) kinds.set(k, { where, items: [] }); kinds.get(k).items.push(e); };
  const cl = (e) => (typeof e.className === 'string' ? e.className : '').trim().split(/\\s+/).filter(Boolean).slice(0, 2).join('.');
  let n = 0;
  for (const p of document.querySelectorAll('body, body *')) {
    n++;
    for (const c of p.children) {
      if (cards.includes(c) || art(c) || c.closest('svg, [aria-hidden="true"]') || !shown(c)) continue;
      if (c.dataset.sameParts) push('data-same-parts ' + c.dataset.sameParts, c, 'data-same-parts ' + c.dataset.sameParts);
      else if (cl(c)) push(n + c.tagName + '.' + cl(c), c, lab(p) + ' > ' + c.tagName.toLowerCase() + '.' + cl(c));
    }
  }
  const partsOf = (e) => { const s = new Map();
    const add = (k, x) => { if (shown(x) && (txt(x) || x.matches('img, svg, [role="img"]'))) s.set(k, 1); };
    for (const a of e.querySelectorAll('a[href]')) add('a link', a);
    for (const x of e.querySelectorAll('[data-part]')) add(x.dataset.part, x);
    for (const x of e.children) if (!x.matches('a, [data-part], [aria-hidden="true"], .sr-only') && cl(x)) add(x.tagName.toLowerCase() + '.' + cl(x).split('.')[0], x);
    return s; };
  for (const { where, items } of kinds.values()) {
    const sure = where.startsWith('data-same-parts ');
    if (items.length < (sure ? 2 : 3)) continue;
    const have = items.map(partsOf);
    for (const k of new Set(have.flatMap((m) => [...m.keys()]))) {
      const lack = items.filter((e, i) => !have[i].has(k) && !names(e, k));
      const has = items.filter((e, i) => have[i].has(k));
      if (lack.length && (sure || has.length * 2 > items.length)) out.push(where + ': ' + has.length + ' of ' + items.length + ' items show ' + k + '; "' + txt(has[0]).slice(0, 24) + '" has it, "' + txt(lack[0]).slice(0, 24) + '" does not');
    }
  }
  return out; })()`;

// S32: sibling pages draw one head band (plan section 3, record 46cc0448): a pixel compare at each size and theme, where
// only the chips that change state may differ. So the state is put on the first link of each nav before the picture is
// taken, and put back after it: a chip whose look changes in any other way is still a difference. Pages are one set when
// their head holds a nav with an aria-current link and the same name (the year pages), or when --beside names them.
// The head is the header above main and, when the page's own nav stands in main beside its h1 (calvin.sg's .year-head), all
// down to the end of the block that holds the two. A nav further down, a pager say, is no part of it.
const HEAD_ON = `(async () => {
  const h = [...document.querySelectorAll('header')].find((e) => !e.closest('main, article, section') && e.getClientRects().length);
  scrollTo(0, 0);
  const undo = []; let key = '';
  const headed = (e) => e.matches('header') || [...e.classList].some((c) => /(^|[-_])head(er)?([-_]|$)/.test(c));
  // the part of main that holds its h1 and a nav right beside it, or null
  const inMain = (nav) => {
    const main = nav.closest('main'), h1 = main.querySelector('h1');
    if (!h1 || h1.contains(nav)) return null;
    let box = nav.parentElement; while (!box.contains(h1)) box = box.parentElement;
    const kid = (e) => [...box.children].find((c) => c.contains(e)), a = kid(h1), n = kid(nav);
    if (box !== main && (headed(box) || (box.children.length === 2 && a === h1 && n === nav))) return [box];
    return a.nextElementSibling === n || n.nextElementSibling === a ? [h1, nav] : null;
  };
  const own = [...document.querySelectorAll('main nav')].filter((n) => n.getClientRects().length && n.querySelector('a[aria-current]')).map((nav) => ({ nav, parts: inMain(nav) })).find((x) => x.parts);
  const band = [...(own ? own.parts : []), ...(h ? [h] : [])];
  for (const nav of [...(own ? [own.nav] : []), ...(h ? h.querySelectorAll('nav') : [])]) {
    const cur = nav.querySelector('a[aria-current]'), first = nav.querySelector('a');
    if (!cur) continue;
    key ||= 'nav ' + (nav.getAttribute('aria-label') || '?');
    if (cur !== first) { const c = [cur.className, first.className, cur.getAttribute('aria-current')];
      const set = (e, cls, v) => { if (cls) e.className = cls; else e.removeAttribute('class'); if (v) e.setAttribute('aria-current', v); else e.removeAttribute('aria-current'); };
      set(cur, c[1], null); set(first, c[0], c[2]); undo.push(() => { set(cur, c[0], c[2]); set(first, c[1], null); }); }
  }
  for (const e of band.flatMap((x) => [x, ...x.querySelectorAll('*')])) if (e.scrollLeft) { const x = e.scrollLeft; e.scrollLeft = 0; undo.push(() => { e.scrollLeft = x; }); }
  window.__headUndo = undo;
  const still = document.createElement('style'); still.textContent = '*, *::before, *::after { transition: none !important; animation: none !important; caret-color: transparent !important; }';
  document.head.append(still); undo.push(() => still.remove());
  // two frames, so the picture shows the swapped state and not the frame before it
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const end = Math.max(0, ...band.map((e) => e.getBoundingClientRect()).filter((r) => r.height).map((r) => r.bottom));
  const canon = document.querySelector('link[rel~="canonical"][href]');
  return { key, canonical: !!canon, href: canon ? canon.href : location.href, at: location.href, box: end ? { x: 0, y: 0, width: innerWidth, height: Math.ceil(end) } : null }; })()`;
const HEAD_OFF = '(() => { for (const f of (window.__headUndo || []).reverse()) f(); })()';
// one address for one page: its canonical link, else where the load led; with no query (a server gives /2025/?v=2 as
// /2025/), no fragment, no index.html, no slash at the end; a file by its real path, also when its canonical link is
// /2025/, which a file reads as a path from the disk's root (Codex on #1306 at 648eb1f5). Pages that only a query tells apart
// need a canonical link each: without one they count as one page, and the run says it had no sibling.
function pageKey(href, canonical, at) {
  const u = new URL(href);
  if (!/^(https?|file):$/.test(u.protocol)) return href;
  if (u.protocol === 'file:') return realpathSync(fileURLToPath(new URL(new URL(at).pathname, 'file://')));
  return u.origin + u.pathname.replace(/\/index\.html?$/, '/').replace(/\/+$/, '') + (canonical ? u.search : '');
}
async function headBand(b) {
  await b.ev(SETTLE, SETTLE_MS + 5000);
  // a phone's scrollbar fades out after a load, so it is in one picture and not in the next (4px at the right edge)
  await b.send('Emulation.setScrollbarsHidden', { hidden: true });
  const h = await b.ev(HEAD_ON);
  let png = null;
  if (h.box) {
    const r = await b.send('Page.captureScreenshot', { format: 'png', clip: { ...h.box, scale: 1 } });
    png = r.result?.data;
    if (!png) throw new Error('S32: no picture of the head band came back');
  }
  await b.ev(HEAD_OFF);
  await b.send('Emulation.setScrollbarsHidden', { hidden: false });
  return { key: h.key, url: pageKey(h.href, h.canonical, h.at), png };
}
// how many pixels of two pictures differ, and where; run on a blank page, so no page's own policy stops the images
const PIXELS = (a, c) => `(async () => {
  const get = async (d) => { const i = new Image(); i.src = 'data:image/png;base64,' + d; await i.decode(); const k = document.createElement('canvas'); k.width = i.width; k.height = i.height; const x = k.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height); };
  const A = await get(${JSON.stringify(a)}), B = await get(${JSON.stringify(c)});
  if (A.width !== B.width || A.height !== B.height) return { size: [A.height, B.height] };
  let n = 0, x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0;
  for (let i = 0; i < A.data.length; i += 4) if (Math.max(Math.abs(A.data[i] - B.data[i]), Math.abs(A.data[i + 1] - B.data[i + 1]), Math.abs(A.data[i + 2] - B.data[i + 2])) > 24) { n++; const p = i / 4, x = p % A.width, y = (p / A.width) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { n, x0, y0, x1, y1 }; })()`;
// heads: one { file, size, theme, key, url, png } for each page, size and theme of the run; beside: --beside was given.
// A page given twice is one page: it is no sibling of its own (Codex P1 on #1306 at 07e86613).
async function headFindings(b, heads, beside) {
  const out = [], sets = new Map(), alone = new Set();
  for (const h of heads) { const s = beside ? 'the pages given' : h.key; if (!s) continue; const k = [s, h.size, h.theme].join('|'); if (!sets.has(k)) sets.set(k, []); if (!sets.get(k).some((x) => x.url === h.url)) sets.get(k).push(h); }
  if (sets.size) await b.send('Page.navigate', { url: 'about:blank' });
  for (const list of sets.values()) {
    const at = (h, level, d) => out.push({ id: 'S32', level, size: h.size, theme: h.theme, file: h.file, d });
    if (list.length < 2) {
      if (!alone.has(list[0].file)) at(list[0], 'review', `the head band was compared with no sibling page (${list[0].key}); add one with --beside <file>; one canonical link, or one address, is one page`);
      alone.add(list[0].file); continue;
    }
    // the head most pages share is the set's own; on a tie, the first page's
    const count = (h) => list.filter((x) => x.png === h.png).length;
    const ref = list.reduce((a, h) => (count(h) > count(a) ? h : a), list[0]);
    if (!ref.png) { at(ref, 'block', 'most pages of the set draw no head band (no header above main, and no nav beside the h1 in it)'); continue; }
    for (const h of list) {
      if (h.png === ref.png) continue;
      if (!h.png) { at(h, 'block', `${h.page} draws no head band; ${ref.page} does`); continue; }
      const r = await b.ev(PIXELS(ref.png, h.png));
      if (r.size) at(h, 'block', `the head band of ${h.page} is ${r.size[1]}px tall; on ${ref.page} it is ${r.size[0]}px`);
      else if (r.n) at(h, 'block', `the head band of ${h.page} differs from ${ref.page} in ${r.n} pixels, from ${r.x0},${r.y0} to ${r.x1},${r.y1}`);
    }
  }
  return out;
}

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
    const went = window.__away; t.click(); await frame();
    if (window.__away > went) { out.push({ level: 'review', d: 'the ' + sp + ' tab is a link to another page; it was not followed, so check that page on its own' }); continue; }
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

// ---- S42: sideways overflow, at 100, 150 and 200% text ---------------------------------------------------------------
// The width is compared with the device's, never innerWidth: a phone zooms out to fit, so innerWidth grows with the
// overflow and their difference reads 0. The text size is the browser's own setting (Page.setFontSizes); a font-size on
// <html> leaves every rem and em media query at the old size, so it tests a page no reader sees. Every <details> is open
// and every tab and radio is pressed, since a hidden part is wide too. Worked examples W26, W28 and W41. The list is read
// again before each press, and a control is known by its name, not its place: a view may draw its tabs anew or move the
// chosen one. After a press the page is measured once its short timers (1 s or less), fetches and finite animations are
// over. PRESS_MS bounds the presses at one text size and QUIET_MS the wait after one; what was not pressed, or was still
// changing, is a review line, never a clean pass (Codex P2s on c11a888b and bc63620).
// Lists and controls are taken in page order. Before each one, the closed lists and hidden tab panels around it are opened
// again, since a part inside a closed one adds no width (Codex P1 on cd7c1f54).
const PRESS_MS = 20000, QUIET_MS = 3000;
const TEXT_SIZES = [[16, 100], [24, 150], [32, 200]];
// In place before the text size changes, so that work the change itself starts is waited for too. The next load clears it.
const TRACK = `(() => { if (window.__s42) return;
  const T = window.setTimeout, C = window.clearTimeout, F = window.fetch;
  const wait = (n) => new Promise((r) => T.call(window, r, n));
  const due = new Set(); let calls = 0;   // what the page still has to do
  window.setTimeout = (f, ms, ...a) => { const id = T.call(window, typeof f === 'function' ? (...x) => { due.delete(id); f.apply(window, x); } : f, ms, ...a); if (typeof f === 'function' && !(ms > 1000)) due.add(id); return id; };
  window.clearTimeout = (id) => { due.delete(id); C.call(window, id); };
  const over = () => T.call(window, () => { calls--; }, 30);   // a fetch is over once its body is in, not its headers
  window.fetch = (...a) => { calls++; return F.apply(window, a).then((r) => { r.clone().arrayBuffer().then(over, over); return r; }, (e) => { over(); throw e; }); };
  const busy = () => due.size || calls || document.getAnimations().some((a) => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime));
  window.__s42 = { wait, busy }; })()`;
const WIDE = `(async () => {
  ${LAB}
  const W = window.__devW, root = document.documentElement, { wait, busy } = window.__s42;
  const quiet = async () => { const t = performance.now(); await wait(60); while (busy()) { if (performance.now() - t > ${QUIET_MS}) return false; await wait(30); } return true; };
  for (const d of document.querySelectorAll('details')) d.open = true;
  const list = (e) => e.localName === 'details';
  const title = (e) => (list(e) ? e.querySelector('summary') : e)?.textContent.trim() || e.labels?.[0]?.textContent.trim() || e.id || e.value || (list(e) ? 'a list' : '');
  // a list is known by its place too: its label may change as it opens ("Show", "Hide")
  const press = () => { const n = {}, l = new Map(); let at = 0; for (const e of document.querySelectorAll('details, [role="tab"], input[type="radio"]')) if (!e.disabled) {
    const k = [list(e) ? at++ : '', e.id, e.name, e.value, e.getAttribute('aria-controls'), title(e)].join('|'); n[k] = (n[k] || 0) + 1; l.set(k + n[k], e); } return l; };
  const tabOf = (p) => [...document.querySelectorAll('[role="tab"]')].find((t) => (p.id && (t.getAttribute('aria-controls') || '').split(/\\s+/).includes(p.id)) || (t.id && (p.getAttribute('aria-labelledby') || '').split(/\\s+/).includes(t.id)));
  const reveal = async (e) => { const up = []; for (let p = e.parentElement; p; p = p.parentElement) up.unshift(p);
    let did = false; for (const p of up) {
      if (list(p) && !p.open) p.open = true;
      else { const t = p.matches('[role="tabpanel"]') && !p.checkVisibility({ visibilityProperty: true }) && tabOf(p); if (!t) continue; t.click(); }
      did = true; if (!await quiet()) moving++; }
    return did; };
  const end = performance.now() + ${PRESS_MS}, known = new Set(), done = new Set();
  let worst = { by: 1 }, moving = 0, first = false, clipped = null, away = 0;
  const name_ = (e) => lab(e) + ' "' + e.textContent.replace(/\\s+/g, ' ').trim().slice(0, 24) + '"';
  const look = (after) => { if (!clipped) { const c = (${cutText})(W)[0]; if (c) clipped = { after, part: name_(c) }; }
    const by = root.scrollWidth - W; if (by <= worst.by) return;
    const cut = (e) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') return true; return false; };
    const past = [...document.querySelectorAll('body *')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().right + scrollX > W + 1 && !cut(e));
    const e = past.filter((x) => !past.some((y) => y !== x && x.contains(y)))[0];
    worst = { by, after, part: e ? name_(e) : 'the page' }; };
  await wait(60); first = !await quiet(); look('');
  let gone = 0;
  for (;;) { const l = press(); for (const k of l.keys()) known.add(k);
    const k = [...l.keys()].find((x) => !done.has(x)); if (!k || performance.now() > end) break;
    let p = l.get(k); done.add(k);
    if (list(p) && p.open && p.checkVisibility()) continue;   // open since the last look, which measured it
    if (await reveal(p)) { p = press().get(k); if (!p) { gone++; continue; } }   // the page may have drawn it anew
    const name = title(p).slice(0, 16), how = list(p) ? ' after opening ' : ' after pressing ';
    const went = window.__away; if (list(p)) p.open = true; else p.click();
    if (window.__away > went) { away++; continue; }
    if (!await quiet()) moving++; look(how + name); }
  return { ...worst, first, moving, clipped, away, left: gone + [...known].filter((k) => !done.has(k)).length }; })()`;
async function wide(b) {
  const out = [];
  await b.ev(STAY_HERE + TRACK);
  for (const [px, pct] of TEXT_SIZES) {
    await textSize(b, px); await sleep(200);
    const r = await b.ev(WIDE);
    if (r.away) out.push({ id: 'S42', level: 'review', d: `${r.away} tabs are links to another page and were not followed at ${pct}% text; check those pages on their own` });
    if (r.left) out.push({ id: 'S42', level: 'review', d: `${r.left} tabs, radios or lists were not opened at ${pct}% text in ${PRESS_MS / 1000} s; look at them by hand` });
    if (r.first) out.push({ id: 'S42', level: 'review', d: `the page was still changing ${QUIET_MS / 1000} s after its lists opened at ${pct}% text; look at it by hand` });
    if (r.moving) out.push({ id: 'S42', level: 'review', d: `the page was still changing ${QUIET_MS / 1000} s after ${r.moving} of the presses at ${pct}% text; look at them by hand` });
    if (r.part) out.push({ id: 'S42', d: `${r.by}px wider than the screen at ${pct}% text${r.after}: ${r.part}` });
    if (r.clipped) out.push({ id: 'S42', d: `text is cut off past the screen edge, and no scroll reaches it, at ${pct}% text${r.clipped.after}: ${r.clipped.part}` });
  }
  await textSize(b, 16);
  return out;
}

// ---- the run ----------------------------------------------------------------------------------------------------------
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
const PROBE_IDS = ['axe', 'keyboard', 'motion', 'alt', 'title', 'h1', 'main', 'S21', 'S23', 'S24', 'S26', 'S31', 'S32', 'S38', 'S36', 'S37', 'S39', 'S40', 'S42'];
// heads: S32 compares pages, so each page's head bands go there and headFindings() reads them after the last page
async function checkPage(b, arg, opt, axeSrc, keep36, heads = []) {
  const url = toUrl(arg), name = basename(arg), found = [];
  const add = (size, theme, list) => { for (const x of list) found.push({ id: x.id, level: x.level || (WARN.has(x.id) ? 'warn' : 'block'), size, theme, file: name, d: x.d }); };
  const want = (id) => !opt.only || opt.only.includes(id);
  for (const [w, h] of opt.sizes) {
    const size = `${w}x${h}`;
    for (const theme of want('axe') || want('keyboard') || want('motion') || want('S32') ? ['light', 'dark'] : ['light']) {
      await load(b, url, w, h, theme, false, opt.loadMs);
      // S40 first, before axe and the Tab walk start transitions of their own
      if (theme === 'light' && want('S40')) add(size, theme, (await b.ev(MOMENT)).map((d) => ({ id: 'S40', d })));
      if (want('S32')) heads.push({ file: name, page: String(arg).split('/').slice(-3).join('/'), size, theme, ...(await headBand(b)) });
      if (want('axe')) add(size, theme, await axe(b, axeSrc));
      if (want('keyboard')) add(size, theme, await keyboard(b, name));
      if (theme === 'light') {
        add(size, theme, (await b.ev(STRUCT)).filter((x) => want(x.id)));
        await b.ev('window.__devW = ' + w);
        const L = await b.ev(LAYOUT);
        for (const id of ['S21', 'S23', 'S24']) if (want(id)) add(size, theme, L[id].map((d) => ({ id, d })));
        if (want('S26') || want('S38')) { const Sp = await b.ev(SPACE); for (const id of ['S26', 'S38']) if (want(id)) add(size, theme, Sp[id].map((d) => ({ id, d }))); }
        if (want('S37')) add(size, theme, (await b.ev(STUBS)).map((d) => ({ id: 'S37', d })));
        if (want('S31')) add(size, theme, [...(await b.ev(ARROWS)), ...(await b.ev(PARTS))].map((d) => ({ id: 'S31', d })));
        if (want('S39')) add(size, theme, (await b.ev(STAY_HERE + SPORT_TABS)).map((d) => ({ id: 'S39', ...(d.d ? d : { d }) })));   // last: it presses the tabs
        if (want('S36')) keep36[size] = await b.ev(WORDS);
        if (want('S42')) add(size, theme, await wide(b));   // after S36: it opens every <details> and changes the text size
      }
      if (want('motion')) {
        await load(b, url, w, h, theme, true, opt.loadMs);
        add(size, theme, await b.ev(MOTION));
      }
      // A page may store the theme it opened in (calvin.sg does), and every file page shares one store: from the second
      // size on, each "light" check then read the dark page. The next load is a first visit again.
      await b.ev(`(() => { try { localStorage.removeItem('theme'); } catch {} })()`);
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
// must appear in some finding line; set: more pages of the same run; beside: pages given with --beside. A green fixture fires no block id. Mockups are run with --only so that a check which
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
  { f: 's21-no-viewport-red.html', ids: ['S21', 'S42'], at: { S21: ['390x844', '360x780'], S42: ['390x844', '360x780'] }, has: ['no viewport meta'] },
  { f: 's21-rest-rows-red.html', ids: ['S21'], at: { S21: ['390x844', '360x780'] }, has: ['near-empty rows'], warns: ['S37'] },
  { f: 's21-part-stacked-table-red.html', ids: ['S21'], at: { S21: ['390x844', '360x780'] }, has: ['3 data columns side by side in 4 rows'], only: ['S21'] },
  { f: 's21-year-v22-red.html', ids: ['S21'], at: { S21: ['390x844', '360x780'] }, only: ['S21', 'S23', 'S24'] },
  { f: 'c2-v6-red.html', ids: ['S23', 'S24'], at: { S23: ['1440x900', '1280x800'], S24: S4 }, has: ['67px between asideb and links', 'links: orphan, rows 6+1', 'HTML order who>year>who>year'], only: ['S23', 'S24'] },
  { f: 'c2-v7-red.html', ids: ['S23'], at: { S23: ['1440x900', '1280x800'] }, has: ['open space 161px under the shorter column'], only: ['S23', 'S24'] },
  { f: 'three-cards-red.html', ids: ['S23'], at: { S23: S4 }, only: ['S21', 'S23', 'S24'] },
  // --phones: S21 fires at every phone width of his checks, 440 to 360, and never at the two desktop sizes
  { f: 's21-no-viewport-red.html', sizes: SIZES_PHONES, ids: ['S21'], at: { S21: ['440x956', '430x932', '393x852', '390x844', '360x780'] }, has: ['no viewport meta'], only: ['S21'] },
  { f: 's31-arrow-mixed-red.html', sizes: SIZES_PHONES, ids: ['S31'], at: { S31: ['1440x900', '1280x800', '440x956', '430x932', '393x852', '390x844', '360x780'] }, has: ['"Home" has one, "My training" has none'], warns: ['S37'] },
  // S31, the other parts: a lone card with no link (27 Dec, seven cards), a gap the card does not name, and a false marker
  { f: 's31-card-no-links-red.html', ids: ['S31'], at: { S31: S4 }, has: ['"City Run" shows no Results link, no Strava link'], not: ['Official'], only: ['S31'] },
  { f: 's31-card-parts-red.html', ids: ['S31'], at: { S31: S4 }, has: ['"Island Ride" shows no Official row, no Results link', '"Harbour Run" says data-none="results" and shows it', 'data-none "splits"', '"Coast Ride" shows no place'], not: ['Johor'], only: ['S31'] },
  { f: 's31-kind-part-red.html', ids: ['S31'], at: { S31: S4 }, has: ['3 of 4 items show span.km', 'data-same-parts total: 1 of 2 items show goal'], only: ['S31'] },
  // the cards as calvin.sg builds them: article.patch and article.unearned
  { f: 's31-patch-cards-red.html', ids: ['S31'], at: { S31: S4 }, has: ['"City Run" shows no Official row, no Results link, no Strava link', '"Johor Ride" shows no Strava link',
    '"Bay Run" shows no date, no Official row', '"Hill Run" shows no Official row'], not: ['Harbour', 'Highland', 'no name', 'no place'], only: ['S31'] },
  // S32: one head of three differs in dark only; one is taller; a sibling given with --beside draws none
  { f: 's32-year-2024.html', set: ['s32-year-2025.html', 's32-year-2026-red.html'], ids: ['S32'], at: { S32: S4 }, has: ['s32-year-2026-red.html differs from'], not: ['s32-year-2025.html differs', 'px tall'], only: ['S32'] },
  { f: 's32-year-2024.html', set: ['s32-year-2025.html', 's32-year-tall-red.html'], ids: ['S32'], at: { S32: S4 }, has: ['s32-year-tall-red.html is'], only: ['S32'] },
  { f: 's32-year-2024.html', beside: ['s32-no-head-red.html'], ids: ['S32'], at: { S32: S4 }, has: ['s32-no-head-red.html draws no head band'], only: ['S32'] },
  // alone, a year page has nothing to be compared with, and the run says so
  { f: 's32-year-2025.html', ids: [], warns: [], has: ['compared with no sibling page'], only: ['S32'] },
  // ... and so does the same page given twice, in one run or with --beside, however its address is written
  { f: 's32-year-2025.html', set: ['s32-year-2025.html'], ids: [], warns: [], has: ['compared with no sibling page'], only: ['S32'] },
  { f: 's32-year-2025.html', beside: ['s32-year-2025.html', 's32-year-2025.html#top', 's32-year-2025.html?again'], ids: [], warns: [], has: ['compared with no sibling page'], only: ['S32'] },
  // ... and one page served at two addresses, which its canonical link says (calvin.sg/training/ is also /training/2026/)
  { f: 's32-main-now.html', beside: ['s32-main-2025.html'], ids: [], warns: [], has: ['compared with no sibling page'], only: ['S32'] },
  // the year nav in main, under its h1, as calvin.sg builds it: the head goes down to the end of that block
  { f: 's32-main-2024.html', ids: [], warns: [], has: ['compared with no sibling page (nav Year)'], only: ['S32'] },
  { f: 's32-main-2024.html', set: ['s32-main-2025.html', 's32-main-tall-red.html'], ids: ['S32'], at: { S32: S4 }, has: ['s32-main-tall-red.html is'], not: ['s32-main-2025.html'], only: ['S32'] },
  { f: 's32-main-2024.html', beside: ['s32-main-tall-red.html'], ids: ['S32'], at: { S32: S4 }, has: ['s32-main-tall-red.html is'], only: ['S32'] },
  // a page nav under the text is no head
  { f: 's32-pager-1.html', set: ['s32-pager-2.html'], ids: [], warns: [], not: ['head band'], only: ['S32'] },
  // a real sibling still counts when a page is given twice
  { f: 's32-year-2024.html', set: ['s32-year-2024.html', 's32-year-tall-red.html'], ids: ['S32'], at: { S32: S4 }, has: ['s32-year-tall-red.html is'], not: ['no sibling page'], only: ['S32'] },
  // the light theme at a phone's size, after the dark pass of the first size stored its theme
  { f: 'a11y-light-after-dark-red.html', ids: ['axe'], at: { axe: ['390x844', '360x780'] }, has: ['color-contrast'], only: ['axe'] },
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
  // the same waiting chart as s40-on-view-below-fold-green.html, but in the first screen: its view is there on load, so
  // it starts then and counts beside the page's own moment (Codex on #975, #1081)
  { f: 's40-on-view-first-screen-red.html', ids: ['S40'], at: { S40: S4 }, has: ['2 moving moments on load'], only: ['S40'] },
  { f: 's40-stagger-mostly-below-red.html', ids: ['S40'], at: { S40: S4 }, has: ['is not in view on load'], only: ['S40'] },
  // S38 from his 14 Dec note (record d0b6d81b): the v35 home mockup's quote 3.4px under the portrait's offset shadow
  { f: 's38-home-v35-red.html', ids: ['S38'], at: { S38: S4 }, has: ['aside "Cycling? Count me in! A " 3.4px below the image and its shadow, needs 20px at 1440 wide', '8.9px below the image and its shadow, needs 16px at 390 wide', 'h1 "Calvin Loh" 10px right of'], only: ['S26', 'S38'] },
  { f: 's38-text-near-image-red.html', ids: ['S38'], at: { S38: S4 }, has: ['6px left of the image', 'above the image'] },
  // S26 from his 28 Nov note (record 5ceccd1d): the toggle in the card's corner crowds the roles line on a phone
  { f: 's26-toggle-close-red.html', ids: ['S26'], at: { S26: ['390x844', '360x780'] }, has: ['14.8px from it', 'touches it'] },
  { f: 's26-toggle-none-red.html', ids: ['S26'], at: { S26: S4 }, has: ['no theme toggle'] },
  // round 2 of #980 (codex fill review at d3205331): a toggle moved off screen is not shown; a wrapper's shadow counts
  { f: 's26-toggle-offscreen-red.html', ids: ['S26'], at: { S26: S4 }, has: ['the theme toggle button is not visible'] },
  // round 3 of #980 (blind review of 8b08e328): a theme switch inside :where() counts again
  { f: 's26-theme-where-red.html', ids: ['S26'], at: { S26: S4 }, has: ['no theme toggle'] },
  { f: 's38-picture-shadow-red.html', ids: ['S38'], at: { S38: ['1440x900', '1280x800'] }, has: ['img: p "Caption under the shadow" 17px below the image and its shadow, needs 20px at 1440 wide'] },
  // round 4 of #980 (codex reviews of b0ce4618, 17 and 20 Dec): a theme in :where()'s second argument; a line crowding
  // the toggle below a scroll container's fold; a toggle out of its container's scroll reach; a fixed toggle off screen
  { f: 's26-theme-where-second-red.html', ids: ['S26'], at: { S26: S4 }, has: ['no theme toggle'] },
  { f: 's26-scroll-crowd-red.html', ids: ['S26'], at: { S26: S4 }, has: ['theme toggle: n "Crowding note" 7px from it'] },
  { f: 's26-scroll-unreachable-red.html', ids: ['S26'], at: { S26: S4 }, has: ['the theme toggle button is not visible'] },
  { f: 's26-fixed-below-red.html', ids: ['S26'], at: { S26: S4 }, has: ['the theme toggle button is not visible'] },
  // round 5 of #980 (codex review of 2fff349a, 20 Dec): a photo cropped by its frame is measured by what shows; a fixed
  // toggle is still cut by a wrapper that is its containing block (guards s26-fixed-outside-clip-green)
  { f: 's38-cropped-beside-red.html', ids: ['S38'], at: { S38: S4 }, has: ['cap "Caption" 6px right of the image'] },
  { f: 's26-fixed-transform-clip-red.html', ids: ['S26'], at: { S26: S4 }, has: ['the theme toggle button is not visible'] },
  // blind review of 5f4ccdc7 (21 Dec): translate, rotate and scale hold a fixed box too
  { f: 's26-fixed-translate-clip-red.html', ids: ['S26'], at: { S26: S4 }, has: ['the theme toggle button is not visible'] },
  // #1048 P2 b, c, e: each but the first was green at f056c45a (the first guards s26-fixed-zero-wrapper-green)
  { f: 's26-fixed-zero-held-red.html', ids: ['S26'], at: { S26: S4 }, has: ['the theme toggle button is not visible'] },
  { f: 's38-fixed-image-red.html', ids: ['S38'], at: { S38: S4 }, has: ['6px right of the image and its shadow'] },
  { f: 's26-fixed-control-red.html', ids: ['S26'], at: { S26: S4 }, has: ['6px from it'] },
  // Codex on 61f42be1: an @import holds the theme rules, a button crowds the third one of a switch, and an absolute box
  // escapes a clip that is not above its containing block
  { f: 's26-theme-import-red.html', ids: ['S26'], at: { S26: S4 }, has: ['no theme toggle'], only: ['S26'] },
  { f: 's26-switch-system-crowd-red.html', ids: ['S26'], at: { S26: S4 }, has: ['control button 4px from it'], only: ['S26'] },
  { f: 's26-absolute-control-red.html', ids: ['S26'], at: { S26: S4 }, has: ['control button 6px from it'], only: ['S26'] },
  { f: 's38-absolute-caption-red.html', ids: ['S38'], at: { S38: S4 }, has: ['"Caption" 6px right of the image'], only: ['S38'] },
  { f: 's38-background-auto-red.html', ids: ['S38'], at: { S38: S4 }, has: ['"Sized" 8px right of', '"Unsized" 8px right of'], only: ['S38'] },
  { f: 's26-second-toggle-red.html', ids: ['S26'], at: { S26: S4 }, has: ['"Settings" 4px from it'], not: ['not visible'] },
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
  { f: 'a11y-disabled-fieldset-green.html', green: true, warns: [] },
  { f: 's21-stacked-table-green.html', green: true, only: ['S21'] },
  { f: 's31-arrow-same-green.html', green: true, sizes: SIZES_PHONES, warns: ['S37'] },
  { f: 's31-card-parts-green.html', green: true, only: ['S31'] },
  { f: 's31-kind-part-green.html', green: true, only: ['S31'] },
  { f: 's31-patch-cards-green.html', green: true, only: ['S31'] },
  { f: 's32-main-2024.html', set: ['s32-main-2025.html'], green: true, only: ['S32'] },
  { f: 's32-year-2024.html', set: ['s32-year-2025.html'], green: true, only: ['S32'] },
  { f: 's39-sport-tabs-green.html', green: true, warns: [] },
  { f: 's39-hidden-desktop-tabs-green.html', green: true, warns: [] },
  { f: 's40-one-moment-green.html', green: true, warns: [] },
  // Codex on #975: a chart below the fold whose draw-in waits for its view moves nothing on load (plan 10.1, 10.4)
  { f: 's40-on-view-below-fold-green.html', green: true, warns: [] },
  { f: 's40-fade-slide-green.html', green: true, warns: [] },   // one element, opacity and transform: one moment
  // a 3 s fade: axe waits for it to end (red before the wait, the 19 Dec gate flake); two sizes keep the run short
  // S42: fits at normal text and overflows only at 200%; the green twin wraps. The media-query page is right only for a
  // reader who sets the browser's own text size: a font-size on <html> would call it wide
  { f: 's42-large-text-red.html', ids: ['S42'], at: { S42: ['390x844', '360x780'] }, has: ['at 200% text', 'years'] },
  { f: 's42-hidden-tab-red.html', ids: ['S42'], at: { S42: ['390x844', '360x780'] }, has: ['after pressing Swim'], not: ['at 100% text: '] },
  // 14 tabs in a list that is drawn anew at each press; only the last one's panel is wide
  { f: 's42-last-tab-red.html', sizes: [[390, 844]], ids: ['S42'], has: ['after pressing Sport 14'] },
  // the chosen tab moves to the end, and a panel is drawn 150 ms after its press unless another press comes first
  { f: 's42-late-tab-red.html', sizes: [[390, 844]], ids: ['S42'], has: ['after pressing Swim'] },
  // no tab: an open list draws its wide part 400 ms after it opens
  { f: 's42-late-list-red.html', sizes: [[390, 844]], ids: ['S42'], has: ['at 100% text: bar'] },
  // the change of text size itself starts the work: an observer of the heading draws the wide part 600 ms later
  { f: 's42-late-resize-red.html', sizes: [[390, 844]], ids: ['S42'], has: ['at 150% text: bar'] },
  // two lists that close each other; only the first is wide, and its timer callback needs its own `this`
  { f: 's42-accordion-red.html', sizes: [[390, 844]], ids: ['S42'], has: ['after opening Swims'] },
  // a tab inside a list that another list closed, a tab inside a hidden tab, and a list inside a hidden tab
  { f: 's42-accordion-tabs-red.html', sizes: [[390, 844]], ids: ['S42'], has: ['at 100% text after pressing 2026'] },
  { f: 's42-nested-tabs-red.html', sizes: [[390, 844]], ids: ['S42'], has: ['at 100% text after pressing 2026'] },
  { f: 's42-list-in-tab-red.html', sizes: [[390, 844]], ids: ['S42'], has: ['at 100% text after opening Pool'] },
  // a line of code fits at 13 px, the size monospace text starts from, and must grow with the rest
  { f: 's42-monospace-red.html', sizes: [[390, 844]], ids: ['S42'], has: ['at 200% text: code'], not: ['at 100% text'] },
  // text cut at the screen edge by a box, or by the page itself: no width grows. The green twin's cuts are all reachable or meant
  { f: 's42-clipped-red.html', sizes: [[390, 844]], ids: ['S42'], has: ['cut off past the screen edge'] },
  { f: 's42-clipped-left-red.html', sizes: [[390, 844]], ids: ['S42'], has: ['cut off past the screen edge'], only: ['S42'] },
  { f: 's42-root-clip-red.html', sizes: [[390, 844]], ids: ['S42'], has: ['cut off past the screen edge'] },
  { f: 's42-clipped-green.html', sizes: [[390, 844]], green: true, warns: [], only: ['S42'] },
  // a tab that is a link to another page is not followed, and the tabs and checks after it still run
  { f: 's42-link-tab-red.html', sizes: [[390, 844]], ids: ['S42'], has: ['after pressing Swim', 'links to another page'], only: ['S42'] },
  { f: 's39-link-tabs-green.html', sizes: [[390, 844]], green: true, warns: [], only: ['S39', 'S42'] },
  { f: 's42-large-text-green.html', green: true, warns: [] },
  { f: 's42-media-query-green.html', green: true, warns: [] },
  { f: 'axe-slow-fade-green.html', green: true, warns: [], sizes: SIZES_DEFAULT },
  { f: 's38-home-v36-green.html', green: true, only: ['S26', 'S38'] },
  // the buttons of one theme switch are one toggle; a neighbour that is no part of it still counts
  { f: 's26-theme-three-way-green.html', green: true, only: ['S26'] },
  { f: 's26-toggle-sibling-red.html', ids: ['S26'], at: { S26: ['1440x900', '1280x800', '390x844', '360x780'] }, has: ['control button'], only: ['S26'] },
  // a chevron or a small icon drawn as a background is no image to keep clear of
  { f: 's38-small-background-green.html', green: true, only: ['S38'] },
  { f: 's26-switch-menu-green.html', green: true, only: ['S26'] },
  { f: 's26-absolute-outside-clip-green.html', green: true, only: ['S26'] },
  { f: 's38-form-controls-green.html', green: true, only: ['S38'] },
  // the skill's own picks pages pass their own checks: the template (its shot marks filled here) and the second-draft shape
  { f: 'picks-template.html', from: '../../../references/picks-template.html', green: true, only: ['S26', 'S38'] },
  { f: 's38-picks-pairs-green.html', green: true, only: ['S26', 'S38'] },
  { f: 's38-text-near-image-green.html', green: true },
  { f: 's26-toggle-clear-green.html', green: true, warns: [] },
  // round 2 of #980: each was red before; a scoped or look-alike [data-theme], a labelledby name, a clipped host
  { f: 's26-theme-scoped-green.html', green: true, warns: [] },
  { f: 's26-theme-color-attr-green.html', green: true, warns: [] },
  { f: 's26-toggle-labelledby-green.html', green: true, warns: [] },
  { f: 's38-clipped-lines-green.html', green: true, warns: [] },
  // round 3 of #980: each was red at 8b08e328; a scroll container, a label that is the switch, a scrim shadow
  { f: 's26-toggle-scroll-green.html', green: true, warns: [] },
  { f: 's26-toggle-label-green.html', green: true, warns: [] },
  { f: 's38-scrim-green.html', green: true, warns: [] },
  // round 4 of #980 (codex reviews of b0ce4618, 17 and 20 Dec): each was the other colour at 93fab654
  { f: 's26-carousel-hidden-control-green.html', green: true, warns: [] },
  { f: 's38-clipped-shadow-green.html', green: true, warns: [] },
  // round 5 of #980 (codex review of 2fff349a, 20 Dec): each was red there
  { f: 's26-fixed-outside-clip-green.html', green: true, warns: [] },
  { f: 's26-toggle-half-clipped-green.html', green: true, warns: [] },
  // blind review of 5f4ccdc7 (21 Dec): a scroll-state container holds no fixed box; a held fixed box scrolls with the page
  { f: 's26-fixed-scroll-state-green.html', green: true, warns: [] },
  { f: 's26-fixed-held-tall-green.html', green: true, warns: [] },
  // #1048 P2 b: red at f056c45a
  { f: 's26-fixed-zero-wrapper-green.html', green: true, warns: [] },
  // red before the S23 fix: each item's text sits in a text node beside a leading <b>, and read as empty space
  { f: 's23-lead-bold-green.html', green: true, warns: [] },
  { f: 's36-shown-green.html', green: true, warns: [] },
  { f: 's37-ok-green.html', green: true, warns: [] },
];

// A busy machine can hold one page past the 15 s limits: two gates of #925 went red that way with no design change
// (#1098). In --fixtures alone, such a page is checked once more in a new browser, and the log says so. A page slow twice
// is one problem, and the fixtures after it still run. br.b is the browser in use.
const SLOW = /did not finish loading|did not answer/;
async function twice(br, name, open, run) {
  try { return await run(br.b); } catch (e) {
    if (!SLOW.test(e.message)) throw e;
    console.log(`${name}: slow (${e.message}); checked once more in a new browser`);
    br.b.close(); br.b = await open();
    return run(br.b);
  }
}

async function fixtures(chrome, only) {
  const dir = join(HERE, 'fixtures', 'rendered'); const problems = []; let nred = 0, ngreen = 0;
  const open = () => launch(chrome), axeSrc = readFileSync(AXE_PATH, 'utf8'), todo = FX.filter((x) => !only || only.some((t) => x.f.startsWith(t)));
  // three browsers share the list, so the suite takes about a third of the time; each page still has a browser to itself,
  // and a slow page's second try replaces its own worker's browser alone
  await Promise.all(Array.from({ length: pool(3) }, async () => { const br = { b: await open() }; try {
    for (let x; (x = todo.shift());) {
      let p = join(dir, x.f);
      if (x.from) {   // a template, read where it lives, so the fixture cannot drift from it
        p = join(mkdtempSync(join(tmpdir(), 'a11y-fx-')), x.f);
        writeFileSync(p, readFileSync(join(dir, x.from), 'utf8').replace(/\{\{SHOT_\d_PATH\}\}/g, pathToFileURL(join(dir, 'me.png')).href));
      }
      if (!existsSync(p)) { problems.push(`missing fixture ${x.f}`); continue; }
      const opt = { sizes: x.sizes || SIZES_ALL, only: x.only };
      const more = (f) => { const [, name, rest] = f.match(/^([^?#]*)(.*)$/); return rest ? pathToFileURL(join(dir, name)).href + rest : join(dir, name); };
      let all;
      try { all = await twice(br, x.f, open, async (b) => {
        const heads = [], got = await checkPage(b, p, opt, axeSrc, {}, heads);
        for (const f of x.set || []) got.push(...await checkPage(b, more(f), opt, axeSrc, {}, heads));
        for (const f of x.beside || []) await checkPage(b, more(f), { ...opt, only: ['S32'] }, axeSrc, {}, heads);
        return [...got, ...await headFindings(b, heads, !!x.beside)];
      }); } catch (e) {
        if (!SLOW.test(e.message)) throw e;
        problems.push(`${x.f}: slow twice: ${e.message}`); br.b.close(); br.b = await open(); continue;
      }
      const found = all.filter((f) => !(x.ignore || []).some((t) => f.d.includes(t)));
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
  } finally { br.b.close(); } }));
  if (only) {
    console.log(`a11y_check fixtures: ${nred} red, ${ngreen} green, ${problems.length} problems; part of the list only (${only.join(', ')})`);
    for (const p of problems) console.log('PROBLEM ' + p);
    if (!nred && !ngreen) console.log('PROBLEM no fixture starts with that');
    return problems.length || !(nred + ngreen) ? 1 : 0;   // never "fixtures ok": the gate wants the whole list
  }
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
  // The second try itself (#1098): a page slow once and then quick is checked, and the log names the slow try; a page
  // slow both times still fails, after exactly two tries.
  for (const [n, slow] of [['page slow once', 1], ['page slow twice', 2]]) {
    if (slow === 1) ngreen++; else nred++;
    const tries = [], open2 = () => launch(chrome, { evMs: 3000 }), b2 = { b: await open2() };
    const srv = createServer((req, res) => {
      if (!req.url.startsWith('/page.html')) { res.writeHead(404); res.end(); return; }
      if (b2.b !== tries.at(-1)) tries.push(b2.b);
      if (tries.length <= slow) return;   // no response headers: the load runs out of time
      res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(PAGE + '</main></body></html>');
    });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    let res;
    try {
      const opt = { sizes: [[1440, 900]], only: ['alt', 'title', 'h1', 'main'], loadMs: 2000 };
      res = await twice(b2, n, open2, (b) => checkPage(b, `http://127.0.0.1:${srv.address().port}/page.html`, opt, axeSrc, {}));
    } catch (e) { res = e; } finally { b2.b.close(); srv.closeAllConnections?.(); srv.close(); }
    const ok = tries.length === 2 && (slow === 1 ? Array.isArray(res) && !res.length : res instanceof Error && SLOW.test(res.message));
    if (!ok) problems.push(`${n}: ${tries.length} tries, ended with ${res instanceof Error ? 'error "' + res.message + '"' : JSON.stringify(res)}`);
    else console.log(`${n}: ${slow === 1 ? 'checked on the second try, 0 findings' : 'refused after two tries'}`);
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
  const argv = process.argv.slice(2); const opt = { sizes: SIZES_DEFAULT, only: null }; const files = [], beside = []; let fx = false, chrome, shotDir;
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
    else if (a === '--beside' && argv[i + 1] && !argv[i + 1].startsWith('--')) beside.push(argv[++i]);
    else if (a === '--chrome') chrome = argv[++i];
    else if (a === '--shots') shotDir = argv[++i];
    else if (a.startsWith('--')) { console.error('usage: a11y_check.mjs [--sizes] [--phones] [--only id,id] [--beside <file-or-url>]... <file-or-url>... | --fixtures'); return 2; }
    else files.push(a);
  }
  if (!fx && !files.length) { console.error('usage: a11y_check.mjs [--sizes] [--phones] [--only id,id] [--beside <file-or-url>]... <file-or-url>... | --fixtures'); return 2; }
  const exe = findChrome(chrome);
  if (!exe) { console.error('a11y_check: no Chromium found (looked for chrome-headless-shell under ~/Library/Caches/ms-playwright, --chrome and A11Y_CHROME); nothing was checked'); return 2; }
  if (shotDir !== undefined) {
    if (!shotDir || files.length !== 1) { console.error('usage: a11y_check.mjs --shots <outdir> <file-or-url>'); return 2; }
    return shots(exe, files[0], shotDir);
  }
  if (!existsSync(AXE_PATH)) { console.error('a11y_check: vendored axe-core missing at ' + AXE_PATH); return 2; }
  if (fx) return fixtures(exe, files.length ? files : null);
  const b = await launch(exe); const axeSrc = readFileSync(AXE_PATH, 'utf8'), heads = []; let blocks = 0;
  const tell = (x) => { console.log(line(x)); if (x.level === 'block') blocks++; };
  console.log(`a11y_check: sizes ${opt.sizes.map(([w, h]) => w + 'x' + h).join(' ')}${opt.only ? '; only ' + opt.only.join(',') : ''}`);
  try {
    for (const f of files) {
      for (const x of await checkPage(b, f, opt, axeSrc, {}, heads)) tell(x);
    }
    if (!opt.only || opt.only.includes('S32')) {
      for (const f of beside) await checkPage(b, f, { ...opt, only: ['S32'] }, axeSrc, {}, heads);
      for (const x of await headFindings(b, heads, beside.length > 0)) tell(x);
    }
  } catch (e) { console.error('a11y_check: ' + e.message); return 2; } finally { b.close(); }
  console.log(blocks ? `a11y_check: ${blocks} block finding${blocks > 1 ? 's' : ''}` : 'a11y_check: no block findings');
  return blocks ? 1 : 0;
}

process.exit(await main());
