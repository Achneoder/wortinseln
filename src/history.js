// Liest das Protokoll der Simulation und macht daraus deutsche Sätze. Hier wird nichts erfunden.
import { CONCEPT, CONCEPTS, CORE } from './concepts.js';
import { LAW, spell, spellName } from './sounds.js';
import { formAt, lookup, rootOf, isPassedOn } from './sim.js';

export const gloss = (c) => (c === '#name' ? 'Name der Insel' : CONCEPT[c].gloss);
export const quote = (form) => `‹${spell(form)}›`;
const mean = (c) => `‚${gloss(c)}‘`;

export function nameOf(world, lang, year) {
  const L = world.langs[lang];
  const y = Math.max(L.born, L.died === null ? year : Math.min(year, L.died - 1));
  const hit = lookup(world, L, '#name', y);
  return hit ? spellName(hit.form) : '?';
}

function why(world, cause, year) {
  if (!cause) return '';
  switch (cause.type) {
    case 'gleichklang': return `${quote(cause.form)} klang inzwischen genau wie das Wort für ${mean(cause.concept)}. Mit dem neuen Wort war der Unterschied wieder zu hören.`;
    case 'kurz': return `Das alte Wort war auf ${quote(cause.form)} geschrumpft und kaum noch zu verstehen.`;
    case 'mehrdeutig': return `${quote(cause.form)} bedeutete inzwischen auch ${mean(cause.concept)}, das war zu ungenau.`;
    case 'tabu': return 'Das alte Wort wurde aus Scheu nicht mehr ausgesprochen.';
    case 'erfindung': return 'Die Sache war neu und brauchte einen Namen.';
    case 'ort': return `Anlass: ${cause.why}.`;
    case 'handel': return 'Es kam über den Seehandel.';
    case 'neuheit': return 'Mit der Sache kam auch das Wort.';
    case 'flucht': return `Menschen auf der Flucht vor ${{ vulkan: 'dem Vulkan', duerre: 'der Dürre', flut: 'der Sturmflut' }[cause.what]} brachten es mit.`;
    case 'besuch': return 'Ein Schiff, das du geschickt hast, brachte es mit.';
    case 'substrat': return 'Die Insel wechselte die Sprache, dieses Wort aus der alten blieb.';
    case 'bedeutung': return `Das Wort für ${mean(cause.concept)} hat seinen Platz eingenommen.`;
    default: return '';
  }
}

function originEntry(world, w) {
  const o = w.origin, e = { y: w.year, lang: w.lang, kind: o.type, after: w.form0, before: null, parts: [] };
  const here = nameOf(world, w.lang, w.year);
  const donor = o.donor === undefined ? '' : nameOf(world, o.donor, w.year);
  const text = why(world, o.cause, w.year);
  switch (o.type) {
    case 'urwort': return { ...e, title: `Urwort für ${mean(o.concepts[0])}`, text: 'So sprachen die ersten Siedler.' };
    case 'kompositum': return { ...e, title: 'Neu zusammengesetzt', text, parts: o.from.map((id, i) => ({ id, form: o.forms[i], concept: o.concepts[i] })), flip: o.headFirst };
    case 'doppel': return { ...e, title: 'Verdoppelt', text, parts: [{ id: o.from[0], form: o.forms[0], concept: o.concepts[0] }] };
    case 'lautmal': return { ...e, title: 'Lautmalend neu gebildet', text };
    case 'erbe': return { ...e, before: o.forms[0], title: world.langs[w.lang].how === 'sprachwechsel' ? `${here} übernimmt die Sprache von ${nameOf(world, world.langs[w.lang].parent, w.year)}` : `Mit Siedlern von ${nameOf(world, world.langs[w.lang].parent, w.year)} nach ${here}`, text: '' };
    case 'ortsname': return { ...e, before: o.forms[0], title: 'Der Name überlebt die alte Sprache', text: 'Die Insel spricht nun anders, heißt aber weiter so.' };
    default: {
      const swap = o.forms[0] !== w.form0 ? ` Fremde Laute wurden durch eigene ersetzt.` : '';
      return { ...e, before: o.forms[0], title: `${here} übernimmt das Wort von ${donor}`, text: text + swap };
    }
  }
}

// Die ganze Geschichte eines Worts bis zum Jahr, älteste Station zuerst.
export function chain(world, word, year, before = Infinity) {
  const o = word.origin;
  const head = isPassedOn(o.type) ? chain(world, world.words[o.from[0]], year, word.seq) : [];
  const own = [originEntry(world, word)];
  for (const s of word.steps) {
    if (s.seq > before || s.y > year) break;
    const e = { y: s.y, lang: word.lang, kind: s.type, before: s.before, after: s.after, parts: [] };
    if (s.type === 'laut') {
      const c = world.changes[s.change], law = LAW[c.law];
      Object.assign(e, { title: law.name, formula: law.formula, text: law.why, change: c });
      if (c.source !== null) e.text += ` ${nameOf(world, word.lang, s.y)} übernahm diese Aussprache von ${nameOf(world, c.source, s.y)}.`;
    } else if (s.type === 'kuerzung') {
      Object.assign(e, { title: 'Im Alltag gekürzt', text: `${[...s.before].length} Laute waren zu viel, die letzte Silbe fiel weg.` });
    } else if (s.type === 'sinn') {
      Object.assign(e, { title: `Bedeutet nun auch ${mean(s.to)}`, text: s.why });
    } else {
      const by = world.words[s.by];
      Object.assign(e, { title: `Bedeutet nicht mehr ${mean(s.concept)}`, text: `Dafür sagt man jetzt ${quote(formAt(by, s.y))}. ${why(world, s.cause, s.y)}` });
    }
    own.push(e);
  }
  return head.concat(own);
}

export function sensesAt(world, word, year) {
  const L = world.langs[word.lang];
  const y = L.died === null ? year : Math.min(year, L.died - 1);
  return Object.keys(L.log).filter((c) => lookup(world, L, c, y)?.word === word);
}
const aliveAt = (world, w, year) => w.year <= year && (w.end === null || w.end.y > year) && world.langs[w.lang].born <= year;

export function relatives(world, word, year) {
  const root = rootOf(world, word);
  return world.words.filter((w) => w !== word && aliveAt(world, w, year) && rootOf(world, w) === root);
}
// Zusammensetzungen derselben Sprache, in denen das Wort steckt
export function hiddenIn(world, word, year) {
  const contains = (w, root, depth) => {
    const base = world.words[rootOf(world, w)];
    return depth < 6 && base.origin.from.some((id) => rootOf(world, world.words[id]) === root || contains(world.words[id], root, depth + 1));
  };
  const root = rootOf(world, word);
  return world.langs[word.lang].words.map((id) => world.words[id])
    .filter((w) => w !== word && aliveAt(world, w, year) && contains(w, root, 0));
}

export function rootsOf(world, concept) {
  const roots = [];
  const entries = [];
  for (const L of world.langs) for (const e of L.log[concept] || []) entries.push(e);
  entries.sort((a, b) => a.y - b.y || a.w - b.w);
  for (const e of entries) {
    const r = rootOf(world, world.words[e.w]);
    if (!roots.includes(r)) roots.push(r);
  }
  return roots;
}

export const BIG = new Set(['anfang', 'siedlung', 'tod', 'sprachwechsel', 'grenze', 'erfindung', 'trennung', 'besuch']);
export function tell(world, e) {
  const n = (lang) => nameOf(world, lang, e.y);
  const w = e.word === undefined ? null : world.words[e.word];
  switch (e.type) {
    case 'anfang': return `Die ersten Siedler leben auf ${n(0)} und sprechen eine gemeinsame Sprache mit ${CORE.length} überlieferten Wörtern.`;
    case 'siedlung': return `${e.pop} Menschen brechen von ${n(e.from)} auf und besiedeln ${n(e.lang)}.`;
    case 'tod': return e.cause === 'sprachwechsel' ? null
      : `${{ vulkan: `Der Vulkan auf ${n(e.lang)} bricht aus. Die Insel wird verlassen`, duerre: `Nach langer Dürre wird ${n(e.lang)} verlassen`, flut: `Eine Sturmflut trifft ${n(e.lang)}. Die Insel wird verlassen` }[e.cause]}, ihre Sprache verstummt.${e.by === null ? '' : ` Überlebende fliehen nach ${n(e.by)}.`}`;
    case 'trennung': return e.lang === null || e.other === null ? 'Zwei Inseln verlieren den Kontakt zueinander.' : `${n(e.lang)} und ${n(e.other)} verlieren den Kontakt zueinander. Kein Schiff fährt mehr zwischen ihnen.`;
    case 'besuch': return `Ein Schiff von ${n(e.from)} erreicht ${n(e.lang)} und bringt ${e.count === 1 ? 'ein Wort' : `${e.count} Wörter`} mit.`;
    case 'sprachwechsel': return `Auf ${n(e.lang)} spricht man nun wie auf ${n(e.from)}. Die alte Sprache der Insel ist ausgestorben, nur einzelne Wörter bleiben.`;
    case 'grenze': return `Die Menschen von ${n(e.lang)} und ${n(e.from)} verstehen einander kaum noch. Aus einem Dialekt ist eine Sprache geworden.`;
    case 'erfindung': return `Etwas Neues auf ${n(e.lang)}: ${gloss(e.concept)}. Man nennt es ${quote(w.form0)}.`;
    case 'neuwort': return `${n(e.lang)} bildet ein neues Wort für ${mean(e.concept)}: ${quote(w.form0)}.`;
    case 'lehn': return `${n(e.lang)} übernimmt ${quote(w.form0)} ${mean(e.concept)} von ${n(e.from)}.`;
    case 'sinn': return `Auf ${n(e.lang)} heißt ${quote(formAt(w, e.y))}, ${mean(e.from)}, nun auch ${mean(e.to)}.`;
    case 'laut': {
      const c = world.changes[e.change], a = c.affected[0];
      return `Lautwandel auf ${n(e.lang)}: ${LAW[c.law].name}. ${quote(a.before)} wird zu ${quote(a.after)}.`;
    }
    default: return null;
  }
}

// ——— Zwei Verläufe derselben Welt ———
export const rootKey = (world, id) => { const w = world.words[id]; return `${w.year}|${world.langs[w.lang].island}|${w.form0}`; };
export const langOn = (world, island, year) => world.langs.find((l) => l.island === island && l.born <= year && (l.died === null || l.died > year)) || null;

// Das erste Jahr, in dem sich eine Insel in beiden Verläufen unterscheidet
export function partings(a, b) {
  const story = (world) => {
    const out = world.islands.map(() => []);
    for (const L of world.langs) {
      const list = out[L.island];
      list.push([L.born, `+${L.how}`]);
      if (L.died !== null) list.push([L.died, `-${L.death.cause}`]);
      for (const i of L.changes) { const c = world.changes[i]; list.push([c.y, `${c.law}:${c.affected.map((x) => x.after)}`]); }
      for (const id of L.words) {
        const w = world.words[id];
        if (w.origin.type !== 'erbe') list.push([w.year, `w${w.form0}`]);
        for (const s of w.steps) if (s.type !== 'laut') list.push([s.y, `${s.type}${s.after}`]);
      }
    }
    return out.map((l) => l.sort((x, y) => x[0] - y[0] || (x[1] < y[1] ? -1 : 1)));
  };
  const A = story(a), B = story(b);
  return A.map((list, i) => {
    for (let k = 0; k < Math.max(list.length, B[i].length); k++) {
      const x = list[k], y = B[i][k];
      if (!x || !y || x[0] !== y[0] || x[1] !== y[1]) return Math.min(x ? x[0] : Infinity, y ? y[0] : Infinity);
    }
    return null;
  });
}
export function sameWords(a, b, island, year) {
  const A = langOn(a, island, year), B = langOn(b, island, year);
  if (!A || !B) return null;
  let same = 0, n = 0;
  for (const c of CONCEPTS) {
    const x = lookup(a, A, c.id, year), y = lookup(b, B, c.id, year);
    if (!x && !y) continue;
    n++;
    if (x && y && x.form === y.form) same++;
  }
  return Math.round((100 * same) / n);
}
