// Der deutsche Satz zum Satzbaukasten.
// Artikel, Einzahl im 1. und 4. Fall, Mehrzahl (null: ohne Mehrzahl)
export const NOUNS = {
  vogel: ['der', 'Vogel', 'Vogel', 'Vögel'], kind: ['das', 'Kind', 'Kind', 'Kinder'], mutter: ['die', 'Mutter', 'Mutter', 'Mütter'],
  vater: ['der', 'Vater', 'Vater', 'Väter'], mensch: ['der', 'Mensch', 'Menschen', 'Menschen'], freund: ['der', 'Freund', 'Freund', 'Freunde'],
  hai: ['der', 'Hai', 'Hai', 'Haie'], geist: ['der', 'Geist', 'Geist', 'Geister'], fisch: ['der', 'Fisch', 'Fisch', 'Fische'],
  stern: ['der', 'Stern', 'Stern', 'Sterne'], mond: ['der', 'Mond', 'Mond', 'Monde'], boot: ['das', 'Boot', 'Boot', 'Boote'],
  frucht: ['die', 'Frucht', 'Frucht', 'Früchte'], wasser: ['das', 'Wasser', 'Wasser', null], netz: ['das', 'Netz', 'Netz', 'Netze'],
  haus: ['das', 'Haus', 'Haus', 'Häuser'], wort: ['das', 'Wort', 'Wort', 'Wörter'], name: ['der', 'Name', 'Namen', 'Namen'],
  stein: ['der', 'Stein', 'Stein', 'Steine'], baum: ['der', 'Baum', 'Baum', 'Bäume'],
};
// er/sie heute, sie (viele) heute, früher, früher viele, braucht ein Ziel
export const VERBS = {
  sehen: ['sieht', 'sehen', 'sah', 'sahen', true], essen: ['isst', 'essen', 'aß', 'aßen', true], trinken: ['trinkt', 'trinken', 'trank', 'tranken', true],
  geben: ['gibt', 'geben', 'gab', 'gaben', true], sprechen: ['spricht', 'sprechen', 'sprach', 'sprachen', true],
  gehen: ['geht', 'gehen', 'ging', 'gingen', false], schlafen: ['schläft', 'schlafen', 'schlief', 'schliefen', false],
};
export const ADJECTIVES = { gross: 'groß', klein: 'klein', alt: 'alt', neu: 'neu', gut: 'gut', warm: 'warm' };
export const SUBJECTS = ['vogel', 'kind', 'mutter', 'vater', 'mensch', 'freund', 'hai', 'geist', 'fisch', 'baum'];
export const OBJECTS = ['stern', 'mond', 'boot', 'fisch', 'frucht', 'wasser', 'netz', 'haus', 'wort', 'name', 'stein', 'vogel', 'kind'];

export function german(plan) {
  const [article, one, , many] = NOUNS[plan.subject], v = VERBS[plan.verb];
  const plural = plan.plural && many;
  const adjective = plan.adjective ? `${ADJECTIVES[plan.adjective]}${plural ? 'en' : 'e'} ` : '';
  const words = [`${plural ? 'die' : article} ${adjective}${plural ? many : one}`, v[(plan.past ? 2 : 0) + (plural ? 1 : 0)]];
  if (plan.object) { const o = NOUNS[plan.object]; words.push(`${o[0] === 'der' ? 'den' : o[0]} ${o[2]}`); }
  if (plan.neg) words.push('nicht');
  const text = words.join(' ');
  return `${text[0].toUpperCase()}${text.slice(1)}.`;
}
