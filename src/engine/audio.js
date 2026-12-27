// The sound of the tank and the game, all computed (engine/sfx.js; no sound files): falling water, the pool and rain as loops whose level
// follows the tank, the frogs' own voices at their own hours, drips, and one short sound for each thing the player or an animal does.
// A sound at a place in the tank is panned and quieter with distance (`where`, handed in by the app).
import { SFX, VOICES, bubbleLoop, rainLoop } from './sfx.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const KEY = 'paludarium.audio';

function loadPrefs() {
  try { return { volume: 0.4, on: true, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { volume: 0.4, on: true }; }
}

export class Ambience {
  constructor() {
    Object.assign(this, loadPrefs());
    this.ac = null;
    this.t = 0;            // seconds since start, for scheduling events
    this.nextCall = 4; this.nextDrip = 0; this.last = {};
    this.where = null;     // (pos) => { pan, gain }, from the camera
    this.whereIs = null;   // (species) => the place of one of them
  }

  // Browsers only allow audio after a user gesture: call this from one.
  start() {
    if (this.ac) { this.ac.resume?.(); return; }
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return;
    const ac = this.ac = new AC();
    this.master = ac.createGain();
    this.master.gain.value = this.on ? this.volume : 0;
    this.master.connect(ac.destination);

    // Reverb: a short decaying noise burst.
    const len = ac.sampleRate * 0.9, ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    this.verb = ac.createConvolver(); this.verb.buffer = ir;
    this.verbGain = ac.createGain(); this.verbGain.gain.value = 0.5;
    this.verb.connect(this.verbGain).connect(this.master);

    const layer = () => { const g = ac.createGain(); g.gain.value = 0; g.connect(this.master); return g; };
    this.water = layer(); this.burble = layer(); this.rain = layer(); this.hum = layer();
    // The loops are worked out one after another behind the game (up to about 50 ms each), so the first click does not wait for them.
    const loop = (g, make, nodes = []) => () => {
      const d = make(), buf = ac.createBuffer(1, d.length, ac.sampleRate); buf.copyToChannel(d, 0);
      const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; let n = s; for (const x of nodes) { n.connect(x); n = x; } n.connect(g); s.start();
    };
    const low = ac.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 160;
    const jobs = [
      // (a fall is three loops of unequal length together, so it never audibly comes round)
      ...[1.9, 2.3, 3.1].map((s) => loop(this.water, () => bubbleLoop(ac.sampleRate, s, { n: 480, r0: 0.7, r1: 5.5, spray: 0.35 }).map((v) => v * 0.6))),
      loop(this.burble, () => bubbleLoop(ac.sampleRate, 7, { n: 26, r0: 2.4, r1: 8, skew: 1.2, gust: 0.8 })),
      loop(this.hum, () => { const d = new Float32Array(ac.sampleRate * 3); let y = 0; for (let i = 0; i < d.length; i++) { y = (y + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = y * 3.5 * Math.min(1, i / 4000, (d.length - i) / 4000); } return d; }, [low]),
      loop(this.rain, () => rainLoop(ac.sampleRate, 4)),
    ];
    const next = () => { jobs.shift()?.(); if (jobs.length) setTimeout(next, 120); };
    setTimeout(next, 60);
    document.addEventListener('visibilitychange', () => { document.hidden ? ac.suspend() : ac.resume(); });
  }

  setVolume(v) { this.volume = clamp(v, 0, 1); this.apply(); }
  setOn(on) { this.on = on; this.apply(); if (on) this.start(); }
  apply() {
    try { localStorage.setItem(KEY, JSON.stringify({ volume: this.volume, on: this.on })); } catch { /* private mode */ }
    if (this.master) this.master.gain.setTargetAtTime(this.on ? this.volume : 0, this.ac.currentTime, 0.15);
  }

  ramp(g, v, tc = 1.2) { g.gain.setTargetAtTime(v, this.ac.currentTime, tc); }

  // Called about twice a second with the game snapshot.
  update(live, dt = 0.5) {
    if (!this.ac || !this.on || !live) return;
    const ac = this.ac, now = ac.currentTime;
    this.t += dt;
    const falls = live.water?.falls ?? 0, pumping = live.water?.pumpRunning ? 1 : 0;
    const rain = clamp(live.env?.rain ?? 0, 0, 1), light = live.clock?.light ?? 1, night = clamp(1 - light * 1.6, 0, 1);
    this.ramp(this.water, falls ? clamp(0.16 + falls * 0.09, 0, 0.55) : 0);
    this.ramp(this.burble, clamp((falls ? 0.12 : 0) + pumping * 0.1, 0, 0.25));
    this.ramp(this.rain, rain * 0.6, 0.6);
    this.ramp(this.hum, 0.1 + light * 0.04);
    const humid = clamp(((live.env?.humidity ?? 70) - 60) / 30, 0, 1);
    // One voice at a time: a frog of a species whose hour it is, more often in the rain and the more of them there are.
    if (this.t > this.nextCall) {
      const up = (live.census ?? []).filter((c) => VOICES[c.id] && c.n && Math.random() < VOICES[c.id].day * (1 - night) + (1 - VOICES[c.id].day) * night);
      const c = up[(Math.random() * up.length) | 0];
      if (c) { const V = VOICES[c.id], [a, b] = V.gap; this.voice(V, this.whereIs?.(c.id)); this.nextCall = this.t + (a + (b - a) * Math.random()) / ((1 + rain) * (1 + Math.min(c.n, 6) * 0.12)); } else this.nextCall = this.t + 3;
    }
    if (humid > 0.3 && this.t > this.nextDrip) { this.play('drip', null, 0.5 + Math.random() * 0.6); this.nextDrip = this.t + 2.5 + Math.random() * 8 / (1 + rain * 4); }
  }

  // Where a sound goes: panned and turned down for its place in the tank, with a little of the room behind it.
  bus(pos, room = 0.35, loud = 1) {
    const ac = this.ac, g = ac.createGain(), at = (pos && this.where?.(pos)) || { pan: 0, gain: 1 };
    g.gain.value = at.gain * loud; let n = g;
    if (ac.createStereoPanner && at.pan) { const p = ac.createStereoPanner(); p.pan.value = clamp(at.pan, -1, 1); g.connect(p); n = p; }
    const w = ac.createGain(); w.gain.value = room; n.connect(this.master); n.connect(w); w.connect(this.verb);
    setTimeout(() => { n.disconnect(); w.disconnect(); }, 5000);
    return g;
  }

  voice(V, pos) { V.call(this.ac, this.bus(pos, 0.6, 1.6), this.ac.currentTime + 0.02); }

  // One short sound. The same one is not repeated within its own moment (twenty springtails placed at once are one sound).
  play(name, pos = null, v = 1) {
    if (!this.ac || !this.on || this.ac.state !== 'running' || !SFX[name]) return;
    const now = this.ac.currentTime, gap = name === 'dig' ? 0.16 : name === 'pat' ? 0.09 : 0.05;
    if (now - (this.last[name] ?? -1) < gap) return;
    this.last[name] = now;
    const dry = name === 'tick' || name === 'no' || name === 'switch';
    SFX[name](this.ac, this.bus(pos, dry ? 0.05 : 0.35), now + 0.004, v);
  }
}
