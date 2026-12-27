import test from 'node:test';
import assert from 'node:assert/strict';
import { speak, voiceOf, RATE } from '../src/voice.js';
import { VOWELS, CONS } from '../src/sounds.js';

test('jeder Laut ist sprechbar, in jeder Umgebung und mit jeder Stimme', () => {
  for (const c of VOWELS + CONS) {
    for (const [i, form] of [c, `a${c}a`, `${c}i`, `u${c}`, `n${c}t`].entries()) {
      if (form === 'ʔ') continue; // allein ist der Knacklaut nur Stille
      const x = speak(form, voiceOf(i * 2));
      assert.ok(x.length > RATE * 0.05 && x.length < RATE * 2, form);
      let peak = 0;
      for (const v of x) { assert.ok(Number.isFinite(v), form); peak = Math.max(peak, Math.abs(v)); }
      assert.ok(peak > 0.05 && peak <= 0.93, `${form}: ${peak}`);
    }
  }
});

test('Vokale haben ihre Klangfarbe', () => {
  const power = (x, f) => { let a = 0, b = 0; x.forEach((v, i) => { a += v * Math.cos((2 * Math.PI * f * i) / RATE); b += v * Math.sin((2 * Math.PI * f * i) / RATE); }); return a * a + b * b; };
  const band = (x, lo, hi) => { let s = 0; for (let f = lo; f < hi; f += 10) s += power(x, f); return s; };
  const a = speak('a'), i = speak('i'), u = speak('u');
  assert.ok(band(a, 600, 1000) / band(a, 100, 450) > band(i, 600, 1000) / band(i, 100, 450) * 5);
  assert.ok(band(i, 2000, 3200) / band(i, 100, 450) > band(u, 2000, 3200) / band(u, 100, 450) * 5);
});
