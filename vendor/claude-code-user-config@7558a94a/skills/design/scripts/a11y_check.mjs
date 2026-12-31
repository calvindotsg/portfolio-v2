#!/usr/bin/env node
import { readFileSync, existsSync, rmSync, mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createServer } from 'node:http';
import { CONTROL_IDS, controlFindings, darkFindings } from './controls.mjs';
import { sleep, findChrome, launch as open, toUrl, load, SETTLE, SETTLE_MS, textSize, pool, cutText } from './cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const AXE_PATH = join(HERE, '..', 'vendor', 'axe-core', 'axe.min.js');
const SIZES_DEFAULT = [[1440, 900], [390, 844]];
const SIZES_ALL = [[1440, 900], [1280, 800], [390, 844], [360, 780]];
const SIZES_PHONES = [[1440, 900], [1280, 800], [440, 956], [430, 932], [393, 852], [390, 844], [360, 780]];
const PHONE_WIDTHS = [440, 430, 393, 390, 360];
const launch = (exe, o = {}) => open(exe, { onNew: MOVE_REC, ...o });   // S40 notes the moves of each load

const STAY_HERE = `window.__away ??= (addEventListener('click', (ev) => { const a = !ev.defaultPrevented && ev.target.closest && ev.target.closest('a[href],area[href]'); if (!a) return;
  const to = new URL(a.getAttribute('href'), document.baseURI);
  if (to.protocol !== 'javascript:' && to.href.split('#')[0] !== location.href.split('#')[0]) { ev.preventDefault(); window.__away++; } }), 0);`;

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

const KB_BASE = `(() => {
  ${LAB}
  const sig = (e) => { const c = getComputedStyle(e); return [c.outlineStyle, c.outlineWidth, c.outlineColor, c.boxShadow, c.borderTopColor, c.borderBottomColor, c.backgroundColor, c.color, c.textDecorationLine, c.opacity, c.transform].join('|'); };
  const sel = 'a[href],button,input,select,textarea,summary,[tabindex],[contenteditable="true"],audio[controls],video[controls]';
  const list = [...document.querySelectorAll(sel)].filter((e) => !e.matches(':disabled') && e.tabIndex >= 0 && e.getClientRects().length && e.checkVisibility({ visibilityProperty: true }) && !e.closest('[inert]'));
  const rkey = (e) => (e.type === 'radio' && e.name ? (e.form ? 'f' + [...document.forms].indexOf(e.form) : 'd') + '|' + e.name : null);
  const stops = list.filter((e, i) => { const k = rkey(e); return !k || list.findIndex((x) => rkey(x) === k) === i; });   // a radio group is one Tab stop
  window.__kb = { list, stops, rkey, base: new Map(list.map((e) => [e, sig(e)])), sig, lab };
  document.activeElement && document.activeElement.blur && document.activeElement.blur(); window.scrollTo(0, 0);
  return stops.length; })()`;
const KB_STEP = `(() => { const e = document.activeElement; const k = window.__kb;
  if (!e || e === document.body || e === document.documentElement) return { body: true };
  const rk = k.rkey(e), i = k.stops.indexOf(rk ? k.stops.find((x) => k.rkey(x) === rk) : e); return { i, lab: k.lab(e) + (e.textContent ? '"' + e.textContent.trim().replace(/\\s+/g, ' ').slice(0, 16) + '"' : ''), changed: k.base.has(e) ? k.sig(e) !== k.base.get(e) : null }; })()`;

const LAYOUT = `(() => {
  ${LAB}
  const H = innerHeight, W = innerWidth, DW = window.__devW || innerWidth, phone = DW < 600, out = { S21: [], S23: [], S24: [] };
  const vis = (e) => { if (!e.getClientRects().length || !e.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true })) return false; for (let a = e; a && a !== document.body; a = a.parentElement) { const r = a.getBoundingClientRect(), c = getComputedStyle(a); if ((r.width <= 2 || r.height <= 2) && c.overflow !== 'visible') return false; } return true; };
  const gm = [...document.querySelectorAll('[data-grp]')].filter((e) => vis(e) && !e.querySelector('[data-grp]'));
  const runs = (seq) => seq.filter((g, i) => i === 0 || g !== seq[i - 1]);
  const split = (seq) => { const r = runs(seq); return r.length !== new Set(r).size ? r.join('>') : null; };
  const dom = split(gm.map((e) => e.dataset.grp)); if (dom) out.S24.push('HTML order ' + dom);
  const scr = split([...gm].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top || a.getBoundingClientRect().left - b.getBoundingClientRect().left).map((e) => e.dataset.grp));
  if (phone && scr) out.S24.push('screen order ' + scr);
  const box = (g) => { const rs = gm.filter((e) => e.dataset.grp === g).map((e) => e.getBoundingClientRect()); return { t: Math.min(...rs.map((r) => r.top)), b: Math.max(...rs.map((r) => r.bottom)), l: Math.min(...rs.map((r) => r.left)), r: Math.max(...rs.map((r) => r.right)) }; };
  for (const g of new Set(gm.map((e) => e.dataset.grp))) { const B = box(g); for (const e of gm) { if (e.dataset.grp === g) continue; const r = e.getBoundingClientRect(); if (r.top >= B.t - 1 && r.bottom <= B.b + 1 && r.left >= B.l - 1 && r.right <= B.r + 1) { out.S24.push(e.dataset.grp + ' inside ' + g); break; } } }
  for (const c of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(c); if (!/grid|flex/.test(cs.display)) continue;
    const kids = [...c.children].filter((k) => vis(k) && getComputedStyle(k).position !== 'absolute');
    if (kids.length < 2) continue;
    const rg = parseFloat(cs.rowGap) || 0;
    const cols = {};
    for (const k of kids) { const r = k.getBoundingClientRect(); (cols[Math.round(r.left / 8)] ||= []).push([r, k]); }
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
    for (const k of kids) {
      const ch = [...k.children].filter((x) => vis(x)); if (!ch.length) continue;
      const r = k.getBoundingClientRect(), ks = getComputedStyle(k);
      const rs = ch.map((x) => x.getBoundingClientRect());
      for (const n of k.childNodes) if (n.nodeType === 3 && n.nodeValue.trim()) { const rg = document.createRange(); rg.selectNodeContents(n); for (const q of rg.getClientRects()) if (q.width > 1 && q.height > 1) rs.push(q); }
      const b = Math.max(...rs.map((x) => x.bottom)), t0 = Math.min(...rs.map((x) => x.top));
      const tail = (r.height - (parseFloat(ks.paddingTop) || 0) - (parseFloat(ks.paddingBottom) || 0) - (parseFloat(ks.borderTopWidth) || 0) * 2) - (b - t0);
      if (tail > 48 && tail > 0.25 * r.height) out.S23.push(lab(k) + ': empty space ' + Math.round(tail) + 'px of ' + Math.round(r.height) + 'px');
    }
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
    if (kids.every((k) => k.matches('a,button,.chip,summary'))) {
      const rows = {}; for (const k of kids) { const t = Math.round(k.getBoundingClientRect().top); rows[t] = (rows[t] || 0) + 1; }
      const n = Object.keys(rows).sort((a, b) => a - b).map((t) => rows[t]);
      if (n.length > 1 && n[n.length - 1] === 1 && n[0] >= 3) out.S23.push(lab(c) + ': orphan, rows ' + n.join('+'));
    }
  }
  if (phone) {
    if (!document.querySelector('meta[name="viewport"]')) out.S21.push('no viewport meta: desktop layout of ' + W + 'px shrunk onto the ' + DW + 'px phone');
    else if (W > DW + 1) out.S21.push('the page is wider than the phone: it zoomed out to ' + W + 'px on ' + DW + 'px (S42 names the part)');
    const txt = (e) => e.textContent.replace(/\\s+/g, ' ').trim();
    const level = (k) => { const t = k.map((c) => c.getBoundingClientRect().top); return Math.max(...t) - Math.min(...t) <= 6; };
    const rowOf = (p) => {   // visible children of p that sit on one line, side by side, each holding text
      const k = [...p.children].filter((c) => vis(c) && getComputedStyle(c).position !== 'absolute' && txt(c));
      if (k.length < 3) return null;
      return level(k) ? k : null;
    };
    const cells = (tr) => {
      const k = [...tr.children].filter(vis), top = (c) => c.getBoundingClientRect().top;
      return k.map((a) => k.filter((c) => top(c) >= top(a) && top(c) - top(a) <= 6)).reduce((m, g) => (g.length > m.length ? g : m), []);
    };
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
    const small = [...document.querySelectorAll('p,li,dd,blockquote')].filter((e) => vis(e) && txt(e).split(' ').length > 4 && !e.querySelector('p,li') && parseFloat(getComputedStyle(e).fontSize) < 16);
    if (small.length) out.S21.push('running text under 16px: ' + small.length + ' blocks, smallest ' + Math.min(...small.map((e) => parseFloat(getComputedStyle(e).fontSize))) + 'px (' + lab(small[0]) + ')');
  }
  return out; })()`;

const SPACE = `(async () => {
  ${LAB}
  const W = window.__devW || innerWidth, out = { S38: [], S26: [] };
  const vc = new Map();
  const vis = (e) => { if (vc.has(e)) return vc.get(e); let v = !!e.getClientRects().length && e.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true, opacityProperty: true }); for (let a = e; v && a && a !== document.body; a = outside(a)) { const r = a.getBoundingClientRect(), c = getComputedStyle(a); if ((r.width <= 2 || r.height <= 2) && c.overflow !== 'visible') v = false; } vc.set(e, v); return v; };
  const ac = new Map(), rc = new Map();
  const rect = (e) => { if (!rc.has(e)) rc.set(e, e.getBoundingClientRect()); return rc.get(e); };
  const holdsFixed = (c) => c.transform !== 'none' || c.translate !== 'none' || c.rotate !== 'none' || c.scale !== 'none' || c.transformStyle === 'preserve-3d' || c.perspective !== 'none' || c.filter !== 'none' || (c.backdropFilter || 'none') !== 'none' || /paint|layout|strict|content/.test(c.contain) || /auto|hidden/.test(c.contentVisibility || '') || /transform|translate|rotate|scale|perspective|filter/.test(c.willChange) || /size/.test(c.containerType || '');
  const home = (e, abs) => { for (let a = e.parentElement; a && a !== document.body && a !== document.documentElement; a = a.parentElement) { const c = getComputedStyle(a); if (holdsFixed(c) || (abs && c.position !== 'static')) return a; } return null; };
  const fixedHome = (e) => home(e, false);
  const outside = (e) => { const p = getComputedStyle(e).position; return p === 'fixed' || p === 'absolute' ? home(e, p === 'absolute') : e.parentElement; };
  const within = (a, e) => { for (let x = e; x; x = outside(x)) if (x === a) return true; return false; };   // e scrolls with a
  const clippers = (e) => { if (!e || e === document.body || e === document.documentElement) return []; if (ac.has(e)) return ac.get(e); const c = getComputedStyle(e); let r = clippers(outside(e)); if (c.overflowX !== 'visible' || c.overflowY !== 'visible') r = [[e, c.overflowX, c.overflowY], ...r]; ac.set(e, r); return r; };
  const clipFor = (e, other) => { const r = { left: -1e9, top: -1e9, right: 1e9, bottom: 1e9 };
    for (const [a, ox, oy] of clippers(e)) { const sh = !!other && within(a, other), b = rect(a);
      if (/hidden|clip/.test(ox) || (!sh && /auto|scroll/.test(ox))) { r.left = Math.max(r.left, b.left); r.right = Math.min(r.right, b.right); }
      if (/hidden|clip/.test(oy) || (!sh && /auto|scroll/.test(oy))) { r.top = Math.max(r.top, b.top); r.bottom = Math.min(r.bottom, b.bottom); } }
    return r; };
  const cut = (q, c) => ({ left: Math.max(q.left, c.left), top: Math.max(q.top, c.top), right: Math.min(q.right, c.right), bottom: Math.min(q.bottom, c.bottom) });
  const some = (q) => q.right - q.left > 1 && q.bottom - q.top > 1;
  const lines = []; const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let t = tw.nextNode(); t; t = tw.nextNode()) {
    const h = t.parentElement; if (!t.nodeValue.trim() || !h || h.closest('script,style,noscript,template,svg') || !vis(h)) continue;
    const rg = document.createRange(); rg.selectNodeContents(t);
    for (const q of rg.getClientRects()) if (q.width > 1 && q.height > 1) lines.push([{ left: q.left, top: q.top, right: q.right, bottom: q.bottom }, h]);
  }
  const gap = (a, b) => { const dx = Math.max(a.left - b.right, b.left - a.right), dy = Math.max(a.top - b.bottom, b.top - a.bottom); return dx <= 0 && dy <= 0 ? Math.max(dx, dy) : Math.hypot(Math.max(dx, 0), Math.max(dy, 0)); };
  const where = (q, b) => q.top >= b.bottom - 0.5 ? 'below' : q.bottom <= b.top + 0.5 ? 'above' : q.left >= b.right - 0.5 ? 'right of' : q.right <= b.left + 0.5 ? 'left of' : 'on';
  const snip = (h) => '"' + h.textContent.trim().replace(/\\s+/g, ' ').slice(0, 24) + '"';
  const need = W <= 900 ? 16 : 20;
  const split = (s) => (s.match(/(?:"(?:\\\\.|[^"])*"|\\((?:"(?:\\\\.|[^"])*"|[^()"]|\\([^()]*\\))*\\)|[^,("])+/g) || []).map((x) => x.trim());   // on its top-level commas
  const natural = new Map();
  await Promise.all([...new Set([...document.querySelectorAll('body *')].flatMap((e) => { const c = getComputedStyle(e); return c.backgroundImage.includes('url(') && c.backgroundRepeat.includes('no-repeat') ? split(c.backgroundImage).filter((l) => /^url\\(/.test(l)) : []; }))].map(async (layer) => {
    const im = new Image(); im.src = layer.replace(/^url\\("?|"?\\)$/g, '').replace(/\\\\(.)/g, '$1');
    const late = new Promise((r) => setTimeout(r, 5000));
    await Promise.race([late, (async () => { try { await im.decode(); (await createImageBitmap(im)).close(); natural.set(layer, [im.naturalWidth, im.naturalHeight]); } catch {} })()]);
  }));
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
  const pageTheme = /^(:root|html|body)?\\[data-theme\\s*[\\]=~|^$*]/;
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
    const byIds = (e) => (e.getAttribute('aria-labelledby') || '').split(/\\s+/).filter(Boolean).map((i) => (document.getElementById(i) || {}).textContent || '');
    const nameOf = (e) => [e.id, e.getAttribute('aria-label'), e.title, e.textContent, ...[...(e.labels || [])].map((l) => l.textContent), ...byIds(e)].join(' ');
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
    const face = (e) => shown(e) ? e : [...(e.labels || [])].find((l) => shown(l));
    const cands = [...document.querySelectorAll('button,[role="button"],[role="switch"],input[type="checkbox"]')].filter((e) => named.test(nameOf(e)));
    const tgs = cands.filter((e) => face(e)), seen = new Set();   // seen: one line for a finding two toggles share
    if (!cands.length) out.S26.push('the page has a [data-theme] switch and no theme toggle (a button, switch or checkbox named for the theme)');
    else if (!tgs.length) out.S26.push('the theme toggle ' + lab(cands[0]) + ' is not visible at ' + W + ' wide');
    for (const tg of tgs) {
      const near = [];
      const group = tg.closest('[role="group"],[role="radiogroup"],fieldset') || tg.parentElement;
      const peers = [...group.querySelectorAll('button,[role="button"],[role="radio"]')];
      const groupNamed = group.matches('[role="group"],[role="radiogroup"],fieldset') && named.test([group.getAttribute('aria-label'), ...byIds(group), (group.querySelector('legend') || {}).textContent].join(' '));
      const one = [...group.children].every((k) => k.matches('button,[role="button"],[role="radio"],input,label,legend')) && (peers.filter((e) => named.test(nameOf(e))).length >= 2 || groupNamed);
      const own = [tg, ...(tg.labels || []), ...(one ? peers : [])];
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

const PARTS = `(() => {
  ${LAB}
  const out = [];
  const txt = (e) => e.textContent.replace(/\\s+/g, ' ').trim();
  const shown = (e) => { for (let d; (d = e.parentElement && e.parentElement.closest('details:not([open])')) && !(e.closest('summary') && e.closest('summary').parentElement === d);) e = d; return e.getClientRects().length > 0 && e.checkVisibility({ visibilityProperty: true }); };
  const none = (e) => (e.dataset.none || '').trim().split(/[\\s,]+/).filter(Boolean);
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
  const kinds = new Map(); const push = (k, e, where) => { if (!kinds.has(k)) kinds.set(k, { where, items: [] }); kinds.get(k).items.push(e); };
  const cl = (e) => (typeof e.className === 'string' ? e.className : '').trim().split(/\\s+/).filter(Boolean).slice(0, 2).join('.');
  const chapter = (e) => e.localName === 'section' && [...e.querySelectorAll('h2')].some((h) => h.closest('section, article, aside, nav') === e);
  let n = 0;
  for (const p of document.querySelectorAll('body, body *')) {
    n++;
    for (const c of p.children) {
      if (cards.includes(c) || art(c) || c.closest('svg, [aria-hidden="true"]') || !shown(c)) continue;
      if (c.dataset.sameParts) push('data-same-parts ' + c.dataset.sameParts, c, 'data-same-parts ' + c.dataset.sameParts);
      else if (cl(c) && !chapter(c)) push(n + c.tagName + '.' + cl(c), c, lab(p) + ' > ' + c.tagName.toLowerCase() + '.' + cl(c));
    }
  }
  const partsOf = (e) => { const s = new Map();
    const add = (k, x) => { if (shown(x) && (txt(x) || x.matches('img, svg, [role="img"]'))) s.set(k, 1); };
    for (const a of e.querySelectorAll('a[href]')) add('a link', a);
    for (const x of e.querySelectorAll('[data-part]')) add(x.dataset.part, x);
    for (const x of e.children) if (!x.matches('a, [data-part], [aria-hidden="true"], .sr-only') && cl(x)) add(x.tagName.toLowerCase() + '.' + cl(x).split('.')[0], x);
    return s; };
  const saysNone = (e) => [...e.children].some((x) => shown(x) && /^none in 20\\d\\d$/i.test(txt(x)));
  for (const { where, items } of kinds.values()) {
    const sure = where.startsWith('data-same-parts ');
    if (items.length < (sure ? 2 : 3)) continue;
    const have = items.map(partsOf);
    for (const k of new Set(have.flatMap((m) => [...m.keys()]))) {
      const lack = items.filter((e, i) => !have[i].has(k) && !names(e, k) && (sure || !k.endsWith('.figure') || !saysNone(e)));
      const has = items.filter((e, i) => have[i].has(k));
      if (lack.length && (sure || has.length * 2 > items.length)) out.push(where + ': ' + has.length + ' of ' + items.length + ' items show ' + k + '; "' + txt(has[0]).slice(0, 24) + '" has it, "' + txt(lack[0]).slice(0, 24) + '" does not');
    }
  }
  return out; })()`;

const HEAD_ON = `(async () => {
  const h = [...document.querySelectorAll('header')].find((e) => !e.closest('main, article, section') && e.getClientRects().length);
  scrollTo(0, 0);
  const undo = []; let key = '';
  const headed = (e) => e.matches('header') || [...e.classList].some((c) => /(^|[-_])head(er)?([-_]|$)/.test(c));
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
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const end = Math.max(0, ...band.map((e) => e.getBoundingClientRect()).filter((r) => r.height).map((r) => r.bottom));
  const canon = document.querySelector('link[rel~="canonical"][href]');
  return { key, canonical: !!canon, href: canon ? canon.href : location.href, at: location.href, box: end ? { x: 0, y: 0, width: innerWidth, height: Math.ceil(end) } : null }; })()`;
const HEAD_OFF = '(() => { for (const f of (window.__headUndo || []).reverse()) f(); })()';
function pageKey(href, canonical, at) {
  const u = new URL(href);
  if (!/^(https?|file):$/.test(u.protocol)) return href;
  if (u.protocol === 'file:') return realpathSync(fileURLToPath(new URL(new URL(at).pathname, 'file://')));
  return u.origin + u.pathname.replace(/\/index\.html?$/, '/').replace(/\/+$/, '') + (canonical ? u.search : '');
}
async function headBand(b) {
  await b.ev(SETTLE, SETTLE_MS + 5000);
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
const PIXELS = (a, c) => `(async () => {
  const get = async (d) => { const i = new Image(); i.src = 'data:image/png;base64,' + d; await i.decode(); const k = document.createElement('canvas'); k.width = i.width; k.height = i.height; const x = k.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height); };
  const A = await get(${JSON.stringify(a)}), B = await get(${JSON.stringify(c)});
  if (A.width !== B.width || A.height !== B.height) return { size: [A.height, B.height] };
  let n = 0, x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0;
  for (let i = 0; i < A.data.length; i += 4) if (Math.max(Math.abs(A.data[i] - B.data[i]), Math.abs(A.data[i + 1] - B.data[i + 1]), Math.abs(A.data[i + 2] - B.data[i + 2])) > 24) { n++; const p = i / 4, x = p % A.width, y = (p / A.width) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { n, x0, y0, x1, y1 }; })()`;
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

const SPORT_TABS = `(async () => {
  const out = [];
  const shown = (t) => t.isConnected && t.getClientRects().length && t.checkVisibility({ visibilityProperty: true });
  const tabs = [...document.querySelectorAll('[role="tab"][data-sport]')].filter(shown);
  if (tabs.length < 2) return out;
  const was = (tabs.find((t) => t.getAttribute('aria-selected') === 'true') || tabs[0]).dataset.sport;
  const live = (sp) => [...document.querySelectorAll('[role="tab"][data-sport]')].find((t) => t.dataset.sport === sp && shown(t));
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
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

const MOVE_REC = `(() => { if (window.__moves) return; window.__moves = [];
  const MOVE = /^(transform|translate|scale|rotate|opacity|offset|clip-path|stroke-dash|left|top|right|bottom|width|height|inset|margin|motion)/;
  addEventListener('animationstart', (e) => window.__moves.push({ el: e.target, k: 'animation ' + e.animationName }), true);
  addEventListener('transitionstart', (e) => { if (MOVE.test(e.propertyName)) window.__moves.push({ el: e.target, k: 'transition ' + e.propertyName }); }, true);
})();`;
const MOMENT = `(() => {
  ${LAB}
  const out = []; const H = innerHeight, W = innerWidth;
  const moves = [...(window.__moves || [])];
  const MV = /^(transform|translate|scale|rotate|opacity|offset|clip-path|stroke-dash|left|top|right|bottom|width|height|inset|margin|motion)/;
  for (const a of document.getAnimations ? document.getAnimations() : []) {
    const el = a.effect && a.effect.target; if (!el || !['running', 'pending'].includes(a.playState)) continue;
    if (typeof CSSAnimation !== 'undefined' && a instanceof CSSAnimation) moves.push({ el, k: 'animation ' + a.animationName });
    else if (typeof CSSTransition !== 'undefined' && a instanceof CSSTransition) { if (MV.test(a.transitionProperty)) moves.push({ el, k: 'transition ' + a.transitionProperty }); }
    else moves.push({ el, k: 'script animation' });
  }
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
  const roots = new Map(); for (const [el, k] of first) { const r = find(el); if (!roots.has(r)) roots.set(r, { el, k, all: [] }); roots.get(r).all.push(el); }
  const g = [...roots.values()];
  if (g.length > 1) out.push(g.length + ' moving moments on load: ' + g.slice(0, 4).map((x) => lab(x.el) + ' (' + x.k + ')').join(', '));
  const whole = (e) => { const r = e.getBoundingClientRect(); return r.top >= -1 && r.bottom <= H + 1 && r.left >= -1 && r.right <= W + 1 && r.height > 0; };
  const half = (lo, hi, max) => { const v = Math.max(0, Math.min(hi, max) - Math.max(lo, 0)); return hi > lo && (v >= 0.5 * (hi - lo) || v >= 0.5 * max); };
  const seen = (e) => { const r = e.getBoundingClientRect(); return half(r.top, r.bottom, H) && half(r.left, r.right, W); };
  const area = (e) => { const r = e.getBoundingClientRect(); return Math.max(0, r.width) * Math.max(0, r.height); };
  const inView = (m) => { const tot = m.all.reduce((s, e) => s + area(e), 0); return tot > 0 && m.all.filter(seen).reduce((s, e) => s + area(e), 0) >= 0.5 * tot; };
  if (g.length === 1 && !inView(g[0])) out.push('the moving moment ' + lab(g[0].el) + ' is not in view on load (less than half of it in the first screen)');
  const h1 = document.querySelector('h1');
  if (h1 && h1.getClientRects().length && !whole(h1)) out.push('the h1 "' + h1.textContent.trim().slice(0, 24) + '" is not wholly in the first screen on load');
  return out; })()`;

const PRESS_MS = 20000, QUIET_MS = 3000;
const TEXT_SIZES = [[16, 100], [24, 150], [32, 200]];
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
const PROBE_IDS = ['axe', 'keyboard', 'motion', 'alt', 'title', 'h1', 'main', 'S21', 'S23', 'S24', 'S26', 'S31', 'S32', 'S38', 'S36', 'S37', 'S39', 'S40', 'S42', 'S47', 'S48', 'S49', 'S50', 'S51', 'S52', 'S53', 'S54'];
async function checkPage(b, arg, opt, axeSrc, keep36, heads = []) {
  const url = toUrl(arg), name = basename(arg), found = [];
  const add = (size, theme, list) => { for (const x of list) found.push({ id: x.id, level: x.level || (WARN.has(x.id) ? 'warn' : 'block'), size, theme, file: name, d: x.d }); };
  const want = (id) => !opt.only || opt.only.includes(id);
  for (const [w, h] of opt.sizes) {
    const size = `${w}x${h}`;
    for (const theme of want('axe') || want('keyboard') || want('motion') || want('S32') || want('S54') ? ['light', 'dark'] : ['light']) {
      await load(b, url, w, h, theme, false, opt.loadMs);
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
      if (theme === 'dark' && want('S54')) { await load(b, url, w, h, theme, false, opt.loadMs); add(size, theme, await darkFindings(b)); }
      if (theme === 'light' && CONTROL_IDS.some(want) && [opt.sizes.find(([x]) => x >= 900), opt.sizes.find(([x]) => x < 600)].some((s) => s && s[0] === w && s[1] === h)) add(size, theme, await controlFindings(b, url, w, h, want, opt));
      if (want('motion')) {
        await load(b, url, w, h, theme, true, opt.loadMs);
        add(size, theme, await b.ev(MOTION));
      }
      await b.ev(`(() => { try { localStorage.removeItem('theme'); } catch {} })()`);
    }
  }
  const sz = Object.keys(keep36).map((k) => [Number(k.split('x')[0]), k]).sort((a, c) => a[0] - c[0]);
  if (want('S36') && sz.length >= 2 && sz[0][0] < 600 && sz[sz.length - 1][0] >= 1000) {
    const narrow = keep36[sz[0][1]], wide = keep36[sz[sz.length - 1][1]];
    const nmap = new Map(narrow.map((x) => [x.p, x]));
    for (const x of wide) if (x.shown && nmap.get(x.p) && !nmap.get(x.p).shown) found.push({ id: 'S36', level: 'warn', size: sz[0][1], theme: 'light', file: name, d: `${x.words} words shown at ${sz[sz.length - 1][1]} and hidden here: "${x.t}"` });
  }
  return found;
}

function line(f) { return `${f.id} ${f.level} ${f.size} ${f.theme} ${f.file}: ${f.d}`; }

const S4 = ['1440x900', '1280x800', '390x844', '360x780'];
const S2 = ['1440x900', '390x844'];
const FX = [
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
  { f: 's21-no-viewport-red.html', sizes: SIZES_PHONES, ids: ['S21'], at: { S21: ['440x956', '430x932', '393x852', '390x844', '360x780'] }, has: ['no viewport meta'], only: ['S21'] },
  { f: 's31-arrow-mixed-red.html', sizes: SIZES_PHONES, ids: ['S31'], at: { S31: ['1440x900', '1280x800', '440x956', '430x932', '393x852', '390x844', '360x780'] }, has: ['"Home" has one, "My training" has none'], warns: ['S37'] },
  { f: 's31-card-no-links-red.html', ids: ['S31'], at: { S31: S4 }, has: ['"City Run" shows no Results link, no Strava link'], not: ['Official'], only: ['S31'] },
  { f: 's31-card-parts-red.html', ids: ['S31'], at: { S31: S4 }, has: ['"Island Ride" shows no Official row, no Results link', '"Harbour Run" says data-none="results" and shows it', 'data-none "splits"', '"Coast Ride" shows no place'], not: ['Johor'], only: ['S31'] },
  { f: 's31-none-chapter-red.html', ids: ['S31'], at: { S31: S4 }, has: ['2 of 3 items show b.figure', '3 of 4 items show ul.rules', 'data-same-parts total: 1 of 2 items show goal', '2 of 3 items show a link', '2 of 3 items show p.when', '3 of 4 items show p.month', '2 of 3 items show p.place'], only: ['S31'] },
  { f: 's31-kind-part-red.html', ids: ['S31'], at: { S31: S4 }, has: ['3 of 4 items show span.km', 'data-same-parts total: 1 of 2 items show goal'], only: ['S31'] },
  { f: 's31-patch-cards-red.html', ids: ['S31'], at: { S31: S4 }, has: ['"City Run" shows no Official row, no Results link, no Strava link', '"Johor Ride" shows no Strava link',
    '"Bay Run" shows no date, no Official row', '"Hill Run" shows no Official row'], not: ['Harbour', 'Highland', 'no name', 'no place'], only: ['S31'] },
  { f: 's32-year-2024.html', set: ['s32-year-2025.html', 's32-year-2026-red.html'], ids: ['S32'], at: { S32: S4 }, has: ['s32-year-2026-red.html differs from'], not: ['s32-year-2025.html differs', 'px tall'], only: ['S32'] },
  { f: 's32-year-2024.html', set: ['s32-year-2025.html', 's32-year-tall-red.html'], ids: ['S32'], at: { S32: S4 }, has: ['s32-year-tall-red.html is'], only: ['S32'] },
  { f: 's32-year-2024.html', beside: ['s32-no-head-red.html'], ids: ['S32'], at: { S32: S4 }, has: ['s32-no-head-red.html draws no head band'], only: ['S32'] },
  { f: 's32-year-2025.html', ids: [], warns: [], has: ['compared with no sibling page'], only: ['S32'] },
  { f: 's32-year-2025.html', set: ['s32-year-2025.html'], ids: [], warns: [], has: ['compared with no sibling page'], only: ['S32'] },
  { f: 's32-year-2025.html', beside: ['s32-year-2025.html', 's32-year-2025.html#top', 's32-year-2025.html?again'], ids: [], warns: [], has: ['compared with no sibling page'], only: ['S32'] },
  { f: 's32-main-now.html', beside: ['s32-main-2025.html'], ids: [], warns: [], has: ['compared with no sibling page'], only: ['S32'] },
  { f: 's32-main-2024.html', ids: [], warns: [], has: ['compared with no sibling page (nav Year)'], only: ['S32'] },
  { f: 's32-main-2024.html', set: ['s32-main-2025.html', 's32-main-tall-red.html'], ids: ['S32'], at: { S32: S4 }, has: ['s32-main-tall-red.html is'], not: ['s32-main-2025.html'], only: ['S32'] },
  { f: 's32-main-2024.html', beside: ['s32-main-tall-red.html'], ids: ['S32'], at: { S32: S4 }, has: ['s32-main-tall-red.html is'], only: ['S32'] },
  { f: 's32-pager-1.html', set: ['s32-pager-2.html'], ids: [], warns: [], not: ['head band'], only: ['S32'] },
  { f: 's32-year-2024.html', set: ['s32-year-2024.html', 's32-year-tall-red.html'], ids: ['S32'], at: { S32: S4 }, has: ['s32-year-tall-red.html is'], not: ['no sibling page'], only: ['S32'] },
  { f: 'a11y-light-after-dark-red.html', ids: ['axe'], at: { axe: ['390x844', '360x780'] }, has: ['color-contrast'], only: ['axe'] },
  { f: 's39-sport-tabs-red.html', ids: ['S39'], at: { S39: S4 }, has: ['the swim tab shows 2 labels of another sport'] },
  { f: 's40-three-moments-red.html', ids: ['S40'], at: { S40: S4 }, has: ['3 moving moments on load'] },
  { f: 's40-h1-below-fold-red.html', ids: ['S40'], at: { S40: S4 }, has: ['h1 "Calvin" is not wholly in the first screen'] },
  { f: 's39-panel-rerender-red.html', ids: ['S39'], at: { S39: S4 }, has: ['the swim tab shows 1 label of another sport: ride'] },
  { f: 's40-two-elements-one-class-red.html', ids: ['S40'], at: { S40: S4 }, has: ['2 moving moments on load'] },
  { f: 's40-moment-off-right-red.html', ids: ['S40'], at: { S40: ['1440x900', '1280x800'] }, has: ['moving moment chart is not in view on load'], only: ['S40'] },
  { f: 's39-tablist-rerender-red.html', ids: ['S39'], at: { S39: S4 }, has: ['the swim tab shows 1 label of another sport: ride'], not: ['the run tab shows'] },
  { f: 's40-delayed-second-red.html', ids: ['S40'], at: { S40: S4 }, has: ['2 moving moments on load'] },
  { f: 's40-moment-below-fold-red.html', ids: ['S40'], at: { S40: S4 }, has: ['moving moment chart is not in view on load'] },
  { f: 's40-on-view-first-screen-red.html', ids: ['S40'], at: { S40: S4 }, has: ['2 moving moments on load'], only: ['S40'] },
  { f: 's40-stagger-mostly-below-red.html', ids: ['S40'], at: { S40: S4 }, has: ['is not in view on load'], only: ['S40'] },
  { f: 's38-home-v35-red.html', ids: ['S38'], at: { S38: S4 }, has: ['aside "Cycling? Count me in! A " 3.4px below the image and its shadow, needs 20px at 1440 wide', '8.9px below the image and its shadow, needs 16px at 390 wide', 'h1 "Calvin Loh" 10px right of'], only: ['S26', 'S38'] },
  { f: 's38-text-near-image-red.html', ids: ['S38'], at: { S38: S4 }, has: ['6px left of the image', 'above the image'] },
  { f: 's26-toggle-close-red.html', ids: ['S26'], at: { S26: ['390x844', '360x780'] }, has: ['14.8px from it', 'touches it'] },
  { f: 's26-toggle-none-red.html', ids: ['S26'], at: { S26: S4 }, has: ['no theme toggle'] },
  { f: 's26-toggle-offscreen-red.html', ids: ['S26'], at: { S26: S4 }, has: ['the theme toggle button is not visible'] },
  { f: 's26-theme-where-red.html', ids: ['S26'], at: { S26: S4 }, has: ['no theme toggle'] },
  { f: 's38-picture-shadow-red.html', ids: ['S38'], at: { S38: ['1440x900', '1280x800'] }, has: ['img: p "Caption under the shadow" 17px below the image and its shadow, needs 20px at 1440 wide'] },
  { f: 's26-theme-where-second-red.html', ids: ['S26'], at: { S26: S4 }, has: ['no theme toggle'] },
  { f: 's26-scroll-crowd-red.html', ids: ['S26'], at: { S26: S4 }, has: ['theme toggle: n "Crowding note" 7px from it'] },
  { f: 's26-scroll-unreachable-red.html', ids: ['S26'], at: { S26: S4 }, has: ['the theme toggle button is not visible'] },
  { f: 's26-fixed-below-red.html', ids: ['S26'], at: { S26: S4 }, has: ['the theme toggle button is not visible'] },
  { f: 's38-cropped-beside-red.html', ids: ['S38'], at: { S38: S4 }, has: ['cap "Caption" 6px right of the image'] },
  { f: 's26-fixed-transform-clip-red.html', ids: ['S26'], at: { S26: S4 }, has: ['the theme toggle button is not visible'] },
  { f: 's26-fixed-translate-clip-red.html', ids: ['S26'], at: { S26: S4 }, has: ['the theme toggle button is not visible'] },
  { f: 's26-fixed-zero-held-red.html', ids: ['S26'], at: { S26: S4 }, has: ['the theme toggle button is not visible'] },
  { f: 's38-fixed-image-red.html', ids: ['S38'], at: { S38: S4 }, has: ['6px right of the image and its shadow'] },
  { f: 's26-fixed-control-red.html', ids: ['S26'], at: { S26: S4 }, has: ['6px from it'] },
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
  { f: 'c2-v8-green.html', green: true, only: ['S21', 'S23', 'S24'], ignore: ['running text under 16px'] },
  { f: 's21-p2-green.html', green: true, only: ['S21', 'S23', 'S24'] }, 
  { f: 's21-p1-green.html', green: true, only: ['S21', 'S23', 'S24'] },
  { f: 'a11y-closed-details-green.html', green: true, warns: [] },
  { f: 'a11y-disabled-fieldset-green.html', green: true, warns: [] },
  { f: 's21-stacked-table-green.html', green: true, only: ['S21'] },
  { f: 's31-arrow-same-green.html', green: true, sizes: SIZES_PHONES, warns: ['S37'] },
  { f: 's31-card-parts-green.html', green: true, only: ['S31'] },
  { f: 's31-none-chapter-green.html', green: true, only: ['S31'] },
  { f: 's31-kind-part-green.html', green: true, only: ['S31'] },
  { f: 's31-patch-cards-green.html', green: true, only: ['S31'] },
  { f: 's32-main-2024.html', set: ['s32-main-2025.html'], green: true, only: ['S32'] },
  { f: 's32-year-2024.html', set: ['s32-year-2025.html'], green: true, only: ['S32'] },
  { f: 's39-sport-tabs-green.html', green: true, warns: [] },
  { f: 's39-hidden-desktop-tabs-green.html', green: true, warns: [] },
  { f: 's40-one-moment-green.html', green: true, warns: [] },
  { f: 's40-on-view-below-fold-green.html', green: true, warns: [] },
  { f: 's40-fade-slide-green.html', green: true, warns: [] },   // one element, opacity and transform: one moment
  { f: 's42-large-text-red.html', ids: ['S42'], at: { S42: ['390x844', '360x780'] }, has: ['at 200% text', 'years'] },
  { f: 's42-hidden-tab-red.html', ids: ['S42'], at: { S42: ['390x844', '360x780'] }, has: ['after pressing Swim'], not: ['at 100% text: '] },
  { f: 's42-last-tab-red.html', sizes: [[390, 844]], ids: ['S42'], has: ['after pressing Sport 14'] },
  { f: 's42-late-tab-red.html', sizes: [[390, 844]], ids: ['S42'], has: ['after pressing Swim'] },
  { f: 's42-late-list-red.html', sizes: [[390, 844]], ids: ['S42'], has: ['at 100% text: bar'] },
  { f: 's42-late-resize-red.html', sizes: [[390, 844]], ids: ['S42'], has: ['at 150% text: bar'] },
  { f: 's42-accordion-red.html', sizes: [[390, 844]], ids: ['S42'], has: ['after opening Swims'] },
  { f: 's42-accordion-tabs-red.html', sizes: [[390, 844]], ids: ['S42'], has: ['at 100% text after pressing 2026'] },
  { f: 's42-nested-tabs-red.html', sizes: [[390, 844]], ids: ['S42'], has: ['at 100% text after pressing 2026'] },
  { f: 's42-list-in-tab-red.html', sizes: [[390, 844]], ids: ['S42'], has: ['at 100% text after opening Pool'] },
  { f: 's42-monospace-red.html', sizes: [[390, 844]], ids: ['S42'], has: ['at 200% text: code'], not: ['at 100% text'] },
  { f: 's42-clipped-red.html', sizes: [[390, 844]], ids: ['S42'], has: ['cut off past the screen edge'] },
  { f: 's42-clipped-left-red.html', sizes: [[390, 844]], ids: ['S42'], has: ['cut off past the screen edge'], only: ['S42'] },
  { f: 's42-root-clip-red.html', sizes: [[390, 844]], ids: ['S42'], has: ['cut off past the screen edge'] },
  { f: 's42-clipped-green.html', sizes: [[390, 844]], green: true, warns: [], only: ['S42'] },
  { f: 's42-link-tab-red.html', sizes: [[390, 844]], ids: ['S42'], has: ['after pressing Swim', 'links to another page'], only: ['S42'] },
  { f: 's39-link-tabs-green.html', sizes: [[390, 844]], green: true, warns: [], only: ['S39', 'S42'] },
  { f: 's42-large-text-green.html', green: true, warns: [] },
  { f: 's42-media-query-green.html', green: true, warns: [] },
  { f: 'axe-slow-fade-green.html', green: true, warns: [], sizes: SIZES_DEFAULT },
  { f: 's38-home-v36-green.html', green: true, only: ['S26', 'S38'] },
  { f: 's26-theme-three-way-green.html', green: true, only: ['S26'] },
  { f: 's26-toggle-sibling-red.html', ids: ['S26'], at: { S26: ['1440x900', '1280x800', '390x844', '360x780'] }, has: ['control button'], only: ['S26'] },
  { f: 's38-small-background-green.html', green: true, only: ['S38'] },
  { f: 's26-switch-menu-green.html', green: true, only: ['S26'] },
  { f: 's26-absolute-outside-clip-green.html', green: true, only: ['S26'] },
  { f: 's38-form-controls-green.html', green: true, only: ['S38'] },
  { f: 'picks-template.html', from: '../../../references/picks-template.html', green: true, only: ['S26', 'S38'] },
  { f: 's38-picks-pairs-green.html', green: true, only: ['S26', 'S38'] },
  { f: 's38-text-near-image-green.html', green: true },
  { f: 's26-toggle-clear-green.html', green: true, warns: [] },
  { f: 's26-theme-scoped-green.html', green: true, warns: [] },
  { f: 's26-theme-color-attr-green.html', green: true, warns: [] },
  { f: 's26-toggle-labelledby-green.html', green: true, warns: [] },
  { f: 's38-clipped-lines-green.html', green: true, warns: [] },
  { f: 's26-toggle-scroll-green.html', green: true, warns: [] },
  { f: 's26-toggle-label-green.html', green: true, warns: [] },
  { f: 's38-scrim-green.html', green: true, warns: [] },
  { f: 's26-carousel-hidden-control-green.html', green: true, warns: [] },
  { f: 's38-clipped-shadow-green.html', green: true, warns: [] },
  { f: 's26-fixed-outside-clip-green.html', green: true, warns: [] },
  { f: 's26-toggle-half-clipped-green.html', green: true, warns: [] },
  { f: 's26-fixed-scroll-state-green.html', green: true, warns: [] },
  { f: 's26-fixed-held-tall-green.html', green: true, warns: [] },
  { f: 's26-fixed-zero-wrapper-green.html', green: true, warns: [] },
  { f: 's23-lead-bold-green.html', green: true, warns: [] },
  { f: 's36-shown-green.html', green: true, warns: [] },
  { f: 's37-ok-green.html', green: true, warns: [] },
  { f: 's47-button-states-red.html', ids: ['S47'], at: { S47: S2 }, has: ['button "Next week" (button.step, 1 like it) has no look of its own when: hover, pressed', 'when: pressed'], only: ['S47'] },
  { f: 's48-kind-red.html', ids: ['S48'], at: { S48: S2 }, design: '## Controls\n\n- button: the week steps\n', has: ['draws a summary ("More")'], only: ['S47', 'S48'] },
  { f: 's48-kind-red.html', ids: ['S48'], design: '## Colours\n', has: ['no "## Controls" section', 'button, summary'], only: ['S48'] },
  { f: 's47-twin-off-red.html', ids: ['S47'], at: { S47: S2 }, has: ['(button.b, 2 like it) has no look of its own when: off'], only: ['S47'] },
  { f: 's47-ground-only-red.html', ids: ['S47'], at: { S47: S2 }, has: ['when: hover, pressed'], only: ['S47'] },
  { f: 's47-region-red.html', ids: ['S47'], at: { S47: S2 }, has: ['button "Two"'], only: ['S47'] },
  { f: 's47-toggle-red.html', ids: ['S47'], at: { S47: S2 }, has: ['button "Bold" (button.b, 2 like it) has no look of its own when: selected'], only: ['S47'] },
  { f: 's49-short-red.html', ids: ['S49'], at: { S49: S2 }, has: ['"More weeks" moved'], only: ['S49'] },
  { f: 's50-summary-red.html', ids: ['S50'], at: { S50: S2 }, has: ['print leaves out what "March" holds'], only: ['S50'] },
  { f: 's53-form-red.html', ids: ['S53'], at: { S53: S2 }, has: ['pressing "Next week" changes what is on show'], only: ['S53'] },
  { f: 's47-class-state-green.html', green: true, warns: [], only: ['S47'] },
  { f: 's49-smooth-green.html', green: true, warns: [], only: ['S49'] },
  { f: 's51-slow-green.html', green: true, warns: [], only: ['S51'] },
  { f: 's47-near-ordinary-red.html', ids: ['S47'], at: { S47: S2 }, has: ['button "Bold" (button.b, 1 like it) has no look of its own when: selected'], only: ['S47'] },
  { f: 's47-theme-first-red.html', ids: ['S47'], at: { S47: S2 }, has: ['when: selected'], only: ['S47'] },
  { f: 's47-state-hooks-green.html', green: true, warns: [], only: ['S47'] },
  { f: 's52-form-red.html', ids: ['S52'], at: { S52: S2 }, has: ['the button "Show all" is shown and does nothing'], only: ['S52'] },
  { f: 's53-input-red.html', ids: ['S53'], at: { S53: S2 }, has: ['pressing "Next week" changes what is on show'], only: ['S53'] },
  { f: 's47-theme-twin-red.html', ids: ['S47'], at: { S47: S2 }, has: ['button "Bold" (button.b, 1 like it) has no look of its own when: selected'], only: ['S47'] },
  { f: 's47-script-hover-green.html', green: true, warns: [], only: ['S47'] },
  { f: 's47-redraw-green.html', green: true, warns: [], only: ['S47'] },
  { f: 's50-text-red.html', ids: ['S50'], at: { S50: S2 }, has: ['print leaves out what "March" holds'], only: ['S50'] },
  { f: 's53-hash-red.html', ids: ['S53'], at: { S53: S2 }, has: ['pressing "Highlights" changes what is on show'], only: ['S53'] },
  { f: 's54-oklch-green.html', green: true, warns: [], only: ['S54'] },
  { f: 's49-moves-red.html', ids: ['S49'], at: { S49: S2 }, has: ['"More weeks" moved'], only: ['S49'] },
  { f: 's50-print-red.html', ids: ['S50'], at: { S50: S2 }, has: ['print leaves out what "March" holds'], only: ['S50'] },
  { f: 's51-back-red.html', ids: ['S51'], at: { S51: S2 }, has: ['Back restores the page with the old one'], only: ['S51'] },
  { f: 's51-back-green.html', green: true, only: ['S51'] },
  { f: 's52-dead-red.html', ids: ['S52'], at: { S52: S2 }, has: ['the button "Show all" is shown and does nothing'], only: ['S52'] },
  { f: 's53-silent-red.html', ids: ['S53'], at: { S53: S2 }, has: ['pressing "Next week" changes what is on show'], only: ['S53'] },
  { f: 's54-dark-no-scheme-red.html', ids: ['S54'], at: { S54: S4 }, has: ['color-scheme: normal'], only: ['S54'] },
  { f: 'controls-green.html', green: true, warns: [], design: '## Controls\n\n- button\n- summary\n- radio\n- slider\n', only: ['S47', 'S48', 'S49', 'S50', 'S51', 'S52', 'S53', 'S54'] },
];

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
  await Promise.all(Array.from({ length: pool(3) }, async () => { const br = { b: await open() }; try {
    for (let x; (x = todo.shift());) {
      let p = join(dir, x.f);
      if (x.from) {   // a template, read where it lives, so the fixture cannot drift from it
        p = join(mkdtempSync(join(tmpdir(), 'a11y-fx-')), x.f);
        writeFileSync(p, readFileSync(join(dir, x.from), 'utf8').replace(/\{\{SHOT_\d_PATH\}\}/g, pathToFileURL(join(dir, 'me.png')).href));
      }
      if (!existsSync(p)) { problems.push(`missing fixture ${x.f}`); continue; }
      const opt = { sizes: x.sizes || SIZES_ALL, only: x.only || PROBE_IDS.filter((id) => !CONTROL_IDS.includes(id)), designMd: x.design };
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
  const self = (...a) => { const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), ...(chrome ? ['--chrome', chrome] : []), ...a], { encoding: 'utf8' }); return { rc: r.status, out: r.stdout, found: r.stdout.split('\n').filter((l) => /^\w+ (block|warn|review) /.test(l)) }; };
  const wideRed = [join(dir, 's42-clipped-red.html'), '--only', 'S21,S31,S42'], whole = self('--phones', ...wideRed), apart = [];
  for (const part of [SIZES_PHONES.slice(0, 3), SIZES_PHONES.slice(3)]) apart.push(...self('--at', part.map((s) => s.join('x')).join(','), ...wideRed).found);
  if (!whole.found.length || whole.found.join('\n') !== apart.join('\n')) problems.push(`--at: the sizes run apart find ${apart.length} lines, one --phones run ${whole.found.length}, or not the same ones`);
  const green = join(dir, 'a11y-green.html');
  for (const s of ['441x956', '390x844,390x844', '', '390x844']) if (self('--at', s, ...(s === '390x844' ? [] : ['--only', 'h1']), green).rc !== 2) problems.push(`--at "${s}" was not refused`);
  for (const s of ['--sizes', '--phones']) if (self('--at', '440x956', s, '--only', 'h1', green).rc !== 2) problems.push(`--at with ${s} was not refused`);
  const both = self('--at', '390x844', '--at', '1440x900', '--only', 'h1', green); if (!both.out.includes('sizes 1440x900 390x844;')) problems.push('--at twice does not run both sizes');
  const PAGE = '<!doctype html><html lang="en"><head><title>Served</title><meta name="viewport" content="width=device-width"></head><body><main><h1>Served</h1><p>Part one.</p>';
  const SERVED = [
    { n: 'stalled page', re: /cannot load/, loadMs: 2000, h: (req, res) => { res.writeHead(200, { 'Content-Type': 'text/html' }); res.write(PAGE + ' '.repeat(4096)); const t = setTimeout(() => res.end('<img src="me.png" width="40" height="40"></main></body></html>'), 30000); req.on('close', () => clearTimeout(t)); } },
    { n: 'no response headers', re: /cannot load/, loadMs: 2000, h: () => {} },
    { n: 'main thread blocked', re: /did not answer/, h: (req, res) => { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(PAGE + '<script>const rs = Object.getOwnPropertyDescriptor(Document.prototype, "readyState").get; Object.defineProperty(document, "readyState", { get() { const s = rs.call(this); if (s === "complete") setTimeout(() => { for (;;) {} }, 0); return s; } });</script></main></body></html>'); } },
    { n: 'HTTP 404 page', re: /HTTP 404/, h: (req, res) => { res.writeHead(404, { 'Content-Type': 'text/html' }); res.end(PAGE + '</main></body></html>'); } },
    { n: 'HTTP 500 page', re: /HTTP 500/, h: (req, res) => { res.writeHead(500, { 'Content-Type': 'text/html' }); res.end(PAGE + '</main></body></html>'); } },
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
  const argv = process.argv.slice(2); const opt = { sizes: SIZES_DEFAULT, only: null }; const files = [], beside = [], at = []; let fx = false, chrome, shotDir;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--sizes') { if (opt.sizes !== SIZES_PHONES) opt.sizes = SIZES_ALL; }
    else if (a === '--phones') opt.sizes = SIZES_PHONES;
    else if (a === '--at') {
      at.push(...(argv[++i] || '').split(',')); opt.sizes = SIZES_PHONES.filter((s) => at.includes(s.join('x')));
      if (opt.sizes.length !== at.length) { console.error('a11y_check: --at takes sizes, each once, from ' + SIZES_PHONES.map((s) => s.join('x')).join(',')); return 2; }
    }
    else if (a === '--fixtures') fx = true;
    else if (a === '--only') {
      opt.only = (argv[++i] || '').split(',');
      const bad = opt.only.filter((x) => !PROBE_IDS.includes(x));
      if (bad.length) { console.error(`a11y_check: unknown --only id ${bad.map((x) => '"' + x + '"').join(', ')}; ids: ${PROBE_IDS.join(',')}`); return 2; }
    }
    else if (a === '--beside' && argv[i + 1] && !argv[i + 1].startsWith('--')) beside.push(argv[++i]);
    else if (a === '--design-md' && argv[i + 1] && !argv[i + 1].startsWith('--')) {
      try { opt.designMd = readFileSync(argv[++i], 'utf8'); } catch (e) { console.error('a11y_check: cannot read --design-md: ' + e.message); return 2; }
    }
    else if (a === '--chrome') chrome = argv[++i];
    else if (a === '--shots') shotDir = argv[++i];
    else if (a.startsWith('--')) { console.error('usage: a11y_check.mjs [--sizes | --phones | --at WxH,WxH] [--only id,id] [--design-md <file>] [--beside <file-or-url>]... <file-or-url>... | --fixtures'); return 2; }
    else files.push(a);
  }
  if (!fx && !files.length) { console.error('usage: a11y_check.mjs [--sizes | --phones | --at WxH,WxH] [--only id,id] [--design-md <file>] [--beside <file-or-url>]... <file-or-url>... | --fixtures'); return 2; }
  if (at.length && argv.some((a) => a === '--sizes' || a === '--phones')) { console.error('a11y_check: --at names the sizes itself: leave out --sizes and --phones'); return 2; }
  if (at.length && (!opt.only || opt.only.includes('S36')) && !['1440x900', '360x780'].every((s) => at.includes(s))) {
    console.error('a11y_check: S36 compares 1440x900 with 360x780: name both in one --at, or leave S36 out with --only'); return 2;
  }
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
