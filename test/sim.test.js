// Prüft das Versprechen der Seite: Jede angezeigte Herkunft ist nachrechenbar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { simulate, lookup, formAt, YEARS } from '../src/sim.js';
import { LAW, applyLaw, clip, adapt } from '../src/sounds.js';
import { CONCEPT, CONCEPTS, SHIFTS } from '../src/concepts.js';

const SEEDS = Array.from({ length: 40 }, (_, i) => `test-${i}`);
const worlds = SEEDS.map((s) => simulate(s));
const each = (fn) => worlds.forEach((w) => fn(w, w.seed));

test('gleicher Name, gleiche Welt', () => {
  for (const w of worlds.slice(0, 5)) assert.deepEqual(simulate(w.seed), w);
  assert.notDeepEqual(worlds[0].words[0].form0 + worlds[0].words[1].form0, worlds[1].words[0].form0 + worlds[1].words[1].form0);
});

test('alte Weltnamen bleiben gültig (sonst VERSION erhöhen)', () => {
  const hash = createHash('sha256').update(JSON.stringify(worlds[0])).digest('hex').slice(0, 16);
  assert.equal(hash, '915089e175ea07d5');
});

test('jeder Schritt schließt an den vorigen an und lässt sich nachrechnen', () => each((w, seed) => {
  for (const word of w.words) {
    let form = word.form0, y = word.year, seq = word.seq;
    for (const s of word.steps) {
      assert.equal(s.before, form, `${seed} Wort ${word.id}`);
      assert.ok(s.y >= y && s.seq > seq);
      if (s.type === 'laut') assert.equal(applyLaw(LAW[w.changes[s.change].law], form), s.after);
      else if (s.type === 'kuerzung') assert.equal(clip(form), s.after);
      else assert.equal(s.after, form);
      ({ after: form, y, seq } = { after: s.after, y: s.y, seq: s.seq });
      assert.ok(form.length > 0, `${seed}: leeres Wort`);
    }
    assert.equal(form, word.form);
  }
}));

test('Herkunft: Die Quelle klang damals wirklich so', () => each((w, seed) => {
  const formBefore = (id, seq) => {
    const src = w.words[id];
    let f = src.form0;
    for (const s of src.steps) if (s.seq < seq) f = s.after;
    return f;
  };
  for (const word of w.words) {
    const o = word.origin;
    o.from.forEach((id, i) => {
      assert.ok(w.words[id].seq < word.seq);
      assert.equal(formBefore(id, word.seq), o.forms[i], `${seed} Wort ${word.id}`);
      assert.ok(w.words[id].end === null || w.words[id].end.seq > word.seq, 'Quelle lebte noch');
    });
    if (o.type === 'kompositum') assert.equal(word.form0, o.headFirst ? o.forms[1] + o.forms[0] : o.forms.join(''));
    if (o.type === 'doppel') assert.equal(word.form0, o.forms[0] + o.forms[0]);
    if (o.type === 'erbe') assert.equal(word.form0, o.forms[0]);
    if (o.type === 'urwort') assert.equal(word.year, 0);
  }
}));

test('Lautgesetze sind ausnahmslos', () => each((w, seed) => {
  for (const c of w.changes) {
    const hit = new Set(c.affected.map((a) => a.w));
    const seqOf = w.words[c.affected[0].w].steps.find((s) => s.change === c.id).seq;
    for (const id of w.langs[c.lang].words) {
      const word = w.words[id];
      if (word.seq > seqOf || (word.end && word.end.seq < seqOf)) continue;
      let f = word.form0;
      for (const s of word.steps) if (s.seq < seqOf && s.change !== c.id) f = s.after;
      assert.equal(applyLaw(LAW[c.law], f) !== f, hit.has(id), `${seed} ${c.law} ${f}`);
    }
  }
}));

test('Wörterbuch und Wörter stimmen überein', () => each((w) => {
  for (const L of w.langs) {
    for (const c of CONCEPTS) {
      const r = lookup(w, L, c.id, (L.died ?? YEARS + 1) - 1);
      if (!r) continue;
      assert.equal(r.word.lang, L.id);
      if (L.died === null) {
        assert.ok(r.word.senses.includes(c.id));
        assert.equal(r.word.end, null);
        assert.equal(formAt(r.word, YEARS), r.word.form);
      }
    }
    if (L.died === null) for (const c of CONCEPTS) if (!c.from) assert.ok(L.now[c.id] !== undefined, `${c.id} fehlt`);
    assert.ok(L.now['#name'] !== undefined);
  }
}));

test('entlehnte Wörter enthalten nur Laute, die es auf der Insel gab', () => each((w) => {
  for (const word of w.words) {
    if (!['lehn', 'substrat', 'zuflucht'].includes(word.origin.type)) continue;
    const inv = new Set();
    for (const id of w.langs[word.lang].words) {
      const x = w.words[id];
      if (x.seq >= word.seq || (x.end && x.end.seq < word.seq)) continue;
      let f = x.form0;
      for (const s of x.steps) if (s.seq < word.seq) f = s.after;
      for (const ch of f) inv.add(ch);
    }
    assert.equal(adapt(word.origin.forms[0], inv), word.form0);
  }
}));

test('jede Welt hat Leben: Siedlungen, Wandel, Verlust', () => each((w, seed) => {
  assert.ok(w.langs.length >= 6, seed);
  assert.ok(w.langs.filter((l) => l.died === null).length >= 5, seed);
  assert.ok(w.changes.length > 40, seed);
}));

test('Bedeutungen verweisen nur auf vorhandene Bedeutungen', () => {
  for (const c of CONCEPTS) for (const r of c.recipes) { assert.equal(r.length, 2, c.id); for (const p of r) assert.ok(p === '@' || CONCEPT[p], `${c.id}: ${p}`); }
  for (const s of SHIFTS) assert.ok(CONCEPT[s.from] && CONCEPT[s.to] && s.why, s.from);
});
