// Laute, Schreibung und Lautgesetze.
// Jeder Laut ist genau ein Zeichen, ein Wort also eine einfache Zeichenkette.
export const VOWELS = 'aeiouyøɛāēīōūãẽĩõũ';
export const CONS = 'pbtdkgʔmnŋɲfvθðszʃʒxɣhʦʧʤrlwj';
const V = `[${VOWELS}]`, C = `[${CONS}]`;
const isV = (c) => VOWELS.includes(c);

const IPA = { ā: 'aː', ē: 'eː', ī: 'iː', ō: 'oː', ū: 'uː', ʦ: 't͡s', ʧ: 't͡ʃ', ʤ: 'd͡ʒ' };
const SPELL = {
  ʔ: '’', ŋ: 'ng', ɲ: 'ñ', θ: 'þ', ʃ: 'š', ʒ: 'ž', x: 'ch', ɣ: 'ğ',
  ʦ: 'ts', ʧ: 'č', ʤ: 'dž', y: 'ü', ø: 'ö', ɛ: 'ä',
};
export const ipa = (form) => [...form].map((c) => IPA[c] || c).join('');
export const spellSound = (c) => SPELL[c] || c;
export const spell = (form) => [...form].map(spellSound).join('');
export const spellName = (form) => {
  const s = spell(form), i = s[0] === '’' ? 1 : 0;
  return s.slice(0, i) + s.charAt(i).toUpperCase() + s.slice(i + 1);
};

// Merkmale für „ähnlich klingen“: Konsonant [Ort, Art, Stimme], Vokal [Höhe, Hinten, Rund, Länge, Nasal]
const F = {
  p: [0, 0, 0], b: [0, 0, 1], t: [2, 0, 0], d: [2, 0, 1], k: [4, 0, 0], g: [4, 0, 1], ʔ: [6, 0, 0],
  m: [0, 4, 1], n: [2, 4, 1], ɲ: [3, 4, 1], ŋ: [4, 4, 1],
  f: [0.5, 2, 0], v: [0.5, 2, 1], θ: [1.5, 2, 0], ð: [1.5, 2, 1], s: [2, 2, 0], z: [2, 2, 1],
  ʃ: [3, 2, 0], ʒ: [3, 2, 1], x: [4, 2, 0], ɣ: [4, 2, 1], h: [6, 2, 0],
  ʦ: [2, 1, 0], ʧ: [3, 1, 0], ʤ: [3, 1, 1], r: [2, 5, 1], l: [2, 5.5, 1], w: [0.5, 6, 1], j: [3, 6, 1],
  a: [0, 1, 0, 0, 0], ɛ: [1, 0, 0, 0, 0], e: [2, 0, 0, 0, 0], i: [3, 0, 0, 0, 0],
  o: [2, 2, 1, 0, 0], u: [3, 2, 1, 0, 0], y: [3, 0, 1, 0, 0], ø: [2, 0, 1, 0, 0],
  ā: [0, 1, 0, 1, 0], ē: [2, 0, 0, 1, 0], ī: [3, 0, 0, 1, 0], ō: [2, 2, 1, 1, 0], ū: [3, 2, 1, 1, 0],
  ã: [0, 1, 0, 0, 1], ẽ: [2, 0, 0, 0, 1], ĩ: [3, 0, 0, 0, 1], õ: [2, 2, 1, 0, 1], ũ: [3, 2, 1, 0, 1],
};
export function soundDistance(a, b) {
  if (a === b) return 0;
  if (isV(a) !== isV(b)) return 9;
  const x = F[a], y = F[b];
  let d = 0;
  for (let i = 0; i < x.length; i++) d += x[i] > y[i] ? x[i] - y[i] : y[i] - x[i];
  return d;
}

// 1 = gleich, 0 = nichts gemeinsam
export function similarity(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      const d = soundDistance(a[i - 1], b[j - 1]);
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + Math.min(1, d / 5));
    }
    row = next;
  }
  return 1 - row[b.length] / Math.max(a.length, b.length, 1);
}

export function adapt(form, inventory) {
  let out = '';
  for (const c of form) {
    if (inventory.has(c)) { out += c; continue; }
    let best = c, bestD = 99;
    for (const x of [...inventory].sort()) {
      const d = soundDistance(c, x);
      if (d < bestD) { best = x; bestD = d; }
    }
    out += best;
  }
  return out;
}

export function clip(form) {
  const out = form.replace(new RegExp(`${C}?${V}+${C}*$`), '');
  return out.replace(new RegExp(`(${C})${C}$`), '$1');
}

const LONG = { a: 'ā', e: 'ē', i: 'ī', o: 'ō', u: 'ū' };
const NASAL = { a: 'ã', e: 'ẽ', i: 'ĩ', o: 'õ', u: 'ũ', ɛ: 'ẽ', y: 'ĩ', ø: 'ẽ', ā: 'ã', ē: 'ẽ', ī: 'ĩ', ō: 'õ', ū: 'ũ' };
const between = (x) => `(?<=${V})[${x}](?=${V})`;
const map = (from, to) => Object.fromEntries([...from].map((c, i) => [c, [...to][i]]));

// id, Name, Formel, Erklärung, Muster, Ersetzung, Gewicht, Zusatz
const L = (id, name, formula, why, re, sub, weight = 1, extra = {}) => ({
  id, name, formula, why, weight, ...extra,
  re: new RegExp(re, 'g'),
  sub: typeof sub === 'object' ? (m) => sub[m] : sub,
});

export const LAWS = [
  L('stimmhaft', 'Erweichung zwischen Vokalen', 'p t k → b d g zwischen Vokalen', 'Die Stimme schwingt von Vokal zu Vokal einfach weiter.', between('ptk'), map('ptk', 'bdg'), 1.6),
  L('s-stimmhaft', 'Summendes s', 's f θ ʃ → z v ð ʒ zwischen Vokalen', 'Die Stimme setzt zwischen zwei Vokalen nicht mehr aus.', between('sfθʃ'), map('sfθʃ', 'zvðʒ')),
  L('reibung', 'Verschlüsse werden undicht', 'b d g → v ð ɣ zwischen Vokalen', 'Lippen und Zunge schließen im schnellen Sprechen nicht mehr ganz.', between('bdg'), map('bdg', 'vðɣ'), 1.3),
  L('verschiebung', 'Große Lautverschiebung', 'p t k → f θ x', 'Aus harten Verschlüssen wird überall ein Reiben, wie einst im Germanischen.', '[ptk]', map('ptk', 'fθx'), 0.5),
  L('p-f', 'p wird zu f', 'p → f', 'Der Lippenverschluss löst sich zu einem Hauch.', 'p', { p: 'f' }, 0.8),
  L('k-x', 'k wird zu ch', 'k → x nach Vokal', 'Der Verschluss am Gaumen bleibt einen Spalt offen.', `(?<=${V})k`, { k: 'x' }, 0.8),
  L('haerten', 'Verhärtung', 'b d g → p t k', 'Die Stimmhaftigkeit der Verschlüsse geht überall verloren.', '[bdg]', map('bdg', 'ptk'), 0.6),
  L('auslaut', 'Auslautverhärtung', 'stimmhaft → stimmlos am Wortende', 'Am Wortende geht der Stimme die Luft aus, wie im Deutschen bei „Hund“.', '[bdgvðzʒɣʤ]$', map('bdgvðzʒɣʤ', 'ptkfθsʃxʧ'), 1.6),
  L('schwund-iu', 'Schwund der leisen Endvokale', 'i u → ∅ am Wortende nach einfachem Konsonanten', 'Enge Vokale am Wortende werden erst geflüstert, dann weggelassen.', `(?<=${V}${C})[iu]$`, '', 1.1, { loss: true }),
  L('schwund-v', 'Schwund der Endvokale', 'kurzer Vokal → ∅ am Wortende nach einfachem Konsonanten', 'Die Betonung liegt vorn, das Ende verklingt.', `(?<=${V}${C})[aeiouyøɛ]$`, '', 0.8, { loss: true }),
  L('synkope', 'Schwund der Mittelvokale', 'kurzer Vokal → ∅ zwischen einfachen Konsonanten im Wortinnern', 'In langen Wörtern wird die unbetonte Mitte verschluckt.', `(${V}${C})[aeiouyøɛ](?=${C}${V})`, (m, a) => a, 1, { loss: true }),
  L('endverschluss', 'Verstummen der Endkonsonanten', 'p t k ʔ → ∅ am Wortende', 'Der letzte Verschluss wird nicht mehr gelöst und irgendwann nicht mehr gehört.', `(?<=${V})[ptkʔ]$`, '', 0.6, { loss: true }),
  L('nasal', 'Nasale Vokale', 'Vokal + m n ŋ → Nasalvokal am Silbenende', 'Der Nasal färbt den Vokal und geht in ihm auf, wie im Französischen.', `([aeiouɛyøāēīōū])[mnŋ](?=${C}|$)`, (m, v) => NASAL[v], 0.7, { loss: true }),
  L('entnasal', 'Nasalvokale verlieren den Klang', 'ã ẽ ĩ õ ũ → aː eː iː oː uː', 'Die Nase bleibt zu, nur die Länge erinnert noch an den alten Nasal.', '[ãẽĩõũ]', map('ãẽĩõũ', 'āēīōū'), 1),
  L('palatal-k', 'Zischendes k', 'k g → t͡ʃ d͡ʒ vor hellen Vokalen', 'Vor i und e rückt die Zunge nach vorn, bis es zischt.', '[kg](?=[ieyøɛīēĩẽj])', map('kg', 'ʧʤ'), 1.4),
  L('palatal-t', 'Zischendes t', 't → t͡s vor i und u', 'Vor engen Vokalen entweicht die Luft mit einem Zischen, wie im Japanischen.', 't(?=[iuīūĩũy])', { t: 'ʦ' }, 1),
  L('palatal-s', 's wird zu sch', 's z → ʃ ʒ vor i', 'Die Zunge hebt sich schon beim s zum i.', '[sz](?=[iīĩjy])', map('sz', 'ʃʒ'), 1),
  L('h-schwund', 'Verstummen des h', 'h → ∅', 'Der schwächste aller Laute verschwindet zuerst.', 'h', '', 1.2, { loss: true }),
  L('knack-schwund', 'Verstummen des Knacklauts', 'ʔ → ∅', 'Der Knacklaut wird überhört und nicht mehr gelernt.', 'ʔ', '', 0.8, { loss: true }),
  L('x-h', 'ch wird zu h', 'x → h', 'Das Reiben am Gaumen wird zum bloßen Hauch.', 'x', { x: 'h' }, 1.2),
  L('th-t', 'Vereinfachung von þ und ð', 'θ ð → t d', 'Laute zwischen den Zähnen sind schwer zu lernen, Kinder ersetzen sie.', '[θð]', map('θð', 'td'), 1.2),
  L('th-s', 'þ und ð werden zu s und z', 'θ ð → s z', 'Die Zunge zieht sich hinter die Zähne zurück.', '[θð]', map('θð', 'sz'), 1),
  L('g-schwund', 'Schwund des weichen ğ', 'ɣ → ∅ zwischen Vokalen', 'Der weiche Laut verschmilzt mit den Vokalen um ihn.', between('ɣ'), '', 1.3, { loss: true }),
  L('g-j', 'ğ wird zu g', 'ɣ → g', 'Das Reiben wird wieder zum festen Verschluss.', 'ɣ', { ɣ: 'g' }, 0.6),
  L('w-v', 'w wird zu v', 'w → v', 'Die Unterlippe wandert an die Zähne.', 'w', { w: 'v' }, 1),
  L('v-b', 'v wird zu b', 'v → b am Wortanfang', 'Am Wortanfang wird kräftiger gesprochen, die Lippen schließen sich.', '^v', { v: 'b' }, 0.7),
  L('v-w', 'v wird zu w', 'v → w zwischen Vokalen', 'Zwischen Vokalen runden sich die Lippen nur noch.', between('v'), { v: 'w' }, 0.8),
  L('rhotazismus', 'z wird zu r', 'z → r zwischen Vokalen', 'Die Zungenspitze schlägt an statt zu summen, wie im Lateinischen.', between('z'), { z: 'r' }, 1.2),
  L('ts-s', 'Vereinfachung der Zischlaute', 't͡s t͡ʃ d͡ʒ → s ʃ ʒ', 'Der Verschluss vor dem Zischen fällt weg.', '[ʦʧʤ]', map('ʦʧʤ', 'sʃʒ'), 1),
  L('j-dsch', 'j verstärkt sich', 'j → d͡ʒ am Wortanfang', 'Am Wortanfang wird das j immer kräftiger gesprochen.', '^j', { j: 'ʤ' }, 0.8),
  L('r-l', 'r fällt mit l zusammen', 'r → l', 'Zwei ähnliche Zungenlaute werden nicht mehr unterschieden.', 'r', { r: 'l' }, 0.45),
  L('l-r', 'l fällt mit r zusammen', 'l → r', 'Zwei ähnliche Zungenlaute werden nicht mehr unterschieden.', 'l', { l: 'r' }, 0.4),
  L('l-w', 'Dunkles l', 'l → w am Silbenende', 'Das l am Silbenende wird dunkel, bis nur die Rundung bleibt, wie im Polnischen.', `(?<=${V})l(?=${C}|$)`, { l: 'w' }, 0.9),
  L('r-schwund', 'Schwund des r am Silbenende', 'Vokal + r → langer Vokal am Silbenende', 'Das r verklingt und dehnt den Vokal davor.', `([aeiou])r(?=${C}|$)`, (m, v) => LONG[v], 0.9, { loss: true }),
  L('k-knack', 'k rutscht in die Kehle', 'k → ʔ', 'Der Verschluss wandert ganz nach hinten, wie im Hawaiischen.', 'k', { k: 'ʔ' }, 0.4),
  L('t-k', 't rückt an die Stelle von k', 't → k', 'Ohne altes k ist sein Platz frei, das t rückt nach, wie im Hawaiischen.', 't', { t: 'k' }, 1.4, { absent: 'k' }),
  L('s-h', 's wird zu h', 's → h vor Vokal', 'Das Zischen lässt nach, bis nur Atem bleibt, wie im Griechischen.', `s(?=${V})`, { s: 'h' }, 0.7),
  L('f-h', 'f wird zu h', 'f → h', 'Die Lippen lassen los, der Hauch bleibt, wie im Spanischen.', 'f', { f: 'h' }, 0.9),
  L('hebung', 'Hebung der Vokale', 'e o → i u', 'Der Mund öffnet sich weniger weit.', '[eo]', map('eo', 'iu'), 0.45),
  L('senkung', 'Senkung der Vokale', 'i u → e o vor zwei Konsonanten oder am Wortende', 'Der Mund bleibt an dieser Stelle weiter offen.', `[iu](?=${C}${C}|$)`, map('iu', 'eo'), 0.8),
  L('a-ae', 'Aufhellung des a', 'a → ɛ vor hellen Lauten am Wortanfang', 'Das a rückt vor Zungenspitzenlauten nach vorn.', `(?<=^${C}?)a(?=[tdnszrlʃʧ])`, { a: 'ɛ' }, 0.8),
  L('a-o', 'Verdumpfung des a', 'aː → oː', 'Das lange a wird mit runderen Lippen gesprochen.', 'ā', { ā: 'ō' }, 1),
  L('ae-e', 'Zusammenfall von ä und e', 'ɛ → e', 'Zwei benachbarte Vokale werden einer.', 'ɛ', { ɛ: 'e' }, 0.8),
  L('entrundung', 'Entrundung', 'y ø → i e', 'Die Lippen runden sich nicht mehr.', '[yø]', map('yø', 'ie'), 0.8),
  L('u-y', 'u rückt nach vorn', 'u → y nach Zungenspitzenlauten', 'Die Zunge bleibt vorn, die Lippen bleiben rund, wie im Französischen.', '(?<=[tdnszlʦ])u', { u: 'y' }, 0.6),
  L('brechung', 'Große Vokalverschiebung', 'iː uː → ai au', 'Lange enge Vokale zerfallen in zwei, wie „hus“ zu „Haus“.', '[īū]', { ī: 'ai', ū: 'au' }, 1.1),
  L('lange-hebung', 'Hebung der langen Vokale', 'eː oː → iː uː', 'Lange Vokale schieben sich nach oben.', '[ēō]', map('ēō', 'īū'), 0.8),
  L('einklang', 'Zwielaute werden einfach', 'ai au → eː oː', 'Zwei Vokale treffen sich in der Mitte.', 'a[iu]', { ai: 'ē', au: 'ō' }, 1),
  L('umlaut', 'Umlaut', 'a o u → ɛ ø y, wenn i folgt', 'Die Zunge nimmt das kommende i schon vorweg, wie bei „Gast“ und „Gäste“.', `[aou](?=${C}{1,2}[iīj])`, map('aou', 'ɛøy'), 1.2),
  L('nasal-angleich', 'Angleichung der Nasale', 'Nasal passt sich dem folgenden Konsonanten an', 'Der Nasal wird schon dort gebildet, wo der nächste Laut entsteht.', '[mnŋ](?=[pbfvtdszʃʦʧʤθðkgxɣ])', (m, i, s) => ('pbfv'.includes(s[i + 1]) ? 'm' : 'kgxɣ'.includes(s[i + 1]) ? 'ŋ' : 'n'), 1),
  L('gruppen', 'Vereinfachung von Konsonantengruppen', 'erster Verschlusslaut → ∅ vor Konsonant', 'Von zwei Konsonanten bleibt nur der deutlichere.', `(?<=${V})[ptkbdgʔ](?=${C})`, '', 1, { loss: true }),
  L('kontraktion', 'Verschmelzung gleicher Vokale', 'aa ee ii oo uu → lang', 'Zwei gleiche Vokale fließen ineinander.', 'aa|ee|ii|oo|uu', (m) => LONG[m[0]], 1.6),
  L('gleitlaut', 'Vokal wird Gleitlaut', 'i u → j w vor dunklem Vokal', 'Der enge Vokal verliert seine Silbe und gleitet in den nächsten.', `(?<=(?:^|${V})${C})(?:i(?=[aou])|u(?=[aei]))`, map('iu', 'jw'), 1),
  L('j-zisch', 'Konsonant und j verschmelzen', 'tj kj sj nj → t͡ʃ t͡ʃ ʃ ɲ', 'Zwei Laute an fast derselben Stelle werden einer.', '[tksn]j', { tj: 'ʧ', kj: 'ʧ', sj: 'ʃ', nj: 'ɲ' }, 1.6),
  L('ng-n', 'ng fällt mit n zusammen', 'ŋ ɲ → n', 'Seltene Nasale gehen im häufigsten auf.', '[ŋɲ]', map('ŋɲ', 'nn'), 0.7),
  L('kuerzung', 'Kürzung der langen Vokale', 'aː eː iː oː uː → a e i o u', 'Der Unterschied zwischen lang und kurz geht verloren.', '[āēīōū]', map('āēīōū', 'aeiou'), 0.45),
  L('w-schwund', 'Schwund des w', 'w → ∅ vor o und u', 'Neben runden Vokalen ist das w kaum zu hören.', 'w(?=[ouōūõũ])', '', 1, { loss: true }),
];
export const LAW = Object.fromEntries(LAWS.map((l) => [l.id, l]));
export const applyLaw = (law, form) => form.replace(law.re, law.sub);
export { isV };
