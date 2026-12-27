import { simulate, lookup, rootOf, YEARS } from './sim.js';
import { grow } from './grammar.js';
import { VERBS } from './german.js';
import { CONCEPT, CONCEPTS } from './concepts.js';
import { spell } from './sounds.js';
import { nameOf, rootsOf, rootKey, langOn, tell, BIG } from './history.js';
import { IslandMap } from './map.js';
import { say, hush, canSpeak } from './voice.js';
import * as pages from './panels.js';

const $ = (id) => document.getElementById(id);
const PALETTE = ['#ffffff', '#ffd84d', '#ff9c85', '#b9ec7a', '#d9b8ff', '#ffb0dc', '#ffb84d', '#8df0e4', '#e3dcc0', '#a9ccff'];
const SPEEDS = [12, 30, 80], SPEED_NAMES = ['ruhig', 'zügig', 'schnell'];
const PLACES = ['korallen', 'mond', 'perlen', 'nebel', 'salz', 'muschel', 'wolken', 'sturm', 'feder', 'sternen', 'schaum', 'mangroven', 'delfin', 'palmen', 'flut', 'wind'];
const SPOTS = ['bucht', 'riff', 'kap', 'hafen', 'atoll', 'sund', 'lagune', 'ufer'];
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const map = new IslandMap($('map'));

const S = { world: null, base: null, alt: null, acts: [], draft: { type: 'schiff', a: 0, b: 1 },
  plan: { subject: 'vogel', adjective: 'gross', plural: true, verb: 'sehen', object: 'stern', past: true, neg: false },
  t: 0, playing: false, speed: 0, concept: 'stern', stack: [], all: false, colors: new Map() };
const yearNow = () => Math.floor(S.t);
const store = {
  get(k) { try { return localStorage.getItem(`wortinseln.${k}`); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(`wortinseln.${k}`, v); } catch { /* privater Modus */ } },
};
const RESERVED = /^(settings|sidebar|customize|upgrade|downloads|comment-.*)$/;
export function slug(text) {
  const s = text.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return RESERVED.test(s) ? `welt-${s}` : s;
}
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const freshName = () => `${pick(PLACES)}${pick(SPOTS)}-${1 + Math.floor(Math.random() * 999)}`;

// Eingriffe stehen hinter dem Weltnamen, etwa nebelriff-1--s850-3-7--u1200-4
const CODE = { s: 'schiff', u: 'unglueck', t: 'trennung' };
const encode = (seed, acts) => [seed, ...acts.map((a) => `${a.type[0]}${a.y}-${a.a}${a.b === undefined ? '' : `-${a.b}`}`)].join('--');
function decode(text) {
  const [name, ...rest] = text.split('--');
  const acts = rest.map((r) => r.match(/^([sut])(\d{1,4})-(\d)(?:-(\d))?$/)).filter(Boolean)
    .map((m) => ({ y: +m[2], type: CODE[m[1]], a: +m[3], ...(m[1] === 'u' ? {} : { b: +(m[4] ?? m[3]) }) }))
    .filter((a) => a.y >= 1 && a.y <= YEARS && a.a !== a.b).slice(0, 6);
  return { seed: slug(name), acts };
}
const fullName = () => encode(S.base.seed, S.acts);
const grammars = new WeakMap();
const grammarOf = (world) => { if (!grammars.has(world)) grammars.set(world, grow(world)); return grammars.get(world); };

// ——— Welt laden ———
function openWorld(name, at = null, showAlt = true) {
  const { seed, acts } = decode(name);
  if (!seed) return;
  hush();
  S.playing = false;
  $('wait').hidden = false;
  requestAnimationFrame(() => setTimeout(() => {
    if (S.base?.seed !== seed) S.base = simulate(seed);
    S.acts = acts.filter((a) => a.a < S.base.islands.length && (a.b === undefined || a.b < S.base.islands.length)).sort((x, y) => x.y - y.y);
    S.alt = S.acts.length ? simulate(seed, S.acts, S.base) : null;
    S.world = S.alt && showAlt ? S.alt : S.base;
    S.stack = [];
    S.t = at ?? (calm.matches ? YEARS : 0);
    store.set('seed', fullName());
    if (location.hash.slice(1) !== fullName()) location.hash = fullName();
    map.setWorld(S.world);
    $('labels').replaceChildren(...S.world.islands.map((i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'tag'; b.hidden = true; b.dataset.island = i.id;
      b.innerHTML = '<span class="w"></span><small></small>';
      return b;
    }));
    $('marks').innerHTML = S.world.events.filter((e) => e.type === 'siedlung' || (e.type === 'tod'))
      .map((e) => `<i class="${e.type}" style="left:${(e.y / YEARS) * 100}%"></i>`).join('')
      + S.acts.map((a) => `<i class="mine" style="left:${(a.y / YEARS) * 100}%"></i>`).join('');
    $('paths').hidden = !S.alt;
    follow(S.concept);
    layout();
    showSheet();
    $('wait').hidden = true;
    play(at === null && !calm.matches);
  }, 30));
}

function follow(concept) {
  S.concept = concept;
  store.set('concept', concept);
  // Dasselbe alte Wort hat in beiden Verläufen dieselbe Farbe
  const keys = [S.base, S.alt].filter(Boolean).flatMap((w) => rootsOf(w, concept).map((r) => ({ key: rootKey(w, r), y: w.words[r].year })));
  keys.sort((a, b) => a.y - b.y);
  S.colors = new Map([...new Set(keys.map((k) => k.key))].map((k, i) => [k, PALETTE[i % PALETTE.length]]));
  $('concept-name').textContent = CONCEPT[concept].gloss;
}

let size = '';
function layout() {
  if (!S.world) return;
  const box = $('map').getBoundingClientRect(), night = getComputedStyle(document.documentElement).getPropertyValue('--night').trim() === '1';
  const flat = matchMedia('(orientation: landscape) and (max-height: 520px)').matches;
  const insets = { top: flat ? 6 : $('top').offsetHeight + 4, bottom: 10 };
  const key = [box.width, box.height, insets.top, night, S.world.seed].join();
  if (key !== size && box.width && box.height) { size = key; map.layout(box.width, box.height, insets, night); }
  paint(true);
}

const colorOf = (world, word) => S.colors.get(rootKey(world, rootOf(world, word)));
function choosePath(alt) {
  if (!S.alt || S.world === (alt ? S.alt : S.base)) return;
  hush();
  S.world = alt ? S.alt : S.base;
  map.setWorld(S.world);
  paint(true);
}

// ——— Anzeige für das aktuelle Jahr ———
let shown = -1, told = null, toldAt = 0;
function paint(force) {
  const y = yearNow();
  if (y === shown && !force) return;
  const jump = force || y < shown || y - shown > 25;
  shown = y;
  $('year').textContent = y;
  $('time').value = y;
  $('time').style.setProperty('--p', `${(y / YEARS) * 100}%`);
  const { world } = S, halos = [], roots = new Set();
  let count = 0;
  for (const I of world.islands) {
    const L = world.langs.find((l) => l.island === I.id && l.born <= y && (l.died === null || l.died > y));
    const tag = $('labels').children[I.id], hit = L && lookup(world, L, S.concept, y);
    tag.hidden = !L;
    if (!L) continue;
    const root = hit ? rootOf(world, hit.word) : null, color = hit ? colorOf(world, hit.word) : null;
    if (hit) { roots.add(root); count++; halos[I.id] = color; }
    const text = hit ? spell(hit.form) : 'kein Wort';
    const [w, small] = tag.children;
    if (w.textContent !== text) {
      w.textContent = text;
      if (!jump && !calm.matches && tag.animate) tag.animate([{ transform: 'translate(-50%,0) scale(1.22)' }, { transform: 'translate(-50%,0) scale(1)' }], { duration: 600, easing: 'ease-out' });
    }
    small.textContent = nameOf(world, L.id, y);
    tag.classList.toggle('none', !hit);
    tag.classList.toggle('loan', !!hit && ['lehn', 'zuflucht', 'substrat'].includes(hit.word.origin.type));
    tag.dataset.lang = L.id;
    tag.dataset.word = hit ? hit.word.id : '';
    tag.style.background = color || '';
    const [sx, sy] = map.toScreen(I.x, I.y + I.r * 0.74);
    tag.style.left = `${sx}px`; tag.style.top = `${sy}px`;
    const half = tag.offsetWidth / 2 + 4;
    tag.style.left = `${Math.max(half, Math.min(map.view.w - half, sx))}px`;
  }
  map.setHalos(halos);
  $('concept-count').textContent = !count ? 'noch unbekannt' : roots.size === 1 ? 'überall dasselbe Wort' : `${roots.size} Wörter verschiedener Herkunft`;
  document.querySelectorAll('#paths button[data-path]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.path === 'alt') === (world === S.alt))));
  ticker(y, jump);
  if (S.stack.length) refresh();
}

function ticker(y, jump) {
  const now = performance.now();
  if (y < 40) { $('news-text').textContent = 'Tippe auf ein Wort, um seine Geschichte zu lesen.'; told = null; toldAt = now; return; }
  if (!jump && now - toldAt < 3200) return;
  let last = null;
  for (const e of S.world.events) {
    if (e.y > y) break;
    if (BIG.has(e.type) || e.concept === S.concept) last = e;
  }
  if (!last || last === told || (!told && last.type === 'anfang' && !jump)) return;
  const text = tell(S.world, last);
  if (!text) return;
  told = last; toldAt = now;
  $('news-text').textContent = `${last.y}: ${text}`;
}

// ——— Zeit ———
function play(on) {
  if (on) hush();
  if (on && S.t >= YEARS) S.t = 0;
  S.playing = on;
  $('play').setAttribute('aria-label', on ? 'Anhalten' : 'Abspielen');
  $('play').classList.toggle('on', on);
}
let before = 0, clock = 0, drawn = -1;
function frame(now) {
  const dt = Math.min(0.1, (now - before) / 1000);
  before = now;
  if (S.world && $('wait').hidden) {
    if (S.playing) {
      S.t = Math.min(YEARS, S.t + dt * SPEEDS[S.speed]);
      if (S.t >= YEARS) play(false);
    }
    paint(false);
    if (!calm.matches) clock += dt;
    if (!calm.matches || drawn !== S.t) { map.draw(S.t, clock, S.concept); drawn = S.t; }
  }
  requestAnimationFrame(frame);
}

// ——— Blatt ———
const RENDER = { word: pages.wordPage, lang: pages.langPage, concept: pages.conceptPage, chronicle: pages.chroniclePage, tree: pages.treePage, world: pages.worldPage, sentence: pages.sentencePage, act: pages.actPage, compare: pages.comparePage };
const TITLES = { word: 'Wortgeschichte', lang: 'Insel und Sprache', concept: 'Wort wählen', chronicle: 'Chronik', tree: 'Stammbaum', world: 'Welt', sentence: 'Sätze', act: 'Eingreifen', compare: 'Vergleich' };
const LIVE = (p) => p.page !== 'world';
let sheetYear = -1, sheetTimer = 0;
// Vorauswahl beim Eingreifen immer auf bewohnte Inseln legen
function fixDraft() {
  const d = S.draft, y = yearNow(), full = S.world.islands.filter((i) => langOn(S.world, i.id, y)).map((i) => i.id);
  if (!full.includes(d.a)) d.a = full[0];
  const goals = (d.type === 'schiff' ? S.world.islands.map((i) => i.id) : full).filter((i) => i !== d.a);
  if (!goals.includes(d.b)) d.b = goals.find((i) => !full.includes(i)) ?? goals[0];
}
function render() {
  hush();
  fixDraft();
  const p = S.stack.at(-1), body = $('sheet-body');
  const open = new Set([...body.querySelectorAll('details[open]')].map((d) => d.dataset.key));
  body.innerHTML = RENDER[p.page]({
    world: S.world, year: yearNow(), concept: S.concept, all: S.all, plan: S.plan, draft: S.draft, acts: S.acts, colorOf,
    base: S.base, alt: S.alt, showAlt: S.world === S.alt, other: S.alt ? (S.world === S.alt ? S.base : S.alt) : null,
    get grammar() { return grammarOf(S.world); },
  }, p.id);
  body.querySelectorAll('details').forEach((d) => { d.open = open.has(d.dataset.key); });
  sheetYear = yearNow();
}
function refresh() {
  const p = S.stack.at(-1);
  if (!LIVE(p) || document.activeElement?.tagName === 'SELECT' || sheetYear === yearNow() || sheetTimer) return;
  sheetTimer = setTimeout(() => { sheetTimer = 0; if (S.stack.length && LIVE(S.stack.at(-1))) render(); }, 160);
}
function showSheet() {
  const p = S.stack.at(-1);
  document.body.classList.toggle('reading', !!p);
  $('sheet').hidden = !p;
  document.querySelectorAll('#nav button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.go === p?.page)));
  if (!p) return;
  $('sheet-title').textContent = TITLES[p.page];
  $('back').hidden = S.stack.length < 2;
  $('sheet-body').innerHTML = '';
  render();
  $('sheet-body').scrollTop = p.scroll || 0;
}
function open(page, id = null, root = false) {
  play(false);
  if (root) S.stack = [];
  else if (S.stack.length) S.stack.at(-1).scroll = $('sheet-body').scrollTop;
  S.stack.push({ page, id });
  showSheet();
  $('sheet-body').focus({ preventScroll: true });
}
function close() { hush(); S.stack = []; showSheet(); }

// ——— Stimmen ———
let speaking = null;
function perform(button, list) {
  if (speaking === button) return hush();
  hush();
  speaking = button;
  button.classList.add('on');
  let lit = null;
  const light = (el) => { lit?.classList.remove('now'); lit = el; el?.classList.add('now'); };
  say(list.map((x) => ({ ...x, show: () => { light(x.el); if (x.scroll) x.el.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' }); } })), () => {
    light(null);
    button.classList.remove('on');
    if (speaking === button) speaking = null;
  });
}
const islandOf = (lang) => S.world.langs[lang].island;
function tour(button) {
  play(false);
  const list = [];
  for (const el of $('labels').children) {
    if (el.hidden || !el.dataset.word) continue;
    const { form } = lookup(S.world, S.world.langs[el.dataset.lang], S.concept, yearNow());
    list.push({ el, form, island: +el.dataset.island });
  }
  list.sort((a, b) => S.world.islands[a.island].y - S.world.islands[b.island].y);
  perform(button, list);
}
function story(button) {
  // Nur Stationen, an denen sich der Klang oder die Insel ändert
  let last = '';
  const list = [...document.querySelectorAll('#sheet-body > .line > li')].map((el) => {
    const ear = el.querySelector('.ear');
    return { el, scroll: true, form: ear.dataset.say, island: islandOf(ear.dataset.lang) };
  }).filter((x) => { const key = x.form + x.island, fresh = key !== last; last = key; return fresh; });
  perform(button, list);
}

// ——— Bedienung ———
document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-go],[data-concept],[data-all],[data-act],[data-say],[data-story],[data-chorus],[data-flag],[data-kind],[data-undo],[data-path],#listen,.tag');
  if (!el || !S.world) return;
  if (el.classList.contains('tag')) return el.dataset.word ? open('word', +el.dataset.word, true) : open('lang', +el.dataset.lang, true);
  if (el.id === 'listen') { close(); return tour(el); }
  if (el.dataset.say) return perform(el, [{ form: el.dataset.say, island: islandOf(el.dataset.lang) }]);
  if (el.dataset.story) return story(el);
  if (el.dataset.chorus) {
    return perform(el, [...document.querySelectorAll('#sheet-body .said')].map((li) => {
      const ear = li.querySelector('.ear');
      return { el: li, scroll: true, form: ear.dataset.say, island: islandOf(ear.dataset.lang) };
    }));
  }
  if (el.dataset.flag) { S.plan[el.dataset.flag] = !S.plan[el.dataset.flag]; return render(); }
  if (el.dataset.kind) { S.draft.type = el.dataset.kind; return render(); }
  if (el.dataset.path) { close(); return choosePath(el.dataset.path === 'alt'); }
  if (el.dataset.undo) return change(S.acts.filter((_, i) => i !== +el.dataset.undo), S.t);
  if (el.dataset.act === 'do') {
    const { type, a, b } = S.draft, y = Math.max(1, yearNow() + 1);
    return change([...S.acts, { y, type, a, ...(type === 'unglueck' ? {} : { b }) }], Math.max(0, y - 25), true);
  }
  if (el.dataset.concept) { follow(el.dataset.concept); close(); return paint(true); }
  if (el.dataset.all !== undefined) { S.all = !!el.dataset.all; return render(); }
  if (el.dataset.act === 'new') return openWorld(freshName());
  if (el.dataset.act === 'copy') {
    const done = (t) => { el.textContent = t; };
    return navigator.clipboard?.writeText(fullName()).then(() => done('Kopiert'), () => done(fullName())) ?? done(fullName());
  }
  const nav = !!el.closest('#nav,#top,#news,#paths');
  if (nav && S.stack.at(-1)?.page === el.dataset.go) return close();
  open(el.dataset.go, el.dataset.id === undefined ? null : +el.dataset.id, nav);
});
function change(acts, t, run = false) {
  openWorld(encode(S.base.seed, acts), t);
  if (run && !calm.matches) setTimeout(function go() { if ($('wait').hidden) play(true); else setTimeout(go, 60); }, 80);
}
document.addEventListener('change', (ev) => {
  const f = ev.target.dataset?.field, v = ev.target.value;
  if (!f) return;
  if (f === 'act-a') S.draft.a = +v;
  else if (f === 'act-b') S.draft.b = +v;
  else S.plan[f] = v || null;
  if (f === 'verb') S.plan.object = VERBS[v][4] ? S.plan.object || 'stern' : null;
  render();
});
document.addEventListener('submit', (ev) => {
  ev.preventDefault();
  const name = $('world-name').value.trim();
  if (decode(name).seed) openWorld(name);
});
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && S.stack.length) close();
  else if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.closest?.('g[data-go]')) { ev.preventDefault(); open('lang', +ev.target.closest('g').dataset.id); }
});
$('back').onclick = () => { S.stack.pop(); showSheet(); };
$('close').onclick = close;
$('play').onclick = () => { if (!S.playing && matchMedia('(max-width: 819px)').matches) close(); play(!S.playing); };
$('speed').onclick = () => { S.speed = (S.speed + 1) % SPEEDS.length; $('speed').textContent = SPEED_NAMES[S.speed]; };
$('listen').hidden = !canSpeak;
$('time').max = YEARS;
$('time').oninput = (ev) => { play(false); S.t = +ev.target.value; paint(true); };
addEventListener('hashchange', () => { const s = location.hash.slice(1); if (decode(s).seed && S.base && s !== fullName()) openWorld(s); });
let resizeTimer = 0;
const boxObserver = new ResizeObserver(() => { clearTimeout(resizeTimer); resizeTimer = setTimeout(layout, 120); });
boxObserver.observe($('map'));
const themeObserver = new MutationObserver(layout);
themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', layout);
document.fonts?.ready.then(() => S.world && paint(true));

function start(kept) {
  const c = kept?.concept || store.get('concept');
  if (CONCEPT[c]) S.concept = c;
  const name = [location.hash.slice(1), kept?.seed, store.get('seed'), 'nebelriff-1'].find((s) => s && decode(s).seed);
  openWorld(name, kept?.seed === name ? kept.t : null);
  requestAnimationFrame(frame);
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => (S.world ? { seed: fullName(), t: S.t, concept: S.concept } : {}));
if (hot?.ready) hot.ready(start); else start(hot?.data ?? {});
