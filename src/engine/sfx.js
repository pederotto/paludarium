// Every sound of the game is computed here (no sound files). Two kinds: loops worked out once into a buffer (falling water, a pool,
// rain, the room), and short sounds put together from noise and ringing modes when something happens.
//
// Water does not hiss: what you hear is air bubbles ringing as they close, each a short decaying tone whose pitch follows its radius
// (Minnaert 1933: f = 3.26 m/s / r, so 1 mm rings at about 3.3 kHz and 5 mm at 650 Hz) and rises a little as the bubble nears the surface.
// So a fall is thousands of such tones over a faint spray, and a slow pool a few big ones.

const TAU = Math.PI * 2;

// Fills a loop with ringing bubbles. n a second, radii r0..r1 mm (small ones far more common), `spray` the share of noise under them.
export function bubbleLoop(rate, seconds, { n, r0, r1, spray = 0, skew = 2.2, gust = 0.3, rand = Math.random }) {
  const N = Math.round(rate * seconds), d = new Float32Array(N);
  for (let k = 0, m = Math.round(n * seconds); k < m; k++) {
    const r = r0 + (r1 - r0) * rand() ** skew, f = 3260 / r, tau = 0.0022 + r * 0.0032, at = (rand() * N) | 0;
    if (rand() < gust * (0.5 + 0.5 * Math.sin(at / N * TAU * 3 + 1))) continue;          // (a fall comes in pulses, not as a steady tone)
    const amp = (0.25 + 0.75 * rand()) * Math.pow(r / r1, 0.8), len = Math.min(N, Math.round(rate * tau * 6)), rise = 0.12 * rand();
    let ph = 0; const w = TAU * f / rate;
    for (let i = 0; i < len; i++) { const t = i / rate; ph += w * (1 + rise * t / tau); d[(at + i) % N] += amp * Math.min(1, i / 24) * Math.exp(-t / tau) * Math.sin(ph); }
  }
  if (spray) { let a = 0, b = 0; for (let i = 0; i < N; i++) { const x = rand() * 2 - 1; a += 0.25 * (x - a); b += 0.04 * (a - b); d[i] += spray * (a - b); } }
  // the loop's own seam: noise at the end does not meet the noise at the start, so the last 60 ms fade into the first
  let e = 0; for (const v of d) e += v * v; const k = 0.12 / Math.sqrt(e / N + 1e-12);
  for (let i = 0; i < N; i++) d[i] = Math.max(-0.95, Math.min(0.95, d[i] * k));
  return d;
}

export function rainLoop(rate, seconds, rand = Math.random) {        // drops on leaves and glass: thousands of tiny ticks, no hiss
  const N = Math.round(rate * seconds), d = new Float32Array(N);
  for (let k = 0; k < 900 * seconds; k++) {
    const at = (rand() * N) | 0, len = 20 + (rand() * 130) | 0, a = rand() ** 4 + 0.05, soft = 0.15 + 0.6 * rand(); let y = 0;
    for (let i = 0; i < len; i++) { y += soft * ((rand() * 2 - 1) - y); d[(at + i) % N] += a * y * Math.exp(-4 * i / len); }
  }
  let e = 0; for (const v of d) e += v * v; const g = 0.1 / Math.sqrt(e / N + 1e-12);
  for (let i = 0; i < N; i++) d[i] = Math.max(-0.95, Math.min(0.95, d[i] * g));
  return d;
}

// --- short sounds ------------------------------------------------------------
let noiseBuf = null;
const noise = (ac) => {
  if (noiseBuf?.sampleRate === ac.sampleRate) return noiseBuf;
  noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
};
const env = (ac, out, t, a, peak, tau) => { const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setTargetAtTime(0, t + a, tau); g.connect(out); return g; };
function tone(ac, out, t, f, peak, tau, { to = f, a = 0.003, type = 'sine' } = {}) {
  const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + tau * 3);
  o.connect(env(ac, out, t, a, peak, tau)); o.start(t); o.stop(t + a + tau * 7);
}
function puff(ac, out, t, f, q, peak, tau, { a = 0.002, type = 'bandpass', to = f } = {}) {
  const s = ac.createBufferSource(), b = ac.createBiquadFilter(); s.buffer = noise(ac); b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t);
  if (to !== f) b.frequency.exponentialRampToValueAtTime(to, t + tau * 4);
  s.connect(b); b.connect(env(ac, out, t, a, peak, tau)); s.start(t, Math.random() * 0.6); s.stop(t + a + tau * 7);
}
const R = (a, b) => a + (b - a) * Math.random();
const grains = (ac, out, t, n, dur, f0, f1, peak, tau) => { for (let i = 0; i < n; i++) puff(ac, out, t + dur * Math.random() ** 1.3, R(f0, f1), 2.5, peak * R(0.25, 1), tau * R(0.5, 1.5)); };
const bubbles = (ac, out, t, n, dur, r0, r1, peak) => { for (let i = 0; i < n; i++) { const r = R(r0, r1), f = 3260 / r; tone(ac, out, t + dur * Math.random(), f, peak * R(0.3, 1), 0.004 + r * 0.004, { to: f * R(1.05, 1.5) }); } };

// v: how big or hard, about 0.3 (a snail) to 1.5 (a boulder)
export const SFX = {
  tick(ac, out, t) { tone(ac, out, t, 1150, 0.05, 0.006, { to: 800, a: 0.001 }); puff(ac, out, t, 3200, 1.2, 0.035, 0.004); },
  no(ac, out, t) { tone(ac, out, t, 196, 0.12, 0.06, { type: 'triangle' }); tone(ac, out, t + 0.11, 165, 0.12, 0.08, { type: 'triangle' }); },
  good(ac, out, t) { tone(ac, out, t, 659, 0.07, 0.16); tone(ac, out, t + 0.09, 988, 0.07, 0.24); },
  gold(ac, out, t) { [523, 659, 784, 1047, 1319].forEach((f, i) => { tone(ac, out, t + i * 0.085, f, 0.075, 0.34); tone(ac, out, t + i * 0.085, f * 2.756, 0.014, 0.1); }); },
  rock(ac, out, t, v = 1) { tone(ac, out, t, 120 / Math.sqrt(v), 0.5 * v, 0.03, { to: 62 }); for (const k of [1, 1.61, 2.43]) tone(ac, out, t, 640 / v * k, 0.07 / k, 0.013); puff(ac, out, t, 900, 0.7, 0.4 * v, 0.014); grains(ac, out, t + 0.03, 14, 0.28, 900, 4200, 0.12, 0.006); },
  wood(ac, out, t, v = 1) { for (const [k, a] of [[1, 0.3], [2.7, 0.12], [5.2, 0.05]]) tone(ac, out, t, 210 / v * k, a, 0.035 / Math.sqrt(k)); puff(ac, out, t, 500, 0.8, 0.25, 0.012); grains(ac, out, t + 0.03, 8, 0.2, 700, 2600, 0.07, 0.007); },
  leaf(ac, out, t, v = 1) { for (let i = 0; i < 7; i++) puff(ac, out, t + i * 0.035 * R(0.6, 1.4), R(2200, 6500), 1.1, 0.19 * v * R(0.4, 1), 0.022, { a: 0.012 }); grains(ac, out, t + 0.06, 9, 0.25, 700, 2400, 0.12, 0.008); },
  dig(ac, out, t, v = 1) { grains(ac, out, t, 26, 0.24, 500, 3600, 0.4 * v, 0.008); puff(ac, out, t, 420, 0.8, 0.2, 0.05, { a: 0.03 }); },
  pat(ac, out, t, v = 1) { tone(ac, out, t, 190, 0.16 * v, 0.018, { to: 95 }); puff(ac, out, t, 1400, 0.8, 0.07 * v, 0.008); },
  splash(ac, out, t, v = 1) { puff(ac, out, t, 1100, 0.6, 0.26 * v, 0.05, { to: 2600, a: 0.006 }); tone(ac, out, t + 0.02, 330, 0.16 * v, 0.03, { to: 620 }); bubbles(ac, out, t + 0.04, 16, 0.4, 0.9, 5, 0.075 * v); },
  drip(ac, out, t, v = 1) { const f = R(620, 1500); tone(ac, out, t, f, 0.055 * v, 0.032, { to: f * 1.7, a: 0.002 }); puff(ac, out, t, 3600, 1, 0.012, 0.003); },
  pour(ac, out, t) { bubbles(ac, out, t, 60, 0.9, 1, 6, 0.05); puff(ac, out, t, 1300, 0.6, 0.06, 0.25, { a: 0.12 }); },
  feed(ac, out, t) { for (let i = 0; i < 12; i++) SFX.drip(ac, out, t + R(0, 0.45), R(0.12, 0.35)); },
  mist(ac, out, t) { for (let i = 0; i < 3; i++) { puff(ac, out, t + i * 0.34, 5200, 0.5, 0.13, 0.05, { a: 0.03, to: 3600 }); tone(ac, out, t + i * 0.34 + 0.2, 300, 0.03, 0.012); } },      // three strokes of a spray bottle
  sold(ac, out, t) { for (const [i, f] of [2093, 2637, 3136].entries()) { tone(ac, out, t + i * 0.05, f, 0.045, 0.09); tone(ac, out, t + i * 0.05, f * 1.51, 0.02, 0.05); } },
  switch(ac, out, t) { puff(ac, out, t, 2400, 1.5, 0.2, 0.003); tone(ac, out, t, 420, 0.1, 0.007); puff(ac, out, t + 0.045, 1700, 1.5, 0.1, 0.003); },
};

// --- voices ------------------------------------------------------------------
// When and how each frog calls. `day`: the share of its calling done in daylight (poison frogs call by day, tree frogs and reed frogs at night);
// gap: seconds between calls; the numbers of each voice are from descriptions of its advertisement call (est: from the ear, not measured by us).
const pulses = (ac, out, t, n, every, f, peak, tau, opt) => { for (let i = 0; i < n; i++) tone(ac, out, t + i * every * R(0.95, 1.05), f * R(0.985, 1.015), peak * Math.min(1, 0.5 + i / n), tau, opt); };
export const VOICES = {
  leucomelas: { day: 1, gap: [9, 26], call: (ac, o, t) => pulses(ac, o, t, 30, 0.062, 2900, 0.04, 0.012) },                                    // a long bird-like trill
  strawberry: { day: 1, gap: [5, 15], call: (ac, o, t) => pulses(ac, o, t, 11, 0.17, 4500, 0.022, 0.02, { type: 'triangle' }) },                 // a run of insect-like chirps
  auratus: { day: 1, gap: [14, 40], call: (ac, o, t) => pulses(ac, o, t, 34, 0.028, 3300, 0.012, 0.007, { type: 'triangle' }) },                 // a quiet slurred buzz
  dartfrog: { day: 1, gap: [16, 45], call: (ac, o, t) => pulses(ac, o, t, 40, 0.024, 2900, 0.011, 0.007, { type: 'triangle' }) },                // quieter still
  bumblebee: { day: 1, gap: [14, 36], call: (ac, o, t) => pulses(ac, o, t, 12, 0.09, 3700, 0.018, 0.014) },
  harlequin: { day: 1, gap: [10, 26], call: (ac, o, t) => pulses(ac, o, t, 14, 0.1, 3100, 0.026, 0.014) },
  toad: { day: 0.6, gap: [5, 16], call: (ac, o, t) => { for (let i = 0; i < 3; i++) tone(ac, o, t + i * 0.62, 520, 0.05, 0.06, { to: 470, a: 0.03 }); } },          // a soft "hoo ... hoo"
  redeye: { day: 0, gap: [7, 24], call: (ac, o, t) => { for (const k of [1, 1.9]) pulses(ac, o, t, 6, 0.013, 1150 * k, 0.07 / k, 0.012, { type: 'triangle' }); puff(ac, o, t, 1900, 1.6, 0.05, 0.02); } },   // one "chack"
  reedfrog: { day: 0, gap: [4, 12], call: (ac, o, t) => pulses(ac, o, t, 5, 0.03, 3500, 0.03, 0.008) },
  commonfrog: { day: 0.2, gap: [8, 20], call: (ac, o, t) => pulses(ac, o, t, 22, 0.034, 380, 0.05, 0.014, { type: 'triangle' }) },                // a low purr
};
