// Eine kleine Sprachsynthese: Stimme und Rauschen laufen durch Resonanzen, die den Mundraum nachbilden.
// Sie spricht genau die Laute der Simulation, ohne Aufnahmen und ohne Netz.
import { VOWELS } from './sounds.js';

export const RATE = 22050;
const VOWEL = {
  a: [760, 1300, 2500], ɛ: [580, 1800, 2550], e: [400, 2100, 2650], i: [280, 2280, 3000],
  o: [430, 820, 2450], u: [310, 760, 2300], y: [280, 1800, 2200], ø: [400, 1550, 2250],
};
const PLAIN = { ā: 'a', ē: 'e', ī: 'i', ō: 'o', ū: 'u', ã: 'a', ẽ: 'ɛ', ĩ: 'i', õ: 'o', ũ: 'u' };
const NOISE = 1.1;
const NASAL = 'ãẽĩõũ';
// Ort: [F1, F2, F3], dazu Mitte und Breite des Geräuschs
const PLACE = {
  lip: [250, 850, 2200, 900, 1500], teeth: [280, 1400, 2550, 5200, 3500], gum: [270, 1750, 2650, 4300, 1800],
  post: [270, 1950, 2500, 2700, 1000], velar: [280, 1650, 2200, 1700, 800], throat: [500, 1400, 2450, 1500, 2500],
};
const STOP = { p: ['lip', 0], b: ['lip', 1], t: ['gum', 0], d: ['gum', 1], k: ['velar', 0], g: ['velar', 1], ʔ: ['throat', 0] };
const AFFR = { ʦ: ['gum', 0, 's'], ʧ: ['post', 0, 'ʃ'], ʤ: ['post', 1, 'ʒ'] };
// [Ort, stimmhaft, Mitte, Breite, Stärke]
const FRIC = {
  f: ['lip', 0, 5000, 5000, 0.2], v: ['lip', 1, 4500, 5000, 0.09], θ: ['teeth', 0, 5600, 4000, 0.18], ð: ['teeth', 1, 5000, 4000, 0.07],
  s: ['gum', 0, 6600, 1500, 0.5], z: ['gum', 1, 6300, 1600, 0.26], ʃ: ['post', 0, 3000, 1100, 0.55], ʒ: ['post', 1, 2900, 1100, 0.28],
  x: ['velar', 0, 1700, 700, 0.42], ɣ: ['velar', 1, 1600, 800, 0.13],
};
const SONOR = {
  m: [250, 1000, 2200, 0.62], n: [250, 1600, 2550, 0.62], ɲ: [250, 2100, 2800, 0.62], ŋ: [250, 1450, 2300, 0.6],
  l: [340, 1250, 2750, 0.6], r: [420, 1350, 2100, 0.6], w: [300, 680, 2250, 0.6], j: [270, 2250, 3000, 0.6],
};
const isVowel = (c) => VOWELS.includes(c);
const vowelF = (c) => VOWEL[PLAIN[c] || c];

// Zerlegt ein Wort in Abschnitte: ms Dauer, f Resonanzen, av Stimme, ah Hauch, af Geräusch, glide Übergang
export function segments(form) {
  const out = [], cs = [...form];
  const add = (ms, f, o = {}) => out.push({ ms, f, av: 0, ah: 0, af: 0, nf: 4000, nb: 2000, nasal: 0, glide: 22, ...o });
  cs.forEach((c, i) => {
    const prev = cs[i - 1], next = cs[i + 1], last = i === cs.length - 1 || next === ' ';
    // Der Gaumenverschluss passt sich dem Nachbarvokal an
    const near = next && isVowel(next) ? vowelF(next) : prev && isVowel(prev) ? vowelF(prev) : [400, 1500, 2500];
    const locus = (place) => {
      const p = PLACE[place];
      return place === 'velar' || place === 'throat' ? [p[0], near[1] * (place === 'velar' ? 1.08 : 1), near[2] * 0.92] : p.slice(0, 3);
    };
    if (c === ' ') return add(75, near, { glide: 30 });
    if (isVowel(c)) {
      const long = 'āēīōū'.includes(c), nasal = NASAL.includes(c) ? 1 : 0;
      const beside = (prev && isVowel(prev)) || (next && isVowel(next));
      add((long ? 235 : beside ? 125 : 135) * (last ? 1.35 : 1), vowelF(c), { av: 1, nasal, glide: beside ? 60 : 42 });
    } else if (STOP[c] || AFFR[c]) {
      const [place, voiced, tail] = STOP[c] || AFFR[c], f = locus(place), P = PLACE[place];
      add(voiced ? 60 : 78, f, { av: voiced ? 0.16 : 0, murmur: 1, glide: 14 });
      if (tail) { const F = FRIC[tail]; add(voiced ? 60 : 85, f, { av: voiced ? 0.3 : 0, af: F[4], nf: F[2], nb: F[3], glide: 6 }); } else if (c !== 'ʔ') {
        add(12, f, { af: c === 'p' || c === 'b' ? 0.28 : 0.5, nf: place === 'velar' ? f[1] : P[3], nb: P[4], av: voiced ? 0.3 : 0, glide: 2 });
        if (!voiced) add(last ? 45 : 28, near, { ah: 0.35, glide: 16 });
      }
    } else if (FRIC[c]) {
      const [place, voiced, nf, nb, af] = FRIC[c];
      add(voiced ? 75 : 105, locus(place), { av: voiced ? 0.42 : 0, af, nf, nb, glide: 24 });
    } else if (c === 'h') add(80, near, { ah: 0.6, glide: 24 });
    else if (c === 'r') {
      const f = SONOR.r.slice(0, 3);
      for (let k = 0; k < 2; k++) { add(20, f, { av: 0.14, glide: 7 }); add(24, f, { av: 0.65, glide: 7 }); }
    } else {
      const [a, b, d, av] = SONOR[c];
      add('mnɲŋ'.includes(c) ? 85 : 72, [a, b, d], { av, nasal: 'mnɲŋ'.includes(c) ? 1 : 0, glide: c === 'w' || c === 'j' ? 48 : 20 });
    }
  });
  return out;
}

// who: Grundton in Hertz und Größe des Mundraums (1 = mittel)
export function speak(form, who = { pitch: 130, size: 1 }) {
  const segs = segments(form), pad = 0.03;
  const total = segs.reduce((s, x) => s + x.ms, 0) / 1000;
  const n = Math.ceil((total + 2 * pad) * RATE), out = new Float32Array(n);
  const quiet = { ...segs[0], av: 0, ah: 0, af: 0 };
  const starts = []; let t0 = pad;
  for (const s of segs) { starts.push(t0); t0 += s.ms / 1000; }
  const end = { ...segs.at(-1), av: 0, ah: 0, af: 0, glide: 40 };
  const KEYS = ['av', 'ah', 'af', 'nf', 'nb', 'nasal'];
  const cur = { f: quiet.f.slice(), av: 0, ah: 0, af: 0, nf: segs[0].nf, nb: segs[0].nb, nasal: segs[0].nasal, murmur: 0 };

  const res = () => ({ a: 0, b: 0, c: 0, y1: 0, y2: 0 });
  const tune = (r, f, bw) => {
    const e = Math.exp((-Math.PI * bw) / RATE);
    r.c = -e * e; r.b = 2 * e * Math.cos((2 * Math.PI * Math.min(f, RATE * 0.47)) / RATE); r.a = 1 - r.b - r.c;
  };
  const run = (r, x) => { const y = r.a * x + r.b * r.y1 + r.c * r.y2; r.y2 = r.y1; r.y1 = y; return y; };
  const R = [res(), res(), res(), res()], N = res(), N2 = res(), M = res();
  let noise = 12345, phase = 0, k = -1, tilt = 0, level = 1;
  const rand = () => { noise = (Math.imul(noise, 1664525) + 1013904223) | 0; return noise / 2147483648; };

  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    while (k + 1 < segs.length && t >= starts[k + 1]) k++;
    const goal = t > t0 ? end : k < 0 ? quiet : segs[k];
    if (i % 32 === 0) {
      const g = 1 - Math.exp(-32 / RATE / (goal.glide / 2600)), quick = 1 - Math.exp(-32 / RATE / Math.min(0.008, goal.glide / 2600));
      for (let j = 0; j < 3; j++) cur.f[j] += (goal.f[j] - cur.f[j]) * g;
      for (const key of KEYS) if (goal.af || (key !== 'nf' && key !== 'nb')) cur[key] += (goal[key] - cur[key]) * (key === 'nasal' ? g : key === 'nf' || key === 'nb' ? 1 : quick);
      cur.murmur += ((goal.murmur || 0) - cur.murmur) * quick;
      const z = 1 / who.size;
      tune(R[0], cur.f[0] * z, 70 + 110 * cur.nasal + 60 * cur.ah);
      tune(R[1], cur.f[1] * z, 95 + 90 * cur.nasal);
      tune(R[2], cur.f[2] * z, 140 + 90 * cur.nasal);
      tune(R[3], 3500 * z, 260);
      tune(M, 260, 120);
      // Zwei gleiche Filter hintereinander, auf gleiche Lautheit für jede Breite gebracht
      const bw = cur.nb, w = (2 * Math.PI * cur.nf) / RATE, e = Math.exp((-Math.PI * bw) / RATE);
      for (const q of [N, N2]) { tune(q, cur.nf, bw); q.a = (1 - e) * Math.sqrt(1 + e * e - 2 * e * Math.cos(2 * w)); }
      level = Math.sqrt(RATE / 2 / Math.min(bw, RATE / 2));
    }
    // Der Ton steigt auf der ersten Silbe und fällt zum Ende
    const u = Math.max(0, Math.min(1, (t - pad) / total));
    const f0 = who.pitch * (1.1 + 0.16 * Math.sin(Math.min(1, u * 2.6) * Math.PI) - 0.3 * u) * (1 + 0.006 * Math.sin(t * 33));
    phase += f0 / RATE; if (phase >= 1) phase -= 1;
    const o = phase / 0.62, pulse = o < 1 ? 2 * o - 3 * o * o : 0;
    tilt += (pulse - tilt) * 0.55;
    const white = rand();
    const voice = tilt * cur.av;
    let x = voice * (1 - cur.murmur) + white * 0.16 * cur.ah + white * 0.012 * cur.av;
    for (const r of R) x = run(r, x);
    const hiss = run(N2, run(N, white * level * cur.af * (cur.av > 0.2 ? 0.6 + 0.4 * (o < 1 ? 1 : 0) : 1)));
    out[i] = x * 0.9 + hiss * NOISE + run(M, voice * cur.murmur) * 1.4;
  }
  let peak = 0, sum = 0;
  for (const v of out) { peak = Math.max(peak, Math.abs(v)); sum += v * v; }
  const gain = Math.min(0.92 / (peak || 1), 0.16 / Math.sqrt(sum / n || 1)), fade = RATE * 0.012;
  for (let i = 0; i < n; i++) out[i] *= gain * Math.min(1, i / fade, (n - 1 - i) / fade);
  return out;
}

// Jede Insel hat ihre eigene Stimme.
export const voiceOf = (island) => {
  const v = [[118, 1.06], [205, 0.88], [142, 1], [232, 0.85], [102, 1.1], [186, 0.91], [128, 1.03], [218, 0.86], [156, 0.97], [110, 1.08]][island % 10];
  return { pitch: v[0], size: v[1] };
};

let ctx = null, playing = null;
export const canSpeak = typeof window !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext);
export function hush() {
  if (!playing) return;
  const p = playing; playing = null;
  clearTimeout(p.timer);
  try { p.node?.stop(); } catch { /* schon zu Ende */ }
  p.done();
}
// list: [{ form, island, show }]; show() läuft, sobald das Wort klingt. Muss aus einem Tippen heraus starten.
export function say(list, done = () => {}, pause = 260) {
  hush();
  ctx ||= new (window.AudioContext || window.webkitAudioContext)();
  ctx.resume?.();
  const me = (playing = { done, node: null, timer: 0 });
  const next = (i) => {
    if (playing !== me) return;
    if (i >= list.length) { playing = null; return done(); }
    const { form, island, show } = list[i], data = speak(form, voiceOf(island));
    const buffer = ctx.createBuffer(1, data.length, RATE);
    buffer.getChannelData(0).set(data);
    me.node = ctx.createBufferSource();
    me.node.buffer = buffer; me.node.connect(ctx.destination);
    show?.();
    me.node.start();
    me.timer = setTimeout(() => next(i + 1), (data.length / RATE) * 1000 + pause);
  };
  next(0);
}
