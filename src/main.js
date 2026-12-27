import { simulate, lookup, rootOf, YEARS } from './sim.js';
import { CONCEPT, CONCEPTS } from './concepts.js';
import { spell } from './sounds.js';
import { nameOf, rootsOf, tell, BIG } from './history.js';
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

const S = { world: null, t: 0, playing: false, speed: 0, concept: 'stern', stack: [], all: false, colors: new Map() };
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

// ——— Welt laden ———
function openWorld(seed, at = null) {
  hush();
  S.playing = false;
  $('wait').hidden = false;
  requestAnimationFrame(() => setTimeout(() => {
    S.world = simulate(seed);
    S.stack = [];
    S.t = at ?? (calm.matches ? YEARS : 0);
    store.set('seed', seed);
    if (location.hash.slice(1) !== seed) location.hash = seed;
    map.setWorld(S.world);
    $('labels').replaceChildren(...S.world.islands.map((i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'tag'; b.hidden = true; b.dataset.island = i.id;
      b.innerHTML = '<span class="w"></span><small></small>';
      return b;
    }));
    $('marks').innerHTML = S.world.events.filter((e) => e.type === 'siedlung' || (e.type === 'tod'))
      .map((e) => `<i class="${e.type}" style="left:${(e.y / YEARS) * 100}%"></i>`).join('');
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
  S.colors = new Map(rootsOf(S.world, concept).map((r, i) => [r, PALETTE[i % PALETTE.length]]));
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
    const root = hit ? rootOf(world, hit.word) : null, color = hit ? S.colors.get(root) : null;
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
const RENDER = { word: pages.wordPage, lang: pages.langPage, concept: pages.conceptPage, chronicle: pages.chroniclePage, tree: pages.treePage, world: pages.worldPage };
const TITLES = { word: 'Wortgeschichte', lang: 'Insel und Sprache', concept: 'Wort wählen', chronicle: 'Chronik', tree: 'Stammbaum', world: 'Welt' };
let sheetYear = -1, sheetTimer = 0;
function render() {
  hush();
  const p = S.stack.at(-1), body = $('sheet-body');
  const open = new Set([...body.querySelectorAll('details[open]')].map((d) => d.dataset.key));
  body.innerHTML = RENDER[p.page]({ world: S.world, year: yearNow(), concept: S.concept, all: S.all }, p.id);
  body.querySelectorAll('details').forEach((d) => { d.open = open.has(d.dataset.key); });
  sheetYear = yearNow();
}
function refresh() {
  const p = S.stack.at(-1);
  if (p.page === 'world' || sheetYear === yearNow() || sheetTimer) return;
  sheetTimer = setTimeout(() => { sheetTimer = 0; if (S.stack.length && S.stack.at(-1).page !== 'world') render(); }, 160);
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
  const el = ev.target.closest('[data-go],[data-concept],[data-all],[data-act],[data-say],[data-story],#listen,.tag');
  if (!el || !S.world) return;
  if (el.classList.contains('tag')) return el.dataset.word ? open('word', +el.dataset.word, true) : open('lang', +el.dataset.lang, true);
  if (el.id === 'listen') { close(); return tour(el); }
  if (el.dataset.say) return perform(el, [{ form: el.dataset.say, island: islandOf(el.dataset.lang) }]);
  if (el.dataset.story) return story(el);
  if (el.dataset.concept) { follow(el.dataset.concept); close(); return paint(true); }
  if (el.dataset.all !== undefined) { S.all = !!el.dataset.all; return render(); }
  if (el.dataset.act === 'new') return openWorld(freshName());
  if (el.dataset.act === 'copy') {
    const done = (t) => { el.textContent = t; };
    return navigator.clipboard?.writeText(S.world.seed).then(() => done('Kopiert'), () => done(S.world.seed)) ?? done(S.world.seed);
  }
  const nav = !!el.closest('#nav,#top,#news');
  if (nav && S.stack.at(-1)?.page === el.dataset.go) return close();
  open(el.dataset.go, el.dataset.id === undefined ? null : +el.dataset.id, nav);
});
document.addEventListener('submit', (ev) => {
  ev.preventDefault();
  const name = slug($('world-name').value);
  if (name) openWorld(name);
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
addEventListener('hashchange', () => { const s = slug(location.hash.slice(1)); if (s && s !== S.world?.seed) openWorld(s); });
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
  const seed = slug(location.hash.slice(1)) || kept?.seed || slug(store.get('seed') || '') || 'nebelriff-1';
  openWorld(seed, kept?.seed === seed ? kept.t : null);
  requestAnimationFrame(frame);
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => (S.world ? { seed: S.world.seed, t: S.t, concept: S.concept } : {}));
if (hot?.ready) hot.ready(start); else start(hot?.data ?? {});
