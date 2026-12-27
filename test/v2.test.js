import test from 'node:test';
import assert from 'node:assert/strict';
import { simulate, formAt, lookup, YEARS } from '../src/sim.js';
import { grow, inflect, grammarAt, sentence, markerForm } from '../src/grammar.js';
import { german, SUBJECTS, OBJECTS, VERBS, ADJECTIVES } from '../src/german.js';
import { langOn, sameWords, partings } from '../src/history.js';
import { CONCEPTS } from '../src/concepts.js';
import * as pages from '../src/panels.js';

const SEEDS = ['nebelriff-1', 'v2-a', 'v2-b', 'v2-c', 'v2-d'];
const bases = SEEDS.map((s) => simulate(s));
const actsFor = (w) => {
  const first = w.langs[0].island, kids = w.langs.filter((l) => l.how === 'siedlung' && l.born < 900);
  const free = w.islands.find((i) => !langOn(w, i.id, 60)).id;
  return [
    [{ y: 60, type: 'schiff', a: first, b: free }],
    [{ y: 1000, type: 'schiff', a: first, b: kids.at(-1).island }],
    [{ y: 1000, type: 'unglueck', a: kids[0].island }],
    [{ y: 900, type: 'trennung', a: first, b: kids[0].island }],
    [{ y: 500, type: 'unglueck', a: first }, { y: 1200, type: 'schiff', a: kids[0].island, b: first }, { y: 1500, type: 'trennung', a: kids[0].island, b: first }],
  ];
};
const altered = bases.flatMap((b) => actsFor(b).map((acts) => ({ b, acts, w: simulate(b.seed, acts, b) })));

test('ein Eingriff wirkt nie rückwirkend', () => {
  for (const { b, acts, w } of altered) {
    const y = acts[0].y;
    assert.deepEqual(w.events.filter((e) => e.y < y), b.events.filter((e) => e.y < y));
    assert.deepEqual(w.changes.filter((c) => c.y < y), b.changes.filter((c) => c.y < y));
    for (const p of partings(b, w)) assert.ok(p === null || p >= y);
  }
});

test('gleicher Eingriff, gleiche Folgen, auch ohne vorliegende Ausgangswelt', () => {
  const { b, acts, w } = altered[2];
  assert.deepEqual(simulate(b.seed, acts), w);
  assert.deepEqual(simulate(b.seed), b);
});

test('ein wirkungsloser Eingriff ändert nichts: Die Würfel sind dieselben', () => {
  for (const b of bases) {
    const free = b.islands.find((i) => !langOn(b, i.id, 5)).id;
    const w = simulate(b.seed, [{ y: 5, type: 'unglueck', a: free }], b);
    delete w.acts;
    assert.deepEqual(w, b);
  }
});

test('Folgen breiten sich allmählich aus', () => {
  let near = 0, n = 0;
  for (const { b, acts, w } of altered) {
    if (acts.length > 1 || acts[0].y < 500) continue;
    for (const i of b.islands) { const s = sameWords(b, w, i.id, acts[0].y + 20); if (s !== null && i.id !== acts[0].a && i.id !== acts[0].b) { near += s; n++; } }
  }
  assert.ok(near / n > 97, `nach 20 Jahren noch ${near / n} % gleich`);
});

test('getrennte Inseln tauschen nichts mehr aus', () => {
  for (const { acts, w } of altered) for (const cut of acts.filter((a) => a.type === 'trennung')) {
    for (const e of w.events) {
      if (e.y <= cut.y || !['lehn', 'siedlung', 'sprachwechsel', 'laut'].includes(e.type) || e.from === null || e.from === undefined) continue;
      const pair = [w.langs[e.lang].island, w.langs[e.from].island];
      if (e.type === 'laut' && e.y < cut.y + 61) continue; // war schon unterwegs
      assert.ok(!(pair.includes(cut.a) && pair.includes(cut.b)), `${w.seed} ${e.type} ${e.y}`);
    }
  }
});

test('ohne Endungen ergibt die Beugung genau das Wort', () => {
  for (const w of bases) for (const x of w.words) for (const d of [0, 250, YEARS]) {
    const L = w.langs[x.lang], y = Math.min(x.year + d, L.died === null ? YEARS : L.died - 1, x.end ? x.end.y - 1 : YEARS);
    if (y >= x.year) assert.equal(inflect(w, x, [], y), formAt(x, y));
  }
});

test('Grammatik: gleiche Welt, gleiche Grammatik, und jedes Hilfswort war einmal ein Wort', () => {
  const kinds = new Set();
  for (const w of bases) {
    const g = grow(w);
    assert.deepEqual(grow(w), g);
    for (const e of g.events) {
      kinds.add(e.type);
      if (e.type !== 'hilfswort') continue;
      const m = e.marker, src = lookup(w, w.langs[e.lang], m.concept, e.y);
      assert.equal(src.word.id, m.word); assert.equal(src.form, m.full);
      assert.ok(m.full.startsWith(m.log[0].form));
    }
    for (const m of g.markers) assert.ok(m.log.every((e, i) => !i || e.y >= m.log[i - 1].y));
  }
  for (const k of ['hilfswort', 'endung', 'satzbau', 'eigenschaft', 'abgeloest']) assert.ok(kinds.has(k), k);
});

test('jeder Satz ist auf jeder Insel sagbar', () => {
  const w = bases[0], g = grow(w);
  for (const year of [0, 800, 1600, YEARS]) for (const L of w.langs) {
    if (langOn(w, L.island, year) !== L) continue;
    for (const [i, subject] of SUBJECTS.entries()) for (const verb of Object.keys(VERBS)) {
      const plan = { subject, verb, object: VERBS[verb][4] ? OBJECTS[(i * 3) % OBJECTS.length] : null, adjective: Object.keys(ADJECTIVES)[i % 6], plural: i % 2 === 0, past: i % 3 === 0, neg: i % 4 === 0 };
      const r = sentence(w, g, L.id, plan, year);
      assert.ok(r.parts.every((p) => p.form.length > 0));
      assert.ok(r.parts.length >= (plan.object ? 4 : 3));
      assert.match(german(plan), /^[A-ZÄÖÜ][^_]+\.$/);
      assert.doesNotMatch(german(plan), /undefined|null/);
    }
    const s = grammarAt(g, L.id, year);
    for (const m of Object.values(s.now)) if (m) assert.ok(markerForm(m, year).length > 0);
  }
});

test('alle neuen Seiten lassen sich lesen', () => {
  const bad = /undefined|NaN|null|\[object|‹›|>\?</;
  for (const { b, w, acts } of altered) for (const world of [b, w]) for (const year of [0, 700, 1300, 2400]) {
    const ctx = { world, base: b, alt: w, other: world === b ? w : b, showAlt: world === w, acts, year, concept: 'mond', all: true, colorOf: () => '#fff', grammar: grow(world),
      draft: { type: 'schiff', a: b.langs[0].island, b: 0 }, plan: { subject: 'kind', plural: true, verb: 'essen', object: 'frucht', past: true, neg: true } };
    for (const p of [pages.sentencePage, pages.actPage, pages.comparePage, pages.chroniclePage, pages.worldPage]) assert.doesNotMatch(p(ctx), bad, `${p.name} ${year}`);
    for (const L of world.langs) assert.doesNotMatch(pages.langPage(ctx, L.id), bad);
    for (const c of CONCEPTS.slice(0, 20)) for (const L of world.langs) { const r = lookup(world, L, c.id, year); if (r) assert.doesNotMatch(pages.wordPage(ctx, r.word.id), bad); }
  }
});
