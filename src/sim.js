// Die Simulation. Sie rechnet Jahr für Jahr und protokolliert alles, was sie tut.
// Die Oberfläche zeigt ausschließlich dieses Protokoll.
import { makeRng } from './rng.js';
import { LAWS, LAW, applyLaw, adapt, clip, similarity, isV } from './sounds.js';
import { CORE, INVENTIONS, CONCEPTS, CONCEPT, SHIFTS } from './concepts.js';

export const YEARS = 2400;
export const WORLD_W = 1000, WORLD_H = 1300;
// Ändert sich an der Simulation etwas, entstehen andere Welten: dann diese Zahl erhöhen.
export const VERSION = 1;

// Mitschnitt des Zufalls. Jede Entscheidung gehört zu einem Ort und einem Jahr. Nach einem Eingriff fallen
// dort dieselben Würfel wie im ursprünglichen Verlauf. Nur so zeigt der Vergleich die Folgen des Eingriffs
// und nicht bloß neues Würfelglück.
const PLACES = 200, SPAN = YEARS + 1;
const tapes = new WeakMap();
function makeTape(seed, old) {
  const start = old ? old.start : new Int32Array(PLACES * SPAN), count = old ? old.count : new Uint16Array(PLACES * SPAN);
  const vals = old ? old.vals : [];
  let salt = 0;
  for (const c of seed) salt = Math.imul(salt ^ c.charCodeAt(0), 16777619);
  let slot = -1, n = 0, own = 0;
  return {
    start, count, vals,
    enter(place, year) { slot = place * SPAN + year; n = 0; own = Math.imul(slot + 1, 0x9e3779b1) ^ salt; if (!old) start[slot] = vals.length; },
    wrap: (raw) => () => {
      if (slot < 0) return raw();
      if (!old) { const v = raw(); vals.push(v); count[slot]++; return v; }
      if (n < count[slot]) return vals[start[slot] + n++];
      own = (own + 0x6d2b79f5) | 0;
      let t = Math.imul(own ^ (own >>> 15), 1 | own);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
  };
}

// acts: Eingriffe [{ y, type: 'schiff' | 'unglueck' | 'trennung', a, b }] mit Inselnummern, base: dieselbe Welt ohne sie
export function simulate(seed, acts = [], base = null) {
  const tape = makeTape(seed, acts.length ? tapes.get(base || simulate(seed)) : null);
  const rng = makeRng(`wortinseln/${VERSION}/${seed}`, tape.wrap);
  const cuts = new Set();
  const cut = (a, b) => cuts.has(a < b ? `${a}-${b}` : `${b}-${a}`);
  const world = { seed, islands: makeIslands(rng), langs: [], words: [], changes: [], events: [] };
  let seq = 0, year = 0;
  const { islands, langs, words, changes, events } = world;
  const nameKey = '#name';

  const log = (type, data) => events.push({ y: year, seq: seq++, type, ...data });
  const living = () => langs.filter((l) => l.died === null);
  const at = (island) => langs.find((l) => l.died === null && l.island === island) || null;
  const liveWords = (L) => L.words.filter((id) => words[id].end === null).map((id) => words[id]);
  const wordFor = (L, c) => (L.now[c] === undefined ? null : words[L.now[c]]);
  const inventory = (L) => new Set(liveWords(L).map((w) => w.form).join(''));

  function newWord(L, form, senses, origin) {
    const w = { id: words.length, lang: L.id, year, seq: seq++, form0: form, form, origin, steps: [], senses: [], end: null };
    words.push(w);
    L.words.push(w.id);
    for (const c of senses) assign(L, c, w);
    return w;
  }
  function assign(L, c, w) {
    L.now[c] = w.id;
    (L.log[c] ||= []).push({ y: year, w: w.id });
    w.senses.push(c);
  }
  const step = (w, type, data) => w.steps.push({ y: year, seq: seq++, type, before: w.form, after: w.form, ...data });

  // Das bisherige Wort verliert die Bedeutung c an ein anderes.
  function drop(L, c, by, cause) {
    const old = wordFor(L, c);
    if (!old || old === by) return;
    old.senses = old.senses.filter((s) => s !== c);
    delete L.now[c];
    step(old, 'verloren', { concept: c, by: by.id, cause });
    if (!old.senses.length) old.end = { y: year, seq: seq++, by: by.id, cause };
  }
  function install(L, c, form, origin) {
    const w = newWord(L, form, [], origin);
    drop(L, c, w, origin.cause);
    assign(L, c, w);
    return w;
  }

  function newLang(island, parent, how) {
    const L = {
      id: langs.length, island, parent: parent ? parent.id : null, how, born: year, died: null, death: null,
      headFirst: parent ? parent.headFirst : rng.chance(0.4),
      pop: 0, now: {}, log: {}, words: [], changes: [], lastLaw: year, queue: [], apart: [],
    };
    langs.push(L);
    if (parent) {
      for (const w of liveWords(parent)) {
        const senses = w.senses.filter((s) => s !== nameKey);
        if (senses.length) newWord(L, w.form, senses, { type: 'erbe', from: [w.id], forms: [w.form] });
      }
    }
    return L;
  }

  const taken = (L, form) => liveWords(L).some((w) => w.form === form);
  const join = (L, mod, head) => (L.headFirst ? head + mod : mod + head);

  function compound(L, c, cause) {
    const options = [];
    for (const recipe of CONCEPT[c].recipes) {
      const parts = recipe.map((p) => wordFor(L, p === '@' ? c : p));
      if (parts.some((p) => !p)) continue;
      const own = wordFor(L, c);
      if (own && recipe.some((p, i) => p !== '@' && parts[i] === own)) continue;
      const form = join(L, parts[0].form, parts[1].form);
      if (form.length < 3 || form.length > 11 || taken(L, form)) continue;
      options.push({ form, parts, recipe });
    }
    const o = rng.weighted(options, (x) => 1 / x.form.length);
    if (!o) return null;
    return install(L, c, o.form, {
      type: 'kompositum', from: o.parts.map((p) => p.id), forms: o.parts.map((p) => p.form),
      concepts: o.recipe.map((p) => (p === '@' ? c : p)), headFirst: L.headFirst, cause,
    });
  }
  function redouble(L, c, cause) {
    const w = wordFor(L, c);
    if (!w || w.form.length > 3 || ![...w.form].some((x) => !isV(x)) || taken(L, w.form + w.form)) return null;
    return install(L, c, w.form + w.form, { type: 'doppel', from: [w.id], forms: [w.form], concepts: [c], cause });
  }
  function soundCoin(L, c, cause) {
    if (!CONCEPT[c].sound) return null;
    const inv = [...inventory(L)].sort();
    const cs = inv.filter((x) => !isV(x)), vs = inv.filter(isV);
    const a = rng.pick(cs) + rng.pick(vs);
    const form = a + (rng.chance(0.5) ? a : rng.pick(cs) + rng.pick(vs));
    return taken(L, form) ? null : install(L, c, form, { type: 'lautmal', from: [], forms: [], concepts: [c], cause });
  }
  function borrow(L, donor, c, cause, type = 'lehn') {
    const src = wordFor(donor, c);
    if (!src) return null;
    const own = wordFor(L, c);
    if (own && rootOf(world, own) === rootOf(world, src)) return null;
    const form = adapt(src.form, inventory(L));
    if (form.length < 2 || form.length > 11 || taken(L, form)) return null;
    const w = install(L, c, form, { type, from: [src.id], forms: [src.form], concepts: [c], donor: donor.id, cause });
    log('lehn', { lang: L.id, from: donor.id, concept: c, word: w.id, how: type, fresh: !own });
    return w;
  }
  function shift(L, s, cause) {
    const w = wordFor(L, s.from), old = wordFor(L, s.to);
    if (!w || w === old) return null;
    if (!old && year < CONCEPT[s.to].from) return null;
    step(w, 'sinn', { from: s.from, to: s.to, why: s.why, cause });
    drop(L, s.to, w, { type: 'bedeutung', concept: s.from });
    assign(L, s.to, w);
    log('sinn', { lang: L.id, word: w.id, from: s.from, to: s.to });
    return w;
  }

  // Ein Wort ist unbrauchbar geworden: Die Sprache hilft sich selbst oder beim Nachbarn.
  function replace(L, c, cause) {
    const ways = [
      [5, () => compound(L, c, cause)],
      [1.5, () => redouble(L, c, cause)],
      [1.5, () => soundCoin(L, c, cause)],
      [2, () => {
        const n = rng.weighted(living().filter((x) => x !== L), (x) => contact(L, x));
        return n && rng.chance(Math.min(1, contact(L, n) * 3)) ? borrow(L, n, c, cause) : null;
      }],
      [1.5, () => {
        const s = rng.pick(SHIFTS.filter((x) => x.to === c).concat([null]));
        return s && !CONCEPT[c].from ? shift(L, s, cause) : null;
      }],
    ];
    while (ways.length) {
      const way = rng.weighted(ways, (w) => w[0]);
      const w = way[1]();
      if (w) {
        if (w.origin.type !== 'lehn' && w.year === year) log('neuwort', { lang: L.id, word: w.id, concept: c });
        return w;
      }
      ways.splice(ways.indexOf(way), 1);
    }
    return null;
  }

  function changeSounds(L, law, source) {
    const affected = [];
    for (const w of liveWords(L)) {
      const after = applyLaw(law, w.form);
      if (after === w.form) continue;
      affected.push({ w: w.id, before: w.form, after });
    }
    const change = { id: changes.length, lang: L.id, y: year, law: law.id, source, affected };
    changes.push(change);
    L.changes.push(change.id);
    for (const a of affected) {
      step(words[a.w], 'laut', { change: change.id, after: a.after });
      words[a.w].form = a.after;
    }
    L.lastLaw = year;
    log('laut', { lang: L.id, change: change.id, from: source });
    for (const N of living()) {
      if (N === L || N.id === source || N.changes.some((i) => changes[i].law === law.id && year - changes[i].y < 200)) continue;
      if (understanding(world, L, N) > 0.5 && rng.chance(contact(L, N) * 0.9)) {
        N.queue.push({ y: year + rng.int(10, 60), law: law.id, source: L.id });
      }
    }
  }
  function hits(L, law) {
    let n = 0;
    for (const w of liveWords(L)) if (applyLaw(law, w.form) !== w.form) n++;
    return n;
  }
  function chooseLaw(L) {
    const live = liveWords(L);
    const mean = live.reduce((s, w) => s + w.form.length, 0) / live.length;
    const inv = inventory(L);
    return rng.weighted(LAWS, (law) => {
      if (law.absent && inv.has(law.absent)) return 0;
      if (L.changes.slice(-6).some((i) => changes[i].law === law.id)) return 0;
      const n = hits(L, law);
      if (n < 3) return 0;
      const thin = law.loss ? (mean < 3.3 ? 0.08 : mean < 4 ? 0.5 : 1.3) : 1;
      return law.weight * thin * Math.min(n, 15);
    });
  }

  function gap(a, b) {
    const A = islands[a.island ?? a], B = islands[b.island ?? b];
    const dx = A.x - B.x, dy = A.y - B.y;
    return Math.max(20, Math.sqrt(dx * dx + dy * dy) - A.r - B.r);
  }
  function contact(a, b) {
    if (cut(a.island, b.island)) return 0;
    const d = gap(a, b) / 170;
    return (0.45 + year / 3000) / (1 + d * d);
  }

  function nameIsland(L, from) {
    const I = islands[L.island];
    const motifs = [];
    if (I.volcano) motifs.push(['feuer', 'der rauchende Vulkan'], ['feuer', 'der rauchende Vulkan']);
    if (I.high && !I.volcano) motifs.push(['himmel', 'der hohe Gipfel'], ['stein', 'der hohe Gipfel']);
    if (I.r > 68) motifs.push(['gross', 'die Größe der Insel']);
    if (I.r < 48) motifs.push(['klein', 'die geringe Größe der Insel']);
    if (from) {
      const J = islands[from.island];
      if (I.x - J.x > 150) motifs.push(['sonne', 'die Lage im Osten, wo die Sonne aufgeht']);
      if (J.x - I.x > 150) motifs.push(['nacht', 'die Lage im Westen, wo die Nacht beginnt']);
      if (gap(L, from) > 260) motifs.push(['stern', 'die weite Fahrt nach den Sternen']);
      motifs.push(['neu', 'der Neuanfang']);
    } else motifs.push(['mutter', 'die Insel, von der alle stammen']);
    motifs.push([I.motif, { vogel: 'die Vogelschwärme', muschel: 'die Muschelbänke', baum: 'der dichte Wald', welle: 'die Brandung', fisch: 'die Fischgründe' }[I.motif]]);
    const heads = ['insel', 'insel', 'erde', 'ufer'].concat(I.high ? ['berg'] : []);
    const [mod, why] = rng.pick(motifs), head = rng.pick(heads);
    const parts = [wordFor(L, mod), wordFor(L, head)];
    return newWord(L, join(L, parts[0].form, parts[1].form), [nameKey], {
      type: 'kompositum', from: parts.map((p) => p.id), forms: parts.map((p) => p.form), concepts: [mod, head],
      headFirst: L.headFirst, cause: { type: 'ort', why },
    });
  }

  function kill(L, cause, by) {
    L.died = year;
    L.death = { cause, by };
    L.pop = 0;
    for (const w of liveWords(L)) w.end = { y: year, seq: seq++, by: null, cause: { type: 'sprachtod' } };
    log('tod', { lang: L.id, cause, by });
  }

  function settle(L, island) {
    const D = newLang(island, L, 'siedlung');
    D.pop = rng.int(30, 80);
    L.pop -= D.pop;
    nameIsland(D, L);
    log('siedlung', { lang: D.id, from: L.id, pop: D.pop });
  }
  function disaster(L, cause) {
    const refuge = living().filter((x) => x !== L && !cut(L.island, x.island)).sort((a, b) => gap(L, a) - gap(L, b))[0] || null;
    const brought = rng.shuffle(CONCEPTS.filter((c) => L.now[c.id] !== undefined).map((c) => c.id));
    let n = 0;
    if (refuge) for (const c of brought) if (n < 4 && borrow(refuge, L, c, { type: 'flucht', what: cause }, 'zuflucht')) n++;
    islands[L.island].closed = year + 150;
    kill(L, cause, refuge ? refuge.id : null);
  }
  // Eingriff von außen. Was nicht mehr möglich ist, bleibt ohne Folgen.
  function intervene(act) {
    tape.enter(180 + acts.indexOf(act), year);
    const A = at(act.a), B = act.b === undefined ? null : at(act.b);
    if (act.type === 'trennung') {
      cuts.add(act.a < act.b ? `${act.a}-${act.b}` : `${act.b}-${act.a}`);
      log('trennung', { lang: A ? A.id : null, other: B ? B.id : null, a: act.a, b: act.b });
    } else if (act.type === 'unglueck' && A && living().length > 1) {
      disaster(A, islands[act.a].volcano ? 'vulkan' : 'flut');
    } else if (act.type === 'schiff' && A && act.a !== act.b) {
      if (!B) return settle(A, act.b);
      let n = 0;
      for (const c of rng.shuffle(CONCEPTS.map((x) => x.id))) if (n < 6 && borrow(B, A, c, { type: 'besuch' })) n++;
      log('besuch', { lang: B.id, from: A.id, count: n });
    }
    return null;
  }

  // ——— Jahr 0 ———
  const home = rng.pick(islands.filter((i) => i.r > 60)) || islands[0];
  const first = newLang(home.id, null, 'urheimat');
  first.pop = 900;
  for (const [c, form] of protoWords(rng)) newWord(first, form, [c], { type: 'urwort', from: [], forms: [], concepts: [c] });
  nameIsland(first, null);
  log('anfang', { lang: 0 });

  // ——— Jahr für Jahr ———
  for (year = 1; year <= YEARS; year++) {
    for (const act of acts) if (act.y === year) intervene(act);
    for (const L of living()) L.pop += L.pop * 0.011 * (1 - L.pop / islands[L.island].cap);

    // Aufbruch zu unbewohnten Inseln
    for (const L of living()) {
      tape.enter(L.island, year);
      const full = L.pop / islands[L.island].cap;
      if (full < 0.4 || year - L.born < 60 || !rng.chance(0.016 * full)) continue;
      const reach = 300 + year * 0.4;
      const goals = islands.filter((i) => !at(i.id) && !(i.closed > year) && !cut(L.island, i.id) && gap(L, i.id) < reach);
      const goal = rng.weighted(goals, (i) => 1 / (gap(L, i.id) * gap(L, i.id)));
      if (!goal) continue;
      settle(L, goal.id);
    }

    // Unglück: Eine Insel wird verlassen
    for (const L of living()) {
      if (living().length < 4 || year - L.born < 250) continue;
      tape.enter(10 + L.island, year);
      const I = islands[L.island];
      const cause = I.volcano && rng.chance(1 / 2600) ? 'vulkan' : I.cap < 2300 && rng.chance(1 / 3600) ? 'duerre' : null;
      if (!cause) continue;
      disaster(L, cause);
    }

    // Sprachwechsel: Eine kleine Gemeinschaft übernimmt die Sprache der großen Nachbarn
    for (const L of living()) {
      tape.enter(20 + L.island, year);
      if (L.died !== null || year - L.born < 350 || living().length < 4) continue;
      if (!rng.chance(1 / 1300)) continue;
      const big = living().find((x) => x !== L && x.pop > L.pop * 1.7 && contact(L, x) > 0.2 && understanding(world, L, x) < 0.6);
      if (!big) continue;
      const D = newLang(L.island, big, 'sprachwechsel');
      D.pop = L.pop;
      const oldName = words[L.now[nameKey]];
      const form = adapt(oldName.form, inventory(D));
      newWord(D, form, [nameKey], { type: 'ortsname', from: [oldName.id], forms: [oldName.form], donor: L.id, cause: { type: 'substrat' } });
      let n = 0;
      for (const c of rng.shuffle(['fisch', 'baum', 'wurzel', 'ufer', 'hai', 'muschel', 'geist', 'mutter', 'wind', 'netz', 'garten', 'lied'])) {
        if (n < 5 && borrow(D, L, c, { type: 'substrat' }, 'substrat')) n++;
      }
      kill(L, 'sprachwechsel', big.id);
      log('sprachwechsel', { lang: D.id, from: big.id, old: L.id });
    }

    for (const L of living()) {
      tape.enter(30 + L.island, year);
      // Lautwandel, eigener oder vom Nachbarn übernommener
      const due = L.queue.find((q) => q.y <= year);
      if (due) {
        L.queue = L.queue.filter((q) => q !== due);
        if (hits(L, LAW[due.law]) >= 2) changeSounds(L, LAW[due.law], due.source);
      } else if (year - L.lastLaw > 40 && rng.chance(1 / 130)) {
        const law = chooseLaw(L);
        if (law) changeSounds(L, law, null);
      }

      if (rng.chance(1 / 210)) shift(L, rng.pick(SHIFTS), null);
      if (rng.chance(1 / 900)) replace(L, rng.pick(CORE.filter((c) => c.taboo)).id, { type: 'tabu' });
      if (rng.chance(1 / 330)) {
        const c = INVENTIONS.find((x) => x.from <= year && !langs.some((l) => l.log[x.id]));
        if (c && L.pop > 500) {
          const w = compound(L, c.id, { type: 'erfindung' });
          if (w) log('erfindung', { lang: L.id, concept: c.id, word: w.id });
        }
      }

      // Verschleiß: gleich klingende, zu kurze, zu lange und überladene Wörter
      if (year % 10 === L.id % 10) {
        const byForm = new Map();
        for (const w of liveWords(L)) {
          if (w.end || w.senses[0] === nameKey) continue;
          const other = byForm.get(w.form);
          if (other && !other.end && rng.chance(0.09)) {
            const [hit, stay] = rng.chance(0.5) ? [w, other] : [other, w];
            replace(L, hit.senses[0], { type: 'gleichklang', form: hit.form, concept: stay.senses[0], word: stay.id });
            continue;
          }
          byForm.set(w.form, w);
          if (w.form.length <= 2 && rng.chance(w.form.length === 1 ? 0.2 : 0.025)) {
            replace(L, w.senses[0], { type: 'kurz', form: w.form });
          } else if (w.form.length >= 9 && rng.chance(0.08)) {
            const after = clip(w.form);
            if (after.length >= 4 && !taken(L, after)) { step(w, 'kuerzung', { after }); w.form = after; }
          } else if (w.senses.length > 1 && rng.chance(0.03)) {
            replace(L, w.senses[0], { type: 'mehrdeutig', form: w.form, concept: w.senses[1] });
          }
        }
        const name = words[L.now[nameKey]];
        if (name.form.length >= 8 && rng.chance(0.15)) {
          const after = clip(name.form);
          if (after.length >= 4) { step(name, 'kuerzung', { after }); name.form = after; }
        }
      }
    }

    // Seehandel: Wörter reisen, eher von großen zu kleinen Gemeinschaften
    const all = living();
    for (const L of all) for (const D of all) {
      if (L === D) continue;
      tape.enter(40 + L.island * 10 + D.island, year);
      if (!rng.chance(0.011 * contact(L, D) * Math.min(2, D.pop / (L.pop + 1)))) continue;
      const missing = INVENTIONS.filter((c) => L.now[c.id] === undefined && D.now[c.id] !== undefined);
      if (missing.length) borrow(L, D, rng.pick(missing).id, { type: 'neuheit' });
      else borrow(L, D, rng.weighted(CONCEPTS, borrowable).id, { type: 'handel' });
    }

    // Ab wann versteht man die Herkunftsinsel nicht mehr?
    if (year % 20 === 0) for (const L of living()) {
      if (L.parent === null) continue;
      const P = langs[L.parent];
      if (P.died === null && !L.apart.includes(P.id) && understanding(world, L, P) < 0.45) {
        L.apart.push(P.id);
        log('grenze', { lang: L.id, from: P.id });
      }
    }
  }

  for (const L of langs) { delete L.queue; delete L.lastLaw; }
  tapes.set(world, tape);
  if (acts.length) world.acts = acts;
  return world;
}

const HARD = new Set(['Körper', 'Zahlen', 'Tun']);
const borrowable = (c) => (c.from ? 2 : HARD.has(c.group) ? 0.35 : 1);

function makeIslands(rng) {
  const want = rng.int(8, 10), list = [];
  for (let tries = 0; list.length < want && tries < 4000; tries++) {
    const r = rng.int(38, 84);
    const x = rng.int(130, WORLD_W - 130), y = rng.int(120, WORLD_H - 170);
    if (list.some((i) => {
      const dx = Math.abs(i.x - x), dy = Math.abs(i.y - y);
      return (dx < 275 && dy < 205) || dx * dx + dy * dy < (i.r + r + 70) * (i.r + r + 70);
    })) continue;
    list.push({ x, y, r });
  }
  list.forEach((i, id) => {
    i.id = id;
    i.high = i.r > 52 && rng.chance(0.6);
    i.volcano = i.high && rng.chance(0.4);
    i.cap = Math.round(i.r * i.r * 0.9);
    i.motif = rng.pick(['vogel', 'muschel', 'baum', 'welle', 'fisch']);
  });
  return list;
}

function protoWords(rng) {
  const sets = [
    ['p', 't', 'k', 'm', 'n', 's', 'l', 'r'],
    ['p', 't', 'k', 'm', 'n', 'ŋ', 'h', 'l', 'w'],
    ['p', 't', 'k', 'b', 'd', 'm', 'n', 's', 'r', 'j'],
    ['t', 'k', 'ʔ', 'm', 'n', 's', 'l', 'r', 'w', 'p'],
    ['p', 't', 'k', 'g', 'b', 'd', 'm', 'n', 's', 'l', 'h'],
  ];
  const cons = rng.pick(sets), vows = rng.pick([['a', 'i', 'u'], ['a', 'e', 'i', 'o', 'u'], ['a', 'e', 'i', 'o', 'u']]);
  const cw = cons.map((c, i) => [c, 1 / (1 + rng.next() * 3)]), vw = vows.map((v) => [v, 0.5 + rng.next() + (v === 'a' ? 0.6 : 0)]);
  const codas = rng.pick([[], ['n'], ['n', 's'], ['n', 'k', 't']]).filter((c) => cons.includes(c));
  const con = () => rng.weighted(cw, (x) => x[1])[0], vow = () => rng.weighted(vw, (x) => x[1])[0];
  const used = new Set(), out = [];
  for (const c of CORE) {
    let form;
    do {
      const n = rng.weighted([1, 2, 3], (k) => [0, 0.08, 0.62, 0.3][k]);
      form = '';
      for (let i = 0; i < n; i++) {
        form += (i === 0 && rng.chance(0.14) ? '' : con()) + vow();
        if (codas.length && rng.chance(i === n - 1 ? 0.25 : 0.1)) form += rng.pick(codas);
      }
    } while (used.has(form) || form.length < 2);
    used.add(form);
    out.push([c.id, form]);
  }
  return out;
}

const SINGLE = new Set(['erbe', 'lehn', 'substrat', 'zuflucht', 'ortsname']);
// Die Wurzel: das Wort, mit dem die Überlieferungskette beginnt.
export function rootOf(world, w) {
  while (SINGLE.has(w.origin.type)) w = world.words[w.origin.from[0]];
  return w.id;
}
export const isPassedOn = (type) => SINGLE.has(type);

// Anteil des Verständlichen: gleiche Wurzel und ähnlicher Klang für gleiche Bedeutung.
export function understanding(world, A, B, year = null) {
  let sum = 0, n = 0;
  for (const c of CORE) {
    const a = lookup(world, A, c.id, year), b = lookup(world, B, c.id, year);
    if (!a || !b) continue;
    n++;
    if (rootOf(world, a.word) === rootOf(world, b.word)) sum += similarity(a.form, b.form);
  }
  return n ? sum / n : 0;
}
export function formAt(w, year) {
  let form = w.form0;
  for (const s of w.steps) { if (s.y > year) break; form = s.after; }
  return form;
}
export function lookup(world, L, concept, year = null) {
  if (year === null) {
    const id = L.now[concept];
    return id === undefined ? null : { word: world.words[id], form: world.words[id].form };
  }
  if (year < L.born || (L.died !== null && year >= L.died)) return null;
  const log = L.log[concept];
  if (!log) return null;
  let id = null;
  for (const e of log) { if (e.y > year) break; id = e.w; }
  return id === null ? null : { word: world.words[id], form: formAt(world.words[id], year) };
}
