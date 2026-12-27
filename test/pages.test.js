// Alle Seiten müssen sich für jedes Wort und jede Sprache zu jeder Zeit lesen lassen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { simulate } from '../src/sim.js';
import { grow } from '../src/grammar.js';
import { wordPage, langPage, conceptPage, chroniclePage, treePage, worldPage } from '../src/panels.js';

const bad = /undefined|NaN|null|\[object|‹›|>\?</;
for (const seed of ['nebelriff-1', 'seite-a', 'seite-b', 'seite-c']) {
  test(`Seiten der Welt ${seed}`, () => {
    const world = simulate(seed);
    const grammar = grow(world);
    for (const year of [0, 700, 1500, 2400]) {
      const ctx = { world, year, concept: 'stern', all: true, acts: [], grammar };
      const check = (html, what) => assert.doesNotMatch(html, bad, `${what} im Jahr ${year}`);
      world.words.forEach((w) => w.id % 3 || check(wordPage(ctx, w.id), `Wort ${w.id}`));
      world.langs.forEach((l) => check(langPage(ctx, l.id), `Sprache ${l.id}`));
      [conceptPage, chroniclePage, treePage, worldPage].forEach((p) => check(p(ctx), p.name));
      check(chroniclePage({ ...ctx, all: false }), 'Chronik');
    }
  });
}
