import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { findChrome, launch, load, toUrl } from './cdp.mjs';

export const CONTROL_IDS = ['S47', 'S48', 'S49', 'S50', 'S51', 'S52', 'S53', 'S54'];
const NEEDS = { button: ['hover', 'focus', 'pressed'], link: ['hover', 'focus', 'pressed'], summary: ['hover', 'focus', 'pressed'], radio: ['hover', 'focus', 'pressed', 'selected'], slider: ['focus'] };
const PSEUDO = { hover: ['hover'], focus: ['focus', 'focus-visible'], pressed: ['active'] };

const isTheme = (s) => /\b(theme|dark|light)\b/i.test(String(s).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' '));

const HELPERS = `
window.__theme = ${isTheme};
window.__ctl = (e) => {
  const t = e.tagName, role = e.getAttribute('role'), type = (e.getAttribute('type') || '').toLowerCase();
  if (t === 'SUMMARY') return 'summary';
  if ((t === 'INPUT' && type === 'radio') || role === 'radio') return 'radio';
  if ((t === 'INPUT' && type === 'range') || role === 'slider') return 'slider';
  if (t === 'A') { const h = e.getAttribute('href'); return role === 'button' || h === null && (e.onclick || e.tabIndex >= 0 && e.hasAttribute('tabindex')) || h === '#' || /^javascript:/i.test(h || '') || ['aria-expanded', 'aria-controls', 'aria-pressed', 'aria-haspopup'].some((a) => e.hasAttribute(a)) ? 'link' : ''; }
  if (t === 'BUTTON' || role === 'button' || (t === 'INPUT' && ['button', 'submit', 'reset'].includes(type))) return 'button';
  return '';
};
window.__seen = (e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && e.getBoundingClientRect().width > 1;
window.__face = (e) => [...(e.labels || [])].filter(__seen);
window.__name = (e) => ((e.getAttribute('aria-label') || e.textContent.trim() || (e.labels && e.labels[0] && e.labels[0].textContent.trim()) || e.value || e.id || '') + '').replace(/\\s+/g, ' ').slice(0, 30);
window.__parts = (e) => {
  const all = [e, ...__face(e)];
  if (e.tagName === 'INPUT' && e.nextElementSibling) all.push(e.nextElementSibling);
  return [...new Set(all.flatMap((x) => [x, ...[...x.querySelectorAll('*')].slice(0, 30)]))];
};
window.__sig = (n) => {
  const e = typeof n === 'object' ? n : document.querySelector('[data-ctl="' + n + '"]'), out = [];
  const props = ['color', 'background-color', 'background-image', 'border-top-color', 'border-bottom-color', 'border-left-color', 'border-top-width', 'border-bottom-width', 'outline-style', 'outline-width', 'outline-color', 'box-shadow', 'opacity', 'transform', 'scale', 'translate', 'filter', 'text-decoration-line', 'text-decoration-color', 'text-decoration-thickness', 'font-weight', 'fill', 'stroke', 'visibility', 'display'];
  for (const x of __parts(e)) for (const p of [null, '::before', '::after']) {
    const s = getComputedStyle(x, p);
    if (p && s.content === 'none') { out.push(''); continue; }
    out.push(props.map((k) => s.getPropertyValue(k)).join(';') + (p ? s.content : ''));
  }
  return out.join('|');
};
window.__native = (e, kind) => {
  if (__face(e).length && !__seen(e)) return false;   // the label is what is drawn
  const s = getComputedStyle(e);
  if (kind === 'button') {
    const host = document.body.appendChild(document.createElement('div')), bare = host.attachShadow({ mode: 'open' }).appendChild(document.createElement('button'));
    const ground = getComputedStyle(bare).backgroundColor; host.remove();
    return s.appearance !== 'none' && s.borderTopStyle === 'outset' && s.backgroundColor === ground && s.backgroundImage === 'none';
  }
  if (kind === 'radio' || kind === 'slider') return e.tagName === 'INPUT' && s.appearance !== 'none';
  return false;
};`;

const MARK = `(() => {
  const groups = new Map();
  let marks = 0;
  for (const e of document.querySelectorAll('a, button, input, summary, [role]')) {
    const kind = __ctl(e);
    if (!kind || e.closest('[inert]') || !(__seen(e) || __face(e).length)) continue;
    const off = e.disabled || e.getAttribute('aria-disabled') === 'true';
    const key = kind + ' ' + e.tagName.toLowerCase() + [...e.classList].map((c) => '.' + c).join('') + ' ' + (e.closest('nav, header, main, footer, aside, dialog, form')?.tagName || '');
    let g = groups.get(key);
    if (!g) groups.set(key, g = { key, kind, count: 0, on: null, off: null });
    g.count++;
    const slot = off ? 'off' : 'on';
    if (g[slot] === null) { g[slot] = marks++; e.setAttribute('data-ctl', g[slot]); g[slot + 'Name'] = __name(e); g[slot + 'Native'] = __native(e, kind); }
    if (!off && g.sel === undefined && !__theme(__name(e) + ' ' + e.id) && ['aria-pressed', 'aria-selected', 'aria-checked', 'aria-current'].some((a) => e.hasAttribute(a))) {
      if (!e.hasAttribute('data-ctl')) e.setAttribute('data-ctl', marks++);
      g.sel = Number(e.getAttribute('data-ctl')); g.selName = __name(e);
    }
  }
  return [...groups.values()];
})()`;

const STILL = `{ const s = document.createElement('style'); s.textContent = '*,*::before,*::after{transition:none !important;scroll-behavior:auto !important}'; document.head.append(s); }`;

const FRAMES = `new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 250))))`;

const SELECTED = (n) => `(async () => {
  const e = document.querySelector('[data-ctl="${n}"]'), before = __sig(${n});
  const flip = ['aria-pressed', 'aria-selected', 'aria-checked'].find((a) => ['true', 'false'].includes(e.getAttribute(a)));
  let other;
  if (e.tagName === 'INPUT' && e.type === 'radio') {
    const was = [...document.querySelectorAll('input[type=radio]')].filter((r) => r.name === e.name && r.checked)[0];
    e.checked = !e.checked; other = __sig(${n}); e.checked = !e.checked; if (was) was.checked = true;
  } else if (flip) {
    const v = e.getAttribute(flip); e.setAttribute(flip, v === 'true' ? 'false' : 'true'); other = __sig(${n}); e.setAttribute(flip, v);
  } else if (e.hasAttribute('aria-current')) {
    const v = e.getAttribute('aria-current'); e.removeAttribute('aria-current'); other = __sig(${n}); e.setAttribute('aria-current', v);
  } else return null;
  if (other !== before) return true;
  const on = (x) => x.hasAttribute(flip || 'aria-current') && x.getAttribute(flip || 'aria-current') !== 'false';
  const near = e.closest('ul, ol, nav, [role=tablist], [role=group], [role=toolbar], [role=radiogroup]') || e.parentElement;
  const twins = [...near.querySelectorAll(e.tagName)].filter((x) => x !== e && __seen(x) && !x.disabled && !__theme(__name(x) + ' ' + x.id) && (!flip || x.hasAttribute(flip)) && on(x) !== on(e));
  if (twins.length) return twins.some((x) => __sig(x) !== before);
  if (flip !== 'aria-pressed' || (e.form && e.type !== 'button')) return false;
  e.click(); await ${FRAMES};
  if (!e.isConnected) return null;   // the script drew it anew: nothing to read
  const pressed = __sig(${n});
  e.click(); await ${FRAMES};
  return pressed !== before;
})()`;

const OFF = (n) => `(() => {
  const e = document.querySelector('[data-ctl="${n}"]'), before = __sig(${n}), a = e.getAttribute('aria-disabled');
  const d = e.disabled; if (d) e.disabled = false; if (a) e.removeAttribute('aria-disabled');
  const other = __sig(${n});
  if (d) e.disabled = true; if (a) e.setAttribute('aria-disabled', a);
  return other !== before;
})()`;

async function force(b, root, n, list) {
  const node = (await b.send('DOM.querySelector', { nodeId: root, selector: `[data-ctl="${n}"]` })).result.nodeId;
  const label = (await b.send('DOM.querySelectorAll', { nodeId: root, selector: 'label' })).result.nodeIds;
  const mine = new Set(await b.ev(`(() => { const e = document.querySelector('[data-ctl="${n}"]'), all = [...document.querySelectorAll('label')]; return [...(e.labels || [])].map((l) => all.indexOf(l)); })()`));
  for (const id of [node, ...label.filter((_, i) => mine.has(i))]) await b.send('CSS.forcePseudoState', { nodeId: id, forcedPseudoClasses: list });
}

const POINTER = { hover: ['pointerover', 'pointerenter', 'mouseover', 'mouseenter', 'pointermove', 'mousemove'], pressed: ['pointerdown', 'mousedown'],
  gone: ['pointerup', 'mouseup', 'pointerout', 'mouseout', 'pointerleave', 'mouseleave'] };
const FIRE = (n, types) => `(() => { const e = document.querySelector('[data-ctl="${n}"]');
  for (const x of [e, ...__face(e)]) {
    const r = x.getBoundingClientRect(), at = { pointerType: 'mouse', button: 0, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 };
    for (const t of ${JSON.stringify(types)}) {
      const stays = /(enter|leave)$/.test(t), E = t.startsWith('pointer') ? PointerEvent : MouseEvent;
      for (let y = x; y; y = /leave$/.test(t) ? y.parentElement : null) y.dispatchEvent(new E(t, { ...at, bubbles: !stays }));
    }
  }
})()`;

export async function controls(b, hover, press = true) {
  await b.send('DOM.enable'); await b.send('CSS.enable');
  await b.ev(HELPERS + `{ const s = document.createElement('style'); s.textContent = '*,*::before,*::after{transition:none !important}'; document.head.append(s); } 0`);
  const found = await b.ev(MARK), root = (await b.send('DOM.getDocument', { depth: 0 })).result.root.nodeId;
  for (const g of found) {
    g.states = {};
    const n = g.on ?? g.off;
    for (const state of NEEDS[g.kind]) {
      if (g.on === null || (state === 'hover' && !hover)) continue;
      if (state === 'selected') { const v = g.onNative || await b.ev(SELECTED(g.on)); if (v !== null) g.states.selected = v; continue; }
      if (g.onNative && state !== 'focus') { g.states[state] = true; continue; }
      const before = await b.ev(`__sig(${g.on})`);
      await force(b, root, g.on, PSEUDO[state]);
      g.states[state] = await b.ev(`__sig(${g.on})`) !== before;
      await force(b, root, g.on, []);
      if (!g.states[state] && press && POINTER[state]) {
        await b.ev(FIRE(g.on, POINTER[state]));
        await b.ev(FRAMES);
        g.states[state] = await b.ev(`__sig(${g.on})`) !== before;
        await b.ev(FIRE(g.on, POINTER.gone));
      }
    }
    const s = g.sel ?? g.on;
    if (press && g.kind !== 'radio' && s !== null && !isTheme((g.selName ?? g.onName) + ' ' + g.key)) { const v = await b.ev(SELECTED(s)); if (v !== null) g.states.selected = v; }
    if (g.off !== null && !g.offNative) g.states.off = await b.ev(OFF(g.off));
    g.name = g.onName ?? g.offName ?? String(n);
  }
  await b.ev(`document.querySelectorAll('[data-ctl]').forEach((e) => e.removeAttribute('data-ctl')); 0`);
  return found;
}

export function listedKinds(text) {
  const part = text.split(/^## Controls[^\n]*$/m)[1];
  if (part === undefined) return null;
  return [...part.split(/^## /m)[0].matchAll(/^\s*[-*]\s+\**`?([a-z]+)/gmi)].map((m) => m[1].toLowerCase());
}

function stateFindings(list, opt) {
  const out = [], design = opt.designMd;
  for (const g of list) {
    const lacks = Object.entries(g.states).filter(([, v]) => !v).map(([k]) => k);
    for (const [name, states] of [[g.name, lacks.filter((k) => k !== 'selected' || !g.selName)], [g.selName, lacks.filter((k) => k === 'selected' && g.selName)]]) {
      if (states.length) out.push({ id: 'S47', d: `${g.kind} "${name}" (${g.key.split(' ')[1]}, ${g.count} like it) has no look of its own when: ${states.join(', ')}` });
    }
  }
  const kinds = [...new Set(list.map((g) => g.kind))];
  if (!kinds.length) return out;
  if (design === undefined) return [...out, { id: 'S48', level: 'review', d: `no --design-md given: the kinds ${kinds.join(', ')} were not checked against it` }];
  const listed = listedKinds(design);
  if (listed === null) out.push({ id: 'S48', d: `DESIGN.md has no "## Controls" section; list the kinds this page draws there: ${kinds.join(', ')}` });
  else for (const k of kinds) if (!listed.includes(k)) out.push({ id: 'S48', d: `the page draws a ${k} ("${list.find((g) => g.kind === k).name}"), a kind DESIGN.md does not list under "## Controls"` });
  return out;
}

const STAYS = `(async () => {
  const out = [], list = [...document.querySelectorAll('summary, [aria-expanded]')].filter((e) => __seen(e) && !e.disabled).slice(0, 20);
  for (const e of list) {
    e.scrollIntoView({ block: 'center' }); await ${FRAMES};
    const top = e.getBoundingClientRect().top, y = scrollY;
    e.click(); await ${FRAMES};
    if (!e.isConnected || !__seen(e)) continue;
    const now = e.getBoundingClientRect().top, end = document.documentElement.scrollHeight - innerHeight;
    if (Math.abs(now - top) > 2 && !(y > end + 1 && now > top)) out.push('"' + __name(e) + '" moved ' + Math.round(Math.abs(now - top)) + 'px when it was pressed');
  }
  return out;
})()`;

const PRINTS = `(() => [...document.querySelectorAll('details:not([open])')].filter((d) => __seen(d))
  .filter((d) => [...d.children].some((c) => c.tagName !== 'SUMMARY' && getComputedStyle(c).display !== 'none' && !c.hidden && !c.checkVisibility())
    || [...d.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim()) && getComputedStyle(d, '::details-content').contentVisibility === 'hidden')
  .map((d) => 'print leaves out what "' + __name(d.querySelector('summary') || d) + '" holds'))()`;

const DEAD = `(() => [...document.querySelectorAll('button, input[type=button]')]
  .filter((e) => __seen(e) && !e.disabled && !(e.form && e.type !== 'button') && !e.hasAttribute('popovertarget') && !e.hasAttribute('command'))
  .map((e) => 'with script off the button "' + __name(e) + '" is shown and does nothing'))()`;

const SAYS = `(async () => {
  const out = [], seen = new Set(), live = () => [...document.querySelectorAll('[aria-live]:not([aria-live=off]), [role=status], [role=alert], [role=log], output')].map((e) => e.textContent).join('|');
  const list = [...document.querySelectorAll('button, input[type=button], [role=button]')].filter((e) => __seen(e) && !e.disabled && !(e.form && e.type !== 'button')
    && !['aria-expanded', 'aria-pressed', 'aria-selected', 'aria-checked', 'aria-haspopup', 'popovertarget', 'command'].some((a) => e.hasAttribute(a))
    && !e.closest('[role=tablist]') && !__theme(__name(e) + ' ' + e.id));
  for (const e of list.slice(0, 20)) {
    if (!e.isConnected || !__seen(e)) continue;
    const key = e.className + '|' + __name(e);
    if (seen.has(key)) continue;
    seen.add(key); e.focus();
    const words = document.body.innerText, said = live();
    e.click(); await ${FRAMES};
    if (document.activeElement === e && document.body.innerText !== words && live() === said) out.push('pressing "' + __name(e) + '" changes what is on show and tells a screen reader nothing (no live region changed)');
  }
  return out;
})()`;

const DARK = `(() => {
  const x = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = (c) => { x.clearRect(0, 0, 1, 1); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return x.getImageData(0, 0, 1, 1).data; };
  const m = [document.body, document.documentElement].map((e) => rgba(getComputedStyle(e).backgroundColor)).find((p) => p[3] > 0);
  if (!m || (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255 > 0.25) return [];
  const said = getComputedStyle(document.documentElement).colorScheme;
  return said.includes('dark') ? [] : ['the page is dark and the root says color-scheme: ' + said + '; the browser draws its own parts light'];
})()`;

const TOGGLE = `[...document.querySelectorAll('button, [role=switch], input[type=checkbox]')].find((e) => __theme((e.getAttribute('aria-label') || '') + ' ' + e.textContent + ' ' + e.id))`;
const LOOK = `document.documentElement.getAttribute('data-theme') + ' ' + getComputedStyle(document.body).backgroundColor + ' ' + getComputedStyle(document.documentElement).backgroundColor`;

const RESTORE = `(async () => {
  const t = ${TOGGLE};
  if (!t) return [];
  const store = () => JSON.stringify(Object.entries(localStorage)), put = (s) => { localStorage.clear(); for (const [k, v] of JSON.parse(s)) localStorage.setItem(k, v); };
  const first = store();
  t.click(); await ${FRAMES};
  const set = ${LOOK}, kept = store();
  if (kept === first) return [];
  t.click(); await ${FRAMES};
  put(kept); dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); await ${FRAMES};
  const back = ${LOOK};
  put(first);
  return back === set ? [] : ['after the theme was changed on a second page, Back restores the page with the old one'];
})()`;

export async function controlFindings(b, url, w, h, want, opt) {
  const out = [], add = (id, list) => { for (const d of list) out.push({ id, d }); };
  const fresh = async () => { await load(b, url, w, h, 'light', false, opt.loadMs); await b.ev(HELPERS + STILL + '0'); };
  if (want('S47') || want('S48')) {
    await fresh();
    out.push(...stateFindings(await controls(b, w >= 900, want('S47')), opt).filter((x) => want(x.id)));
  }
  if (want('S49')) { await fresh(); add('S49', await b.ev(STAYS)); }
  if (want('S50')) {
    await fresh();
    await b.send('Emulation.setEmulatedMedia', { media: 'print' });
    try { add('S50', await b.ev(PRINTS)); } finally { await b.send('Emulation.setEmulatedMedia', { media: '' }); }
  }
  if (want('S51')) { await fresh(); add('S51', await b.ev(RESTORE)); }
  if (want('S52')) {
    await b.send('Emulation.setScriptExecutionDisabled', { value: true });
    try { await fresh(); add('S52', await b.ev(DEAD)); } finally { await b.send('Emulation.setScriptExecutionDisabled', { value: false }); }
  }
  if (want('S53')) { await fresh(); add('S53', await b.ev(SAYS)); }
  return out;
}

export const darkFindings = async (b) => (await b.ev(DARK)).map((d) => ({ id: 'S54', d }));

async function main(files) {
  if (!files.length) { console.error('usage: controls.mjs <file-or-url>...'); return 2; }
  const exe = findChrome();
  if (!exe) { console.error('controls: no Chromium found; nothing was listed'); return 2; }
  const b = await launch(exe);
  try {
    for (const f of files) {
      await load(b, toUrl(f), 1440, 900, 'light', false);
      const list = await controls(b, true);
      for (const g of list) console.log(`${g.kind} ${g.key.split(' ')[1]} x${g.count} "${g.name}": ${Object.entries(g.states).map(([k, v]) => (v ? k : 'NO ' + k) + (k === 'selected' && g.selName && g.selName !== g.name ? ` ("${g.selName}")` : '')).join(', ') || 'no state read'}`);
      console.log(`controls: ${f}: ${[...new Set(list.map((g) => g.kind))].join(', ') || 'none'}`);
    }
  } catch (e) { console.error('controls: ' + e.message); return 2; } finally { b.close(); }
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) process.exit(await main(process.argv.slice(2)));
