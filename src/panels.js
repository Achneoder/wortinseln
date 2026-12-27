// Die Seiten des aufklappbaren Blatts, jeweils als HTML-Text.
import { YEARS, understanding, lookup, formAt, rootOf } from './sim.js';
import { CONCEPTS } from './concepts.js';
import { LAW, ipa, spell, spellSound } from './sounds.js';
import { canSpeak } from './voice.js';
import { chain, relatives, hiddenIn, sensesAt, nameOf, gloss, quote, tell, BIG, langOn, partings, sameWords } from './history.js';
import { FEATURES, grammarAt, markerForm, sentence } from './grammar.js';
import { german, NOUNS, VERBS, ADJECTIVES, SUBJECTS, OBJECTS } from './german.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const W = (form) => `<span class="w">${esc(spell(form))}</span>`;
const go = (page, id, inner, cls = '') => `<button type="button" data-go="${page}" data-id="${id}" class="${cls}">${inner}</button>`;

const EAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l6-5v16l-6-5H3z"/><path class="wave" d="M16 8.5q3 3.5 0 7M18.6 6q5 6 0 12"/></svg>';
const sayBtn = (form, lang, label) => (canSpeak ? `<button type="button" class="ear" data-say="${esc(form)}" data-lang="${lang}" aria-label="${label}">${EAR}</button>` : '');

// Neue oder veränderte Laute hervorheben (längste gemeinsame Teilfolge)
function marked(before, after) {
  if (before === null || before === after) return esc(spell(after));
  const a = [...before], b = [...after];
  const t = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  let i = 0, out = '';
  for (let j = 0; j < b.length;) {
    if (i < a.length && a[i] === b[j]) { out += esc(spellSound(b[j])); i++; j++; }
    else if (i < a.length && t[i + 1][j] >= t[i][j + 1]) i++;
    else { out += `<mark>${esc(spellSound(b[j]))}</mark>`; j++; }
  }
  return out;
}

const examples = (ctx, change, skip) => change.affected.filter((a) => a.w !== skip)
  .map((a) => {
    const w = ctx.world.words[a.w], s = sensesAt(ctx.world, w, change.y)[0];
    return `<li>${W(a.before)} <span class="to">→</span> <span class="w">${marked(a.before, a.after)}</span> <small>${s ? esc(gloss(s)) : ''}</small></li>`;
  }).join('');

export function wordPage(ctx, id) {
  const { world, year } = ctx, w = world.words[id], L = world.langs[w.lang];
  const place = nameOf(world, w.lang, year);
  if (w.year > year) return `<h2 class="big w">…</h2><p>Im Jahr ${year} gibt es dieses Wort auf ${esc(place)} noch nicht. Es entsteht im Jahr ${w.year}.</p>`;
  const end = w.end && w.end.y <= year ? w.end : null;
  const senses = sensesAt(world, w, end ? end.y - 1 : year), form = formAt(w, year);
  const entries = chain(world, w, year);
  const laws = entries.filter((e) => e.kind === 'laut').length;
  const isles = new Set(entries.map((e) => world.langs[e.lang].island)).size;
  const kin = relatives(world, w, year), inside = hiddenIn(world, w, year);
  const chip = (x) => {
    const s = sensesAt(world, x, year);
    return go('word', x.id, `${W(formAt(x, year))}<small>${s.map((c) => esc(gloss(c))).join(', ')}${x.lang === w.lang ? '' : ` · ${esc(nameOf(world, x.lang, year))}`}</small>`, 'chip');
  };
  return `
  <div class="head"><h2 class="big w">${esc(spell(form))}</h2>${sayBtn(form, w.lang, 'Wort anhören')}</div>
  <p class="lead"><span class="ipa">[${esc(ipa(form))}]</span> ${senses.map((c) => `‚${esc(gloss(c))}‘`).join(' und ')}
    ${go('lang', w.lang, `auf ${esc(place)}`, 'link')}</p>
  ${end ? `<p class="dead">${end.cause?.type === 'sprachtod' ? `Mit der Sprache der Insel im Jahr ${end.y} verstummt.` : `Seit dem Jahr ${end.y} nicht mehr gebraucht. Man sagt nun ${go('word', end.by, W(formAt(world.words[end.by], year)), 'link')}.`}</p>` : ''}
  <p class="facts">${year - entries[0].y} Jahre alt, ${!laws ? 'kein Lautgesetz' : laws === 1 ? 'ein Lautgesetz' : `${laws} Lautgesetze`}, ${isles === 1 ? 'nie von seiner Insel fortgekommen' : `über ${isles} Inseln gewandert`}</p>
  ${canSpeak && entries.length > 1 ? '<p><button type="button" class="btn" data-story="1">Die ganze Geschichte anhören</button></p>' : ''}
  ${ctx.other && senses.length ? otherWord(ctx, L.island, senses[0], form) : ''}
  <ol class="line">${entries.map((e) => `
    <li class="k-${e.kind}"><b class="y">${e.y}</b><div>
      <div class="head"><span class="w form">${marked(e.before, e.after)}</span>${sayBtn(e.after, e.lang, 'Diese Form anhören')}</div>
      <strong>${esc(e.title)}</strong>
      ${e.formula ? `<span class="rule">${esc(e.formula)}</span>` : ''}
      ${e.parts.length ? `<div class="parts">${(e.flip ? [...e.parts].reverse() : e.parts).map((p) => go('word', p.id, `${W(p.form)}<small>${esc(gloss(p.concept))}</small>`, 'chip')).join('<i>+</i>')}</div>` : ''}
      ${e.text ? `<p>${esc(e.text)}</p>` : ''}
      ${e.change && e.change.affected.length > 1 ? `<details data-key="c${e.change.id}"><summary>${e.change.affected.length - 1 === 1 ? 'Ein weiteres Wort' : `${e.change.affected.length - 1} weitere Wörter`} auf ${esc(nameOf(world, e.lang, e.y))} verändert</summary><ul class="ex">${examples(ctx, e.change, null)}</ul></details>` : ''}
    </div></li>`).join('')}</ol>
  <h3>${kin.length ? 'Gleiche Wurzel' : 'Ohne lebende Verwandte'}</h3>
  ${kin.length ? `<div class="chips">${kin.map(chip).join('')}</div>` : `<p>Im Jahr ${year} geht kein anderes Wort auf dieselbe Wurzel zurück.</p>`}
  ${inside.length ? `<h3>Steckt auch in</h3><div class="chips">${inside.map(chip).join('')}</div>` : ''}`;
}

const without = (ctx) => (ctx.showAlt ? 'Ohne deinen Eingriff' : 'Mit deinem Eingriff');
function otherWord(ctx, island, concept, form) {
  const L = langOn(ctx.other, island, ctx.year), r = L && lookup(ctx.other, L, concept, ctx.year);
  return `<p class="note">${without(ctx)} ${!L ? 'wäre die Insel in diesem Jahr unbewohnt' : !r ? 'gäbe es hier kein Wort dafür' : r.form === form ? 'hieße es hier genauso' : `hieße es hier ${W(r.form)}`}.</p>`;
}

const ROLE = { S: 'wer', V: 'tut', O: 'was' };
const orderText = (o) => [...o].map((r) => ROLE[r]).join(', ');
function grammarPart(ctx, L, year) {
  const { world, grammar } = ctx, g = grammarAt(grammar, L.id, year);
  const now = Object.entries(g.now).filter(([f, m]) => m || f !== 'object').map(([f, m]) => {
    if (!m) return `<li><strong>${FEATURES[f].name}</strong><p>Dafür gibt es gerade kein Mittel, man muss es sich denken.</p></li>`;
    const steps = m.log.filter((e) => e.y <= year).map((e) => W(e.form)), fused = m.fused !== null && m.fused <= year;
    return `<li><strong>${FEATURES[f].name}</strong><span class="path">${steps.join(' <span class="to">→</span> ')}</span>
      <p>${fused ? `${m.side === 'nach' ? 'Endung' : 'Vorsilbe'} seit dem Jahr ${m.fused}, hervorgegangen aus` : 'Hilfswort, hervorgegangen aus'} ${go('word', m.word, `${W(m.full)} ‚${esc(gloss(m.concept))}‘`, 'link')} (Jahr ${m.born}). ${esc(m.why)}</p></li>`;
  });
  const news = grammar.langs[L.id].events.filter((e) => e.y <= year && e.y > 0).reverse().map((e) => {
    const m = e.marker, name = m && FEATURES[e.feature].name;
    const [title, text] = {
      satzbau: () => ['Neue Satzstellung', `Man sagt nun zuerst ${orderText(e.after).replace(/, (?=\S+$)/, ' und dann ').replace(', ', ', dann ')}.`],
      eigenschaft: () => ['Eigenschaften wechseln den Platz', `Sie stehen nun ${e.after === 'vor' ? 'vor' : 'hinter'} dem Ding, das sie beschreiben.`],
      hilfswort: () => [`${quote(markerForm(m, e.y))} wird zum Hilfswort`, `${name}. ${m.why}`],
      endung: () => [`${quote(markerForm(m, e.y))} wird zur ${m.side === 'nach' ? 'Endung' : 'Vorsilbe'}`, `${name}. Es wird nicht mehr allein gesprochen und verschmilzt mit dem Nachbarwort.`],
      abgenutzt: () => [`${name} ist nicht mehr zu hören`, 'Der Lautwandel hat die Endung so abgeschliffen, dass die meisten Wörter mit und ohne sie gleich klingen.'],
      abgeloest: () => [`Die alte Form für ${name} kommt aus der Mode`, `Statt ${quote(markerForm(m, e.y))} benutzt man eine frische Wendung.`],
    }[e.type]();
    return `<li><b class="y">${e.y}</b><div><strong>${esc(title)}</strong><p>${esc(text)}</p></div></li>`;
  });
  return `<h3>Grammatik</h3><p>Ein Satz beginnt mit: ${orderText(g.order)}. Eigenschaften stehen ${g.adj === 'vor' ? 'vor' : 'hinter'} dem Ding.</p>
  <ul class="marks">${now.join('')}</ul>
  ${news.length ? `<details data-key="g"><summary>Wie die Grammatik hier entstand</summary><ol class="line">${news.join('')}</ol></details>` : ''}`;
}

const select = (id, label, options, value) => `<label class="field" for="${id}"><span>${label}</span><select id="${id}" data-field="${id}">${options.map(([v, t]) => `<option value="${v}"${String(v) === String(value) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;

export function sentencePage(ctx) {
  const { world, grammar, year, plan } = ctx;
  const here = world.islands.map((i) => langOn(world, i.id, year)).filter(Boolean).sort((a, b) => world.islands[a.island].y - world.islands[b.island].y);
  const flag = (f, label) => `<button type="button" data-flag="${f}" aria-pressed="${!!plan[f]}">${label}</button>`;
  const cards = here.map((L) => {
    const r = sentence(world, grammar, L.id, plan, year);
    const spoken = r.parts.map((p) => p.form).join(' ');
    return `<li class="said"><div class="head">${go('lang', L.id, esc(nameOf(world, L.id, year)), 'link w')}${sayBtn(spoken, L.id, 'Satz anhören')}</div>
      <div class="gloss">${r.parts.map((p) => (p.kind === 'marker'
    ? go('word', p.marker.word, `${W(p.form)}<small>${FEATURES[p.marker.feature].short}</small>`, 'part')
    : go('word', p.word, `${W(p.form)}<small>${esc(gloss(p.concept))}${p.markers.map((m) => `<br>+ ${FEATURES[m.feature].short}`).join('')}</small>`, `part r-${p.role}`))).join('')}</div>
      ${r.missing.length ? `<p class="quiet">Unausgesprochen bleibt: ${r.missing.map((f) => FEATURES[f].name).join(', ')}.</p>` : ''}</li>`;
  }).join('');
  return `<h2 class="german">${esc(german(plan))}</h2>
  <div class="fields">${select('subject', 'Wer?', SUBJECTS.map((c) => [c, gloss(c)]), plan.subject)}
  ${select('adjective', 'Wie ist er?', [['', '–'], ...Object.entries(ADJECTIVES)], plan.adjective || '')}
  ${select('verb', 'Was geschieht?', Object.keys(VERBS).map((c) => [c, gloss(c)]), plan.verb)}
  ${plan.object ? select('object', 'Wen oder was?', OBJECTS.map((c) => [c, NOUNS[c][1]]), plan.object) : ''}</div>
  <div class="seg wrap">${flag('plural', 'mehrere')}${flag('past', 'früher')}${flag('neg', 'nicht')}</div>
  <p>So sagt man es im Jahr ${year}. Tippe auf ein Wort, um seine Herkunft zu sehen.</p>
  ${canSpeak ? '<p><button type="button" class="btn" data-chorus="1">Alle Inseln anhören</button></p>' : ''}
  <ul class="cards">${cards}</ul>`;
}

const whereabouts = (i) => {
  const ns = i.y < 480 ? 'Nord' : i.y > 850 ? 'Süd' : '', ew = i.x < 370 ? 'west' : i.x > 630 ? 'ost' : '';
  const place = ns ? (ew ? `im ${ns}${ew}en` : `im ${ns}en`) : ew ? `im ${ew === 'ost' ? 'Osten' : 'Westen'}` : 'in der Mitte';
  return `${i.r > 62 ? 'große' : 'kleine'} unbewohnte Insel ${place}`;
};
const islandName = (world, island, year) => {
  const L = langOn(world, island, year);
  return L ? nameOf(world, L.id, year) : whereabouts(world.islands[island]);
};
export function actText(world, act) {
  const n = (i) => islandName(world, i, act.y - 1);
  return { schiff: () => `Ein Schiff von ${n(act.a)} nach ${n(act.b)}`, unglueck: () => `${world.islands[act.a].volcano ? 'Vulkanausbruch' : 'Sturmflut'} auf ${n(act.a)}`, trennung: () => `${n(act.a)} und ${n(act.b)} verlieren den Kontakt` }[act.type]();
}
export function actPage(ctx) {
  const { world, year, draft, acts } = ctx;
  const full = world.islands.filter((i) => langOn(world, i.id, year)), all = world.islands;
  const opt = (list) => list.map((i) => [i.id, islandName(world, i.id, year)]);
  const kinds = [['schiff', 'Schiff schicken'], ['unglueck', 'Unglück'], ['trennung', 'Inseln trennen']];
  const target = draft.type === 'schiff' ? all : full;
  const late = year >= 2300, few = draft.type !== 'schiff' && full.length < 2;
  const hint = {
    schiff: 'Auf einer unbewohnten Insel gründet es eine neue Gemeinschaft. Auf einer bewohnten lässt es bis zu sechs Wörter zurück.',
    unglueck: 'Die Insel wird verlassen und ihre Sprache verstummt. Hat sie einen Vulkan, bricht er aus, sonst kommt eine Sturmflut.',
    trennung: 'Ab jetzt fährt für immer kein Schiff mehr zwischen den beiden. Keine Wörter, keine Aussprache, keine Siedler.',
  }[draft.type];
  return `<h2>Was soll im Jahr ${Math.max(1, year + 1)} geschehen?</h2>
  ${late ? '<p class="note">So kurz vor dem Ende bliebe kaum Zeit für Folgen. Drehe die Zeit unten zurück, zum Beispiel auf das Jahr 800.</p>' : ''}
  <div class="seg wrap">${kinds.map(([k, t]) => `<button type="button" data-kind="${k}" aria-pressed="${k === draft.type}">${t}</button>`).join('')}</div>
  <p>${hint}</p>
  <div class="fields">${select('act-a', draft.type === 'schiff' ? 'Von' : draft.type === 'trennung' ? 'Diese Insel' : 'Wo?', opt(full), draft.a)}
  ${draft.type === 'unglueck' ? '' : select('act-b', draft.type === 'schiff' ? 'Nach' : 'und diese', opt(target.filter((i) => i.id !== draft.a)), draft.b)}</div>
  ${few ? '<p class="note">Dafür müssen mindestens zwei Inseln bewohnt sein.</p>' : ''}
  <div class="acts"><button type="button" class="btn main" data-act="do"${late || few || acts.length >= 6 ? ' disabled' : ''}>Geschehen lassen</button></div>
  ${acts.length ? `<h3>Deine Eingriffe</h3><ol class="line">${acts.map((a, i) => `<li class="k-tod"><b class="y">${a.y}</b><div>${esc(actText(ctx.alt, a))}. <button type="button" class="link" data-undo="${i}">Rückgängig</button></div></li>`).join('')}</ol>
  <p><button type="button" class="btn" data-go="compare">Beide Verläufe vergleichen</button></p>` : '<p class="quiet">Der ursprüngliche Verlauf bleibt erhalten. Du kannst danach beide vergleichen.</p>'}`;
}

export function comparePage(ctx) {
  const { base, alt, year, concept } = ctx;
  if (!alt) return '<p>Hier siehst du zwei Verläufe nebeneinander, sobald du eingegriffen hast.</p>';
  const cell = (world, i) => {
    const L = langOn(world, i.id, year), r = L && lookup(world, L, concept, year);
    return `<span class="cell"${r ? ` style="background:${ctx.colorOf(world, r.word)}"` : ''}>${r ? `${W(r.form)}<small>${esc(nameOf(world, L.id, year))}</small>` : `<small>${L ? 'kein Wort' : 'unbewohnt'}</small>`}</span>`;
  };
  const isles = [...base.islands].sort((a, b) => a.y - b.y), when = partings(base, alt);
  const spread = base.islands.map((i) => ({ i, y: when[i.id], same: sameWords(base, alt, i.id, year) })).sort((a, b) => (a.y ?? 9999) - (b.y ?? 9999));
  return `<h2>‚${esc(gloss(concept))}‘ im Jahr ${year}</h2>
  <div class="two"><b>Ohne Eingriff</b><b>Mit Eingriff</b>${isles.map((i) => cell(base, i) + cell(alt, i)).join('')}</div>
  <h3>Wie sich der Eingriff ausbreitet</h3>
  <p>Das Jahr sagt, wann sich eine Insel zum ersten Mal anders entwickelt. Der Balken zeigt, wie viele ihrer Wörter im Jahr ${year} noch gleich sind.</p>
  <div class="bars">${spread.map(({ i, y, same }) => `<div><span class="w">${esc(langOn(alt, i.id, year) ? islandName(alt, i.id, year) : langOn(base, i.id, year) ? `${islandName(base, i.id, year)} †` : 'unbewohnt')}</span><span class="bar"><i style="width:${same ?? 0}%"></i></span><span class="num">${same === null ? '–' : `${same} %`}</span><small>${y === null ? 'bis zum Schluss unverändert' : y > year ? `bis jetzt unverändert, anders ab ${y}` : `anders ab ${y}`}</small></div>`).join('')}</div>
  <h3>Warum das ein fairer Vergleich ist</h3>
  <p>In beiden Verläufen fallen auf jeder Insel in jedem Jahr dieselben Würfel. Eine Insel verändert sich erst dann anders, wenn eine Folge deines Eingriffs sie erreicht, etwa ein Wort, das nun fehlt, oder ein Nachbar, der nun anders spricht.</p>`;
}

export function langPage(ctx, id) {
  const { world } = ctx, L = world.langs[id];
  if (L.born > ctx.year) return `<p>Im Jahr ${ctx.year} ist diese Insel noch nicht besiedelt.</p>`;
  const gone = L.died !== null && L.died <= ctx.year, year = gone ? L.died - 1 : ctx.year;
  const name = nameOf(world, id, year), nameWord = lookup(world, L, '#name', year).word;
  const others = world.langs.filter((o) => o !== L && o.born <= year && (o.died === null || o.died > year))
    .map((o) => ({ o, u: Math.round(understanding(world, L, o, year) * 100) })).sort((a, b) => b.u - a.u);
  const changes = L.changes.map((i) => world.changes[i]).filter((c) => c.y <= year).reverse();
  const from = L.parent === null ? 'Von hier stammen alle Sprachen dieser Welt.'
    : L.how === 'siedlung' ? `Im Jahr ${L.born} von ${esc(nameOf(world, L.parent, L.born))} aus besiedelt.`
      : `Seit dem Jahr ${L.born} spricht man hier eine Tochtersprache von ${esc(nameOf(world, L.parent, L.born))}. Die ältere Sprache der Insel ist ausgestorben.`;
  const end = !gone ? '' : { vulkan: 'nach einem Vulkanausbruch', duerre: 'nach langer Dürre', flut: 'nach einer Sturmflut', sprachwechsel: 'weil die Menschen zur Sprache ihrer Nachbarn wechselten' }[L.death.cause];
  return `
  <h2 class="big w">${esc(name)}</h2>
  <p class="lead">${from}</p>
  ${gone ? `<p class="dead">Die Sprache verstummte im Jahr ${L.died}, ${end}.</p>` : ''}
  <p>${go('word', nameWord.id, 'Woher der Name kommt', 'btn')}</p>
  ${others.length ? `<h3>Wen man hier versteht</h3><div class="bars">${others.map(({ o, u }) => go('lang', o.id, `<span class="w">${esc(nameOf(world, o.id, year))}</span><span class="bar"><i style="width:${u}%"></i></span><span class="num">${u} %</span>`)).join('')}</div>` : ''}
  <h3>Lautgesetze dieser Insel</h3>
  ${changes.length ? `<ol class="line">${changes.map((c) => `<li class="k-laut"><b class="y">${c.y}</b><div><strong>${esc(LAW[c.law].name)}</strong><span class="rule">${esc(LAW[c.law].formula)}</span>
    ${c.source === null ? '' : `<p>Von ${esc(nameOf(world, c.source, c.y))} übernommen.</p>`}
    <details data-key="l${c.id}"><summary>${c.affected.length} Wörter verändert</summary><ul class="ex">${examples(ctx, c, null)}</ul></details></div></li>`).join('')}</ol>` : '<p>Noch keine eigenen, man spricht wie die Vorfahren.</p>'}
  ${grammarPart(ctx, L, year)}
  <h3>Wörterbuch${gone ? ` im Jahr ${year}` : ''}</h3>
  <div class="dict">${CONCEPTS.map((c) => {
    const r = lookup(world, L, c.id, year);
    return r ? go('word', r.word.id, `<small>${esc(c.gloss)}</small>${W(r.form)}`) : '';
  }).join('')}</div>`;
}

export function conceptPage(ctx) {
  const { world, year, concept } = ctx;
  let group = '';
  return `<h2>Welchem Wort möchtest du folgen?</h2><p>Die Zahl zeigt, wie viele Wörter verschiedener Herkunft es dafür im Jahr ${year} gibt.</p>
  ${CONCEPTS.map((c) => {
    const roots = new Set();
    for (const L of world.langs) { const r = lookup(world, L, c.id, year); if (r) roots.add(rootOf(world, r.word)); }
    const head = c.group === group ? '' : `${group ? '</div>' : ''}<h3>${esc((group = c.group))}</h3><div class="picks">`;
    return `${head}<button type="button" data-concept="${c.id}" aria-pressed="${c.id === concept}">${esc(c.gloss)} <small>${roots.size || '–'}</small></button>`;
  }).join('')}</div>`;
}

export function chroniclePage(ctx) {
  const { world, year, all } = ctx;
  const list = world.events.filter((e) => e.y <= year && (all || BIG.has(e.type))).reverse();
  const rows = [];
  for (const e of list) {
    if (rows.length >= 200) break;
    const text = tell(world, e);
    if (!text) continue;
    const target = e.word !== undefined ? ['word', e.word] : ['lang', e.lang];
    rows.push(`<li class="k-${e.type}"><b class="y">${e.y}</b><div>${go(target[0], target[1], esc(text), 'row')}</div></li>`);
  }
  return `<h2>Chronik bis zum Jahr ${year}</h2>
  <div class="seg"><button type="button" data-all="" aria-pressed="${!all}">Große Ereignisse</button><button type="button" data-all="1" aria-pressed="${all}">Alles</button></div>
  <ol class="line">${rows.join('')}</ol>${rows.length >= 200 ? '<p>Ältere Einträge siehst du, wenn du die Zeit zurückdrehst.</p>' : ''}`;
}

export function treePage(ctx) {
  const { world, year } = ctx, order = [];
  const visit = (id) => {
    order.push(id);
    // jüngste Töchter zuerst, dann kreuzen sich keine Linien
    world.langs.filter((l) => l.parent === id && l.born <= year).reverse().forEach((l) => visit(l.id));
  };
  visit(0);
  const row = 44, w = 340, x = (y) => 6 + (y / YEARS) * (w - 12), h = order.length * row + 26;
  const mid = (id) => order.indexOf(id) * row + 32;
  return `<h2>Stammbaum der Sprachen</h2><p>Jede Linie ist eine Sprache. Gestrichelt zweigt sie ab, wo eine Insel die Sprache ihrer Nachbarn übernahm. Ein Kreuz zeigt, wo eine Sprache verstummte.</p>
  <svg class="tree" viewBox="0 0 ${w} ${h}" role="group" aria-label="Stammbaum">
  ${[0, 800, 1600, 2400].map((y) => `<line class="grid" x1="${x(y)}" x2="${x(y)}" y1="0" y2="${h - 16}"/><text class="tick" x="${x(y)}" y="${h - 3}" text-anchor="${y === 0 ? 'start' : y === 2400 ? 'end' : 'middle'}">${y}</text>`).join('')}
  ${order.map((id) => {
    const L = world.langs[id], stop = Math.min(year, L.died ?? year), y = mid(id), dead = L.died !== null && L.died <= year;
    const left = x(L.born) < w * 0.62;
    return `<g data-go="lang" data-id="${id}" tabindex="0" role="button" class="${dead ? 'gone' : ''}">
      <rect x="0" y="${y - 30}" width="${w}" height="${row}" fill="transparent"/>
      ${L.parent === null ? '' : `<path class="${L.how}" d="M${x(L.born)} ${mid(L.parent)}V${y}"/>`}
      <line x1="${x(L.born)}" x2="${Math.max(x(stop), x(L.born) + 2)}" y1="${y}" y2="${y}"/>
      ${dead ? `<path class="x" d="M${x(stop) - 4} ${y - 4}l8 8m0-8l-8 8"/>` : `<circle cx="${x(stop)}" cy="${y}" r="4"/>`}
      <text class="w" x="${left ? x(L.born) + 6 : x(L.born) - 6}" y="${left ? y - 7 : y + 5}" text-anchor="${left ? 'start' : 'end'}">${esc(nameOf(world, id, year))}</text></g>`;
  }).join('')}</svg>`;
}

export function worldPage(ctx) {
  const { world } = ctx;
  return `<h2>Welt „${esc(world.seed)}“${ctx.acts.length ? ' mit deinen Eingriffen' : ''}</h2>
  <p>Aus dem Namen entsteht die ganze Welt. Wer denselben Namen eingibt, sieht dieselben Inseln, dieselben Wörter und dieselbe Geschichte.</p>
  <div class="acts"><button type="button" class="btn main" data-act="new">Neue Welt</button><button type="button" class="btn" data-act="copy">Weltnamen kopieren</button></div>
  <form id="open-world"><label for="world-name">Eigener Weltname</label><div class="acts"><input id="world-name" maxlength="40" autocomplete="off" autocapitalize="off" placeholder="zum Beispiel dein Name"><button class="btn">Öffnen</button></div></form>
  <h3>Was hier geschieht</h3>
  <p>Eine kleine Gruppe landet mit einer erfundenen Ursprache auf einer Insel. Jahr für Jahr wachsen die Gemeinschaften, fahren zu neuen Inseln und handeln miteinander.</p>
  <p>Ihre Aussprache ändert sich nach Lautgesetzen, und die treffen immer jedes passende Wort. Klingen dadurch zwei Wörter gleich oder wird eines zu kurz, bildet die Sprache ein neues, entlehnt eines oder deutet ein altes um.</p>
  <p>Die Farben auf der Karte zeigen, welche Inseln für die gewählte Bedeutung dasselbe ererbte oder entlehnte Wort benutzen. Ein gestrichelter Rand heißt: entlehnt. Tippe auf ein Wort und du siehst seinen ganzen Weg. Nichts davon ist nachträglich ausgedacht: Es ist das Protokoll der Simulation.</p>
  <p>Unter „Sätze“ baust du einen Satz und siehst, wie jede Insel ihn sagt. Unter „Eingreifen“ änderst du den Lauf der Geschichte.</p>
  <p>Die Lautgesetze sind echten Sprachen nachempfunden, die Sprachen selbst sind erfunden.</p>`;
}
