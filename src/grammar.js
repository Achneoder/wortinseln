// Grammatik: Aus gewöhnlichen Wörtern werden Hilfswörter, aus Hilfswörtern Endungen, und Endungen nutzen sich ab.
// Dieser zweite Durchgang liest das Protokoll der Wörter und führt ein eigenes. Er verändert die Wörter nicht.
import { makeRng } from './rng.js';
import { YEARS, lookup } from './sim.js';
import { LAW, applyLaw, clip } from './sounds.js';

export const FEATURES = {
  past: { name: 'Vergangenheit', on: 'verb', short: 'früher' },
  neg: { name: 'Verneinung', on: 'verb', short: 'nicht' },
  plural: { name: 'Mehrzahl', on: 'noun', short: 'viele' },
  object: { name: 'Zielwort im Satz', on: 'noun', short: 'Ziel' },
};
const SOURCES = {
  past: [['alt', 'Was alt ist, ist vorbei.'], ['gehen', 'Was gegangen ist, ist vorbei.'], ['tag', 'Aus „an jenem Tag“ wurde „damals“.'], ['geben', 'Was gegeben ist, ist getan.']],
  neg: [['klein', 'Aus „kein bisschen“ wurde „nicht“.'], ['tod', 'Was tot ist, ist nicht mehr.'], ['eins', 'Aus „nicht eines“ wurde „nicht“.'], ['blatt', 'Aus „kein Blatt“ wurde „nicht“, wie im Französischen aus „kein Schritt“.']],
  plural: [['fuenf', 'Eine Hand voll steht für viele.'], ['gross', 'Eine große Menge steht für viele.'], ['mensch', 'Aus „die Leute“ wurde die Mehrzahl.'], ['baum', 'Ein Wald steht für viele.']],
  object: [['hand', 'Was man in die Hand nimmt, damit geschieht etwas.'], ['weg', 'Der Weg führt zu dem, worauf die Handlung zielt.'], ['geben', 'Wem gegeben wird, auf den zielt die Handlung.']],
};
const SAMPLE = { verb: ['sehen', 'essen', 'trinken', 'gehen', 'schlafen', 'sprechen', 'geben'], noun: ['vogel', 'kind', 'stern', 'fisch', 'boot', 'baum', 'haus', 'stein'] };
const ORDERS = ['SOV', 'SVO', 'VSO'];

// Linie eines Worts durch die Tochtersprachen: [{ word, until }], älteste zuerst
function lineage(world, word, before = Infinity) {
  const here = { word, until: before };
  return word.origin.type === 'erbe' ? lineage(world, world.words[word.origin.from[0]], word.year).concat(here) : [here];
}
// Beide Reihenfolgen im selben Jahr stehen im Protokoll fest: Tochtersprachen entstehen vor, neue Wörter nach dem Lautwandel.
function turns(world, word, year) {
  const list = [];
  for (const { word: w, until } of lineage(world, word)) {
    const L = world.langs[w.lang], stop = Math.min(until - 1, year);
    const fresh = w.origin.type !== 'erbe';
    for (const i of L.changes) {
      const c = world.changes[i];
      if (c.y <= stop && (fresh ? c.y > w.year : c.y >= w.year)) list.push({ y: c.y, law: LAW[c.law] });
    }
    for (const s of w.steps) if (s.type === 'kuerzung' && s.y <= stop) list.push({ y: s.y, reset: s.after });
  }
  return list.sort((a, b) => a.y - b.y || (a.reset ? 1 : 0) - (b.reset ? 1 : 0));
}

export function markerForm(m, year) {
  let form = '';
  for (const e of m.log) { if (e.y > year) break; form = e.form; }
  return form;
}
const attach = (stem, m, form) => (m.side === 'nach' ? stem + form : form + stem);

// Gebeugte Form: Ab der Verschmelzung treffen die Lautgesetze das ganze Wort samt Endung.
// So entstehen unregelmäßige Formen von selbst.
export function inflect(world, word, markers, year) {
  const fused = markers.filter((m) => m.fused !== null && m.fused <= year && markerForm(m, year))
    .sort((a, b) => a.fused - b.fused);
  const line = lineage(world, word), root = line[0].word;
  let form = root.form0;
  const waiting = fused.slice();
  const join = (y) => { while (waiting.length && waiting[0].fused <= y) { const m = waiting.shift(); form = attach(form, m, markerForm(m, Math.max(m.fused, root.year))); } };
  join(root.year);
  for (const t of turns(world, word, year)) {
    join(t.y - 1);
    if (t.reset) {
      // Das gekürzte Wort wird neu gebeugt, mit der Endung, wie sie jetzt klingt
      form = t.reset;
      for (const m of fused) if (m.fused <= t.y) form = attach(form, m, markerForm(m, t.y));
      while (waiting.length && waiting[0].fused <= t.y) waiting.shift();
    } else form = applyLaw(t.law, form) || form;
  }
  join(year);
  return form;
}

// Lautwandel an einer Endung: zwischen Vokalen bzw. an ihrem Platz im Wort
function wear(m, law, y) {
  const form = markerForm(m, y);
  if (!form) return form;
  if (m.fused === null || m.fused >= y) return applyLaw(law, form) || form;
  const frame = m.side === 'nach' ? `ma${form}` : `${form}ma`, out = applyLaw(law, frame);
  if (m.side === 'nach') return out.startsWith('ma') ? out.slice(2) : applyLaw(law, form);
  return out.endsWith('ma') ? out.slice(0, -2) : applyLaw(law, form);
}

export function grow(world) {
  const G = world.langs.map(() => null), events = [];
  let nextId = 0;
  const markers = [];
  const alive = (y) => world.langs.filter((l) => l.born <= y && (l.died === null || l.died > y));
  const log = (y, lang, type, data) => { const e = { y, lang, type, ...data }; events.push(e); G[lang].events.push(e); };

  function coin(L, g, feature, y, rng) {
    const recent = markers.filter((m) => m.feature === feature && (g.past.includes(m.id) || Object.values(g.now).includes(m)));
    const options = SOURCES[feature].filter(([c]) => !Object.values(g.now).some((m) => m && m.concept === c) && recent.at(-1)?.concept !== c);
    const [concept, why] = rng.pick(options);
    const { word, form: full } = lookup(world, L, concept, y);
    let form = full;
    while (form.length > 4 && clip(form).length >= 2) form = clip(form);
    const verbFinal = g.order === 'SOV';
    const side = FEATURES[feature].on === 'verb' ? (verbFinal ? 'nach' : rng.chance(0.75) ? 'vor' : 'nach') : verbFinal || rng.chance(0.4) ? 'nach' : 'vor';
    const m = { id: nextId++, feature, concept, why, word: word.id, full, born: y, side, fused: null, log: [{ y, form }] };
    markers.push(m);
    g.now[feature] = m;
    log(y, L.id, 'hilfswort', { feature, marker: m });
  }

  for (let y = 0; y <= YEARS; y++) {
    for (const L of alive(y)) {
      let g = G[L.id];
      const rng = y % 10 === 0 || !g ? makeRng(`grammatik/${world.seed}/${L.island}/${y}`) : null;
      if (!g) {
        const P = L.parent === null ? null : G[L.parent];
        g = G[L.id] = P
          // Eigene Kopie: Ab jetzt verändern sich die Endungen der Tochter allein
          ? { order: P.order, adj: P.adj, now: {}, past: P.past.slice(), events: [], start: null }
          : { order: rng.weighted(ORDERS, (o) => ({ SOV: 5, SVO: 4, VSO: 1.5 })[o]), adj: rng.chance(0.5) ? 'vor' : 'nach', now: {}, past: [], events: [], start: null };
        for (const f of Object.keys(FEATURES)) {
          const m = P?.now[f];
          g.now[f] = m ? { ...m, id: nextId++, from: m.id, log: m.log.map((e) => ({ ...e })) } : null;
          if (g.now[f]) { markers.push(g.now[f]); g.past.push(m.id); }
        }
        g.start = { order: g.order, adj: g.adj, now: { ...g.now } };
        if (!P) for (const f of ['past', 'neg', 'plural']) coin(L, g, f, y, rng);
      }
      // Lautwandel dieses Jahres trifft auch Hilfswörter und Endungen
      for (const i of L.changes) {
        const c = world.changes[i];
        if (c.y !== y) continue;
        for (const m of Object.values(g.now)) {
          if (!m) continue;
          const before = markerForm(m, y), after = wear(m, LAW[c.law], y);
          if (after !== before) m.log.push({ y, form: after, law: c.law });
        }
        g.check = true;
      }
      if (!rng) continue;

      if (g.check) {
        g.check = false;
        for (const [f, m] of Object.entries(g.now)) {
          if (!m || m.fused === null) continue;
          const stems = SAMPLE[FEATURES[f].on].map((c) => lookup(world, L, c, y)).filter(Boolean);
          const same = stems.filter((s) => inflect(world, s.word, [m], y) === s.form).length;
          if (markerForm(m, y) && same * 2 <= stems.length) continue;
          g.past.push(m.id);
          g.now[f] = null;
          log(y, L.id, 'abgenutzt', { feature: f, marker: m });
        }
      }
      for (const [f, m] of Object.entries(g.now)) {
        if (!m) {
          if (rng.chance(f === 'object' ? 0.008 : 0.22)) coin(L, g, f, y, rng);
        } else if (m.fused !== null && y - m.fused >= 300 && rng.chance(0.006)) {
          // Eine frische Wendung verdrängt die alte Endung
          g.past.push(m.id);
          g.now[f] = null;
          log(y, L.id, 'abgeloest', { feature: f, marker: m });
          coin(L, g, f, y, rng);
        } else if (m.fused === null && y - m.born >= 120 && markerForm(m, y).length <= 4 && rng.chance(0.03)) {
          m.fused = y;
          log(y, L.id, 'endung', { feature: f, marker: m });
        }
      }
      if (rng.chance(1 / 130)) {
        const order = rng.weighted(ORDERS.filter((o) => o !== g.order), (o) => ({ SOV: 2, SVO: 4, VSO: 1 })[o]);
        log(y, L.id, 'satzbau', { before: g.order, after: order });
        g.order = order;
      }
      if (rng.chance(1 / 150)) {
        const adj = g.adj === 'vor' ? 'nach' : 'vor';
        log(y, L.id, 'eigenschaft', { before: g.adj, after: adj });
        g.adj = adj;
      }
    }
  }
  return { langs: G.map((g) => ({ start: g.start, events: g.events })), events, markers };
}

// Zustand der Grammatik einer Sprache in einem Jahr
export function grammarAt(grammar, lang, year) {
  const { start, events } = grammar.langs[lang], s = { order: start.order, adj: start.adj, now: { ...start.now } };
  for (const e of events) {
    if (e.y > year) break;
    if (e.type === 'satzbau') s.order = e.after;
    else if (e.type === 'eigenschaft') s.adj = e.after;
    else if (e.type === 'hilfswort') s.now[e.feature] = e.marker;
    else if (e.type === 'abgenutzt' || e.type === 'abgeloest') s.now[e.feature] = null;
  }
  return s;
}

// plan: { subject, adjective, plural, verb, object, past, neg }. Ergibt die Wörter in der Reihenfolge der Sprache.
export function sentence(world, grammar, lang, plan, year) {
  const L = world.langs[lang], g = grammarAt(grammar, lang, year), missing = [];
  const use = (f) => { const m = g.now[f]; if (!m && f !== 'object') missing.push(f); return m; };
  const unit = (concept, features, role) => {
    const { word, form: stem } = lookup(world, L, concept, year);
    const ms = features.map(use).filter(Boolean), fused = ms.filter((m) => m.fused !== null && m.fused <= year);
    const parts = [{ kind: 'word', role, word: word.id, concept, stem, form: inflect(world, word, fused, year), markers: fused }];
    for (const m of ms) {
      if (fused.includes(m)) continue;
      const p = { kind: 'marker', role, marker: m, form: markerForm(m, year) };
      if (m.side === 'nach') parts.push(p); else parts.unshift(p);
    }
    return parts;
  };
  const S = unit(plan.subject, plan.plural ? ['plural'] : [], 'S');
  if (plan.adjective) {
    const a = unit(plan.adjective, [], 'A');
    if (g.adj === 'vor') S.unshift(...a); else S.push(...a);
  }
  const V = unit(plan.verb, [plan.past && 'past', plan.neg && 'neg'].filter(Boolean), 'V');
  const O = plan.object ? unit(plan.object, ['object'], 'O') : [];
  return { parts: [...g.order].flatMap((r) => ({ S, V, O })[r]), missing, state: g };
}
