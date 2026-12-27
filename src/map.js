// Zeichnet die Inselwelt: Meer und Land einmalig als Bild, Schiffe, Hütten und Rauch laufend.
import { WORLD_W, WORLD_H } from './sim.js';
import { makeRng } from './rng.js';
import { spell } from './sounds.js';

const DAY = {
  deep: [10, 104, 128], mid: [22, 146, 160], shoal: [122, 219, 203], sand: [247, 228, 176],
  low: [122, 176, 84], high: [46, 112, 74], rock: [148, 128, 112], ash: [82, 66, 72], lava: [255, 98, 58],
  hut: '#7a3b2a', roof: '#fff3d6', light: null, sail: '#ffffff', hull: '#5a2b22', text: '#ffffff', smoke: '255,255,255',
};
const NIGHT = {
  deep: [5, 36, 48], mid: [9, 58, 70], shoal: [24, 104, 108], sand: [126, 122, 104],
  low: [42, 82, 58], high: [18, 50, 44], rock: [70, 68, 72], ash: [44, 34, 42], lava: [255, 92, 60],
  hut: '#2a1a1c', roof: '#5b4a44', light: '#ffb27a', sail: '#dff4ee', hull: '#1f1414', text: '#dff4ee', smoke: '170,190,190',
};
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

function makeNoise(seed) {
  const rng = makeRng(`gelände/${seed}`), N = 128;
  const g = Float32Array.from({ length: N * N }, () => rng.next());
  const at = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    let u = x - xi, v = y - yi;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const x0 = xi & 127, x1 = (xi + 1) & 127, y0 = (yi & 127) * N, y1 = ((yi + 1) & 127) * N;
    const a = g[y0 + x0] + (g[y0 + x1] - g[y0 + x0]) * u, b = g[y1 + x0] + (g[y1 + x1] - g[y1 + x0]) * u;
    return a + (b - a) * v;
  };
  return (x, y) => at(x, y) * 0.52 + at(x * 2.1 + 9, y * 2.1) * 0.27 + at(x * 4.3, y * 4.3 + 5) * 0.14 + at(x * 8.7, y * 8.7) * 0.07;
}

export class IslandMap {
  constructor(root) {
    this.root = root;
    this.halos = root.querySelector('#halos');
    [this.sea, this.land, this.life] = ['sea', 'land', 'life'].map((id) => root.querySelector(`#${id}`));
    this.view = { s: 1, ox: 0, oy: 0, w: 1, h: 1 };
  }

  setWorld(world) {
    this.world = world;
    this.noise = makeNoise(world.seed);
    this.voyages = world.events.filter((e) => e.type === 'siedlung' || e.type === 'besuch' || e.type === 'lehn')
      .map((e) => {
        const settle = e.type !== 'lehn';
        const from = world.islands[world.langs[e.from].island], to = world.islands[world.langs[e.lang].island];
        if (from === to) return null;
        return { from, to, end: e.y, len: settle ? 60 : 45, settle, word: settle ? '' : spell(world.words[e.word].origin.forms[0]), concept: e.concept, bend: this.route(from, to) };
      }).filter(Boolean);
    const rng = makeRng(`hütten/${world.seed}`);
    this.huts = world.islands.map((i) => {
      const list = [];
      for (let k = 0; k < 400 && list.length < 12; k++) {
        const x = i.x + (rng.next() * 2 - 1) * i.r, y = i.y + (rng.next() * 2 - 1) * i.r;
        const h = this.height(i, x, y);
        if (h > 0.1 && h < 0.36 && !list.some((p) => Math.abs(p.x - x) < 13 && Math.abs(p.y - y) < 10)) list.push({ x, y });
      }
      return list;
    });
  }

  // Höhe über dem Meer: 0 = Strand, 1 = Gipfel, negativ = Wasser
  height(i, x, y) {
    const dx = x - i.x, dy = (y - i.y) * 1.18;
    const d = Math.sqrt(dx * dx + dy * dy) / i.r;
    return 1 - d * 0.92 + (this.noise(x / 44 + i.id * 7, y / 44) - 0.5) * 1.15;
  }

  route(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    let best = 0.12, bestHits = 99;
    for (const bend of [0.12, -0.12, 0.28, -0.28, 0.45, -0.45, 0.65, -0.65]) {
      let hits = 0;
      for (let t = 0.05; t < 1; t += 0.05) {
        const [x, y] = this.along(a, b, bend, t);
        for (const i of this.world.islands) {
          if (i !== a && i !== b && Math.hypot(i.x - x, i.y - y) < i.r + 14) hits++;
        }
        if (x < 15 || y < 15 || x > WORLD_W - 15 || y > WORLD_H - 15) hits++;
      }
      if (hits < bestHits) { best = bend; bestHits = hits; }
    }
    return best;
  }
  along(a, b, bend, t) {
    const dx = b.x - a.x, dy = b.y - a.y, k = 4 * t * (1 - t) * bend * 0.5;
    return [a.x + dx * t - dy * k, a.y + dy * t + dx * k];
  }

  // insets: Platz, den Kopf- und Fußleiste verdecken
  layout(width, height, insets, night) {
    const hh = height - insets.top - insets.bottom;
    const s = Math.min(width / WORLD_W, hh / WORLD_H);
    this.view = { s, ox: (width - WORLD_W * s) / 2, oy: insets.top + (hh - WORLD_H * s) / 2, w: width, h: height };
    this.colors = night ? NIGHT : DAY;
    this.paint();
  }
  toScreen(x, y) { return [this.view.ox + x * this.view.s, this.view.oy + y * this.view.s]; }

  paint() {
    const { s, ox, oy, w, h } = this.view, P = this.colors;
    const q = Math.min(window.devicePixelRatio || 1, Math.sqrt(900000 / (w * h)));
    const W = Math.round(w * q), H = Math.round(h * q);
    for (const c of [this.sea, this.land]) { c.width = W; c.height = H; }
    const seaCtx = this.sea.getContext('2d'), landCtx = this.land.getContext('2d');
    const sea = seaCtx.createImageData(W, H), land = landCtx.createImageData(W, H);
    const put = (img, k, c, a) => { img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = a; };
    const px = 1 / (q * s);
    for (let j = 0; j < H; j++) {
      const y = (j / q - oy) / s;
      for (let i = 0; i < W; i++) {
        const x = (i / q - ox) / s, k = (j * W + i) * 4;
        let best = -9, isl = null, near = 9;
        for (const I of this.world.islands) {
          const dx = x - I.x, dy = (y - I.y) * 1.18, d = Math.sqrt(dx * dx + dy * dy) / I.r;
          if (d < near) near = d;
          if (d < 2.1) { const f = this.height(I, x, y); if (f > best) { best = f; isl = I; } }
        }
        const swell = this.noise(x / 150 + 40, y / 90) - 0.5;
        const shelf = clamp((3.4 - near) / 2.6 + swell * 0.7);
        let c = mix(P.deep, P.mid, shelf * shelf * 0.9);
        if (best > -0.75) c = mix(c, P.shoal, clamp((best + 0.75) / 0.62) ** 1.6);
        if (best > -0.1 && best < 0) c = mix(c, [255, 255, 255], 0.35 * clamp((best + 0.1) / 0.1));
        put(sea, k, c, 255);
        if (best <= 0) continue;
        // Licht von links oben
        const right = this.height(isl, x + 5, y + 5), slope = clamp(0.5 + (best - right) * -3.2) - 0.5;
        const peak = isl.high ? best : best * 0.55;
        let l = best < 0.09 ? P.sand : mix(P.low, P.high, clamp((peak - 0.1) / 0.5));
        if (peak > 0.72) l = mix(l, isl.volcano ? P.ash : P.rock, clamp((peak - 0.72) / 0.16));
        if (isl.volcano) {
          const cx = (x - isl.x) / 7, cy = (y - isl.y) / 5, r = cx * cx + cy * cy;
          if (r < 2.6) l = mix(r < 1 ? P.lava : P.ash, l, r < 1 ? 0 : (r - 1) / 1.6);
        }
        const shade = best < 0.09 ? 1 : 1 - slope * (isl.high ? 0.95 : 0.5);
        const grain = 0.96 + this.noise(x / 5, y / 5) * 0.08;
        put(land, k, l.map((v) => Math.min(255, v * shade * grain)), 255 * clamp(best / (px * 0.03)));
      }
    }
    seaCtx.putImageData(sea, 0, 0);
    landCtx.putImageData(land, 0, 0);
    const d = Math.min(window.devicePixelRatio || 1, 2);
    this.life.width = Math.round(w * d); this.life.height = Math.round(h * d);
    this.dpr = d;
  }

  setHalos(list) {
    while (this.halos.children.length < this.world.islands.length) this.halos.append(document.createElement('i'));
    while (this.halos.children.length > this.world.islands.length) this.halos.lastChild.remove();
    this.world.islands.forEach((I, k) => {
      const el = this.halos.children[k], [x, y] = this.toScreen(I.x, I.y), r = I.r * 2.15 * this.view.s;
      el.style.cssText = `left:${x - r}px;top:${y - r}px;width:${2 * r}px;height:${2 * r}px;color:${list[k] || 'transparent'};opacity:${list[k] ? 1 : 0}`;
    });
  }

  draw(year, clock, concept, colorOf) {
    const g = this.life.getContext('2d'), P = this.colors, { s, ox, oy } = this.view;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, this.view.w, this.view.h);
    const u = Math.max(0.75, Math.min(1.5, s * 2.2));

    // Glitzern
    g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 1; g.beginPath();
    for (let k = 0; k < 46; k++) {
      const p = (clock * 0.12 + k * 0.37) % 1, x = ((k * 197) % 1009) / 1009 * this.view.w, y = ((k * 431) % 997) / 997 * this.view.h;
      const len = Math.sin(p * Math.PI) * 9;
      if (len > 1) { g.moveTo(x - len / 2, y); g.quadraticCurveTo(x, y - 2, x + len / 2, y); }
    }
    g.stroke();

    for (const I of this.world.islands) {
      const L = this.world.langs.find((l) => l.island === I.id && l.born <= year && (l.died === null || l.died > year));
      if (L) {
        const grown = Math.min(1, (year - L.born) / 420 + 0.12 + (L.how === 'sprachwechsel' ? 1 : 0));
        this.huts[I.id].slice(0, Math.ceil(grown * 12)).forEach((p) => {
          const x = ox + p.x * s, y = oy + p.y * s;
          g.fillStyle = P.hut; g.fillRect(x - 2.2 * u, y - 1.5 * u, 4.4 * u, 3 * u);
          g.fillStyle = P.roof; g.beginPath(); g.moveTo(x - 3.4 * u, y - 1.2 * u); g.lineTo(x, y - 4.6 * u); g.lineTo(x + 3.4 * u, y - 1.2 * u); g.fill();
          if (P.light) { g.fillStyle = P.light; g.fillRect(x - 0.9 * u, y - 0.5 * u, 1.8 * u, 1.8 * u); }
        });
      }
      if (I.volcano) {
        const burst = this.world.langs.some((l) => l.island === I.id && l.death?.cause === 'vulkan' && year >= l.died && year < l.died + 60);
        for (let k = 0; k < (burst ? 9 : 4); k++) {
          const p = (clock * (burst ? 0.3 : 0.11) + k / (burst ? 9 : 4)) % 1;
          g.fillStyle = burst && p < 0.35 ? `rgba(255,90,50,${0.8 - p})` : `rgba(${P.smoke},${0.42 * (1 - p)})`;
          g.beginPath();
          g.arc(ox + (I.x + p * 34 + Math.sin(k * 5) * 5) * s, oy + (I.y - p * (burst ? 120 : 62)) * s, (3 + p * 11) * u * (burst ? 1.4 : 0.75), 0, 7);
          g.fill();
        }
      }
    }

    for (const act of this.world.acts || []) {
      if (act.type !== 'trennung' || act.y > year) continue;
      const A = this.world.islands[act.a], B = this.world.islands[act.b], mx = ox + ((A.x + B.x) / 2) * s, my = oy + ((A.y + B.y) / 2) * s;
      g.strokeStyle = '#ff6a4d'; g.lineWidth = 2.5; g.setLineDash([3, 8]); g.beginPath();
      g.moveTo(ox + A.x * s, oy + A.y * s); g.lineTo(ox + B.x * s, oy + B.y * s); g.stroke(); g.setLineDash([]);
      g.lineWidth = 3.5; g.beginPath(); g.moveTo(mx - 7, my - 7); g.lineTo(mx + 7, my + 7); g.moveTo(mx + 7, my - 7); g.lineTo(mx - 7, my + 7); g.stroke();
    }

    for (const v of this.voyages) {
      const t = 1 - (v.end - year) / v.len;
      if (t <= 0 || t >= 1) continue;
      const [x0, y0] = this.along(v.from, v.to, v.bend, t), [x1] = this.along(v.from, v.to, v.bend, Math.min(1, t + 0.02));
      const x = ox + x0 * s, y = oy + y0 * s + Math.sin(clock * 3 + v.end) * 1.1;
      g.setLineDash([2, 5]); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.2; g.beginPath();
      for (let k = 0; k <= 12; k++) { const [a, b] = this.along(v.from, v.to, v.bend, Math.max(0, t - 0.25) + (Math.min(t, 0.25) * k) / 12); g.lineTo(ox + a * s, oy + b * s + 3); }
      g.stroke(); g.setLineDash([]);
      const z = (v.settle ? 1.75 : 1.05) * u, f = x1 >= x0 ? 1 : -1, mine = v.concept === concept;
      g.fillStyle = P.hull; g.beginPath(); g.moveTo(x - 6 * z, y); g.quadraticCurveTo(x, y + 6 * z, x + 6 * z, y); g.fill();
      g.fillStyle = mine ? '#ff5a3c' : P.sail; g.beginPath(); g.moveTo(x - f * 1 * z, y - 1 * z); g.lineTo(x - f * 1 * z, y - 11 * z); g.quadraticCurveTo(x + f * 6 * z, y - 6 * z, x + f * 5 * z, y - 1 * z); g.fill();
      if (v.word && t > 0.18 && t < 0.82 && (mine || this.view.w > 700)) {
        g.font = `italic ${mine ? 17 : 14}px "Gentium Plus", serif`; g.textAlign = 'center'; g.fillStyle = P.text;
        g.shadowColor = 'rgba(0,40,50,.8)'; g.shadowBlur = 4; g.fillText(v.word, x, y - 14 * z); g.shadowBlur = 0;
      }
    }
  }
}
