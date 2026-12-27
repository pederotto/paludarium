// The life of a plant's parts (26 Dec 2026): every leaf (or shoot) of a plant is an ORGAN with its own age. It unrolls from the heart
// of the plant, stands, yellows from the tip, browns, sags and falls, and a new one takes its place. Pure numbers: the vertex shader
// (render/plantlife.js) repeats organLook() and the plants (sim/plants.js) step the clock.
//
// Time: a tank's growth is squeezed (a cutting is full-grown in 4 game days), so everything a plant does is squeezed alike:
// one game day is PLANT_DAYS days of plant life, and the table below holds REAL days. Short things (a flower of three days) keep a
// floor, or nobody would see them (bloomDays).
//
// Sources: water lily pads 38-48 days (Klok & Van der Velde 2017, PeerJ 3212), floating leaves in general 13-35 days (same review);
// Vallisneria americana replaces its leaves 3.5 times a year = 104 days (Kings Bay, Florida); tree fern fronds 7-13 months (EGU2013-1980,
// Cyathea); a bromeliad rosette dies 1-2 years after its one flowering (Clemson HGIC); tropical leaf litter halves in 51-98 days
// (Lugo & Abelleira 2018). Everything marked `est` is an estimate from the plant's habit, not a measurement.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const PLANT_DAYS = 30;
export const ROT_DAYS = 75;       // real days a dead plant stands and rots before it is litter (est, from the litter's half-life)

// leaf: an organ's life in real days. open: days it takes to unroll. old: days from the first yellow to the fall. lift: how far a young one
// stands up toward the axis (0 … 1). sag: how far an old or wilting one drops. kind: 'leaf' (each leaf on its own), 'shoot' (a cane with
// its leaves comes and goes as one), 'still' (keeps its leaves, or carries flowers on them: only colour, growth and wilting).
// gold, dead: the colours of a yellowing and of a dead leaf (linear RGB); fresh: what a new leaf's colour is multiplied by.
const GOLD = [0.42, 0.29, 0.035], STRAW = [0.46, 0.35, 0.13], BRONZE = [0.2, 0.15, 0.035], MUD = [0.2, 0.17, 0.045];
const RUST = [0.115, 0.066, 0.03], HAY = [0.3, 0.215, 0.1], SLIME = [0.075, 0.065, 0.025];
const FERN = { leaf: 300, open: 24, old: 28, lift: 1, sag: 0.8, gold: BRONZE, dead: RUST, fresh: [1.5, 1.45, 0.9] };
const GRASS = { leaf: 60, open: 9, old: 16, lift: 0.7, sag: 0.35, gold: STRAW, dead: HAY, fresh: [1.25, 1.3, 0.95] };           // est
const BROM = { leaf: 540, open: 50, old: 60, lift: 0.9, sag: 0.7, gold: GOLD, dead: HAY, fresh: [1.2, 1.2, 0.95] };             // est
const POND = { leaf: 80, open: 9, old: 16, lift: 0.8, sag: 0.35, gold: MUD, dead: SLIME, fresh: [1.45, 1.35, 0.9] };              // est
const PAD = { leaf: 43, open: 5, old: 9, lift: 0.25, sag: 0.05, gold: GOLD, dead: SLIME, fresh: [1.25, 1.0, 0.75] };
const HERB = { leaf: 180, open: 16, old: 24, lift: 0.8, sag: 0.8, gold: GOLD, dead: RUST, fresh: [1.35, 1.35, 0.85] };            // est
const ORCHID = { leaf: 1100, open: 60, old: 60, lift: 0.8, sag: 0.6, kind: 'still', gold: GOLD, dead: RUST, fresh: [1.3, 1.3, 0.9] };   // est
const SCAN = { ...HERB, kind: 'still' };
export const LIFE = {
  fern: FERN, oldfern: FERN, fernph: { ...FERN, leaf: 240 }, royalfern: { ...FERN, leaf: 240 }, nidus: { ...FERN, leaf: 420 }, hartstongue: { ...FERN, leaf: 390 },
  crimsonfern: { ...BROM, leaf: 260, open: 28, old: 20, fresh: [1.5, 1.1, 1.2], gold: [0.36, 0.12, 0.05], dead: RUST },
  grass: GRASS, miscanthus: { ...GRASS, leaf: 90 }, tussock: { ...GRASS, leaf: 120, dead: STRAW }, cattail: { ...GRASS, leaf: 110 }, typha: { ...GRASS, kind: 'still' },
  bamboo: { ...GRASS, leaf: 120, open: 14, old: 24, kind: 'shoot', sag: 0.7 },
  bromeliad: BROM, neoregelia: BROM, guzmania: BROM, tillandsia: { ...BROM, leaf: 700, sag: 0.3 }, pandanus: { ...BROM, leaf: 600 }, sago: { ...BROM, leaf: 900, open: 40, gold: GOLD },
  vallisneria: { ...POND, leaf: 104, open: 14, old: 20, sag: 0.2 }, sword: POND, crypt: { ...POND, leaf: 110 }, aponogeton: { ...POND, leaf: 70 },
  javafern: { ...POND, leaf: 220, open: 20, old: 30 }, anubias: { ...POND, leaf: 400, open: 24, old: 40, gold: GOLD, sag: 0.5 }, crowfoot: { ...POND, kind: 'shoot', leaf: 90 },
  rotala: { ...POND, kind: 'shoot', leaf: 100 }, javamoss: { ...POND, kind: 'still' }, fissidens: { ...POND, kind: 'still' },
  lily: PAD, frogbit: { ...PAD, leaf: 24, open: 3, old: 6 }, limnobium: { ...PAD, leaf: 28, open: 3, old: 6 }, lotus: { ...PAD, kind: 'still' }, lilyscan: { ...PAD, kind: 'still' },
  heliconia: { ...HERB, leaf: 300, open: 36, old: 45, kind: 'shoot', sag: 0.5 }, forestginger: { ...HERB, leaf: 330, open: 42, old: 50, kind: 'shoot', sag: 0.5 },
  monstera: { ...HERB, leaf: 600, open: 30, old: 30, lift: 0.5 }, pothos: { ...HERB, leaf: 400, lift: 0 }, marcgravia: { ...HERB, leaf: 700, open: 30, lift: 0, fresh: [2.4, 0.95, 0.8] }, ivy: { ...HERB, leaf: 900, open: 24, old: 30, lift: 0 }, begonia: SCAN, columnea: SCAN, sinningia: { ...HERB, leaf: 120, lift: 0.4 },
  hosta: SCAN, trillium: SCAN, hibiscus: { ...HERB, leaf: 200 }, parrotheliconia: SCAN, bilberry: { ...HERB, leaf: 150, sag: 0.4 }, weed: { ...HERB, leaf: 90, open: 10, old: 12, sag: 0.3 },
  masdevallia: ORCHID, dracula: ORCHID, pleurothallis: ORCHID, lepanthes: ORCHID, cuthbertsonii: ORCHID,
};
export const lifeOf = (id) => LIFE[id] ?? SCAN;

// The plant's clock runs one turn in an organ's life: turns per game day.
export const clockRate = (L) => PLANT_DAYS / L.leaf;
// The shares of an organ's life it spends unrolling and dying (a leaf of years yellows in weeks: most of an evergreen is green).
export const windows = (L) => ({ E: Math.min(0.24, L.open / L.leaf), O: Math.min(0.3, L.old / L.leaf) });

// How an organ looks at age a (0 just born … 1 fallen) on a plant of health h: size (along), roll (width against it), up (0 … 1 how far it
// stands toward the axis), sag (0 … 1), yellow, brown. A weak plant gives up its oldest leaves early, as real ones do.
export function organLook(L, a, h = 1) {
  const { E, O } = windows(L), wilt = clamp(1 - h, 0, 1), o0 = 1 - O - 0.45 * wilt;
  const yellow = smooth(o0, o0 + O * 0.5, a), brown = smooth(o0 + O * 0.4, 1 - O * 0.1, a), shed = smooth(1 - O * 0.12, 1, a);
  const size = smooth(-E * 0.08, E, a) * (1 - shed);
  return { size, roll: (0.18 + 0.82 * smooth(E * 0.4, E * 1.4, a)) * (1 - 0.45 * brown), up: L.lift * (1 - smooth(E * 0.3, E * 2.6, a)), sag: L.sag * smooth(o0, 1, a), yellow, brown };
}
// How much of organ rank r (0 first … 1 last to come) a plant grown g (0 … 1) has: a seedling carries a few leaves, not a tiny copy of all.
export const presence = (g, r) => smooth(r * 0.72, r * 0.72 + 0.2, g);

// Flowering in game days: the real length squeezed like the rest, but never under the floor a player needs to see it.
const FLOOR = { budDays: 1, openDays: 2, fadeDays: 0.7, restDays: 1.5 };
export function bloomDays(cycle) {
  const c = { ...cycle };
  for (const [k, f] of Object.entries(FLOOR)) c[k] = Math.max(Math.min(c[k], f), c[k] / PLANT_DAYS);
  return c;
}
// The flower stem (scape) of a plant in bloom: 0 none … 1 grown (it comes up in the bud's first half), 1 … 2 withering after the flower.
export function scapeOf(b) {
  if (!b) return 0;
  if (b.stage === 'bud') return smooth(0, 0.55, b.t);
  if (b.stage === 'open') return 1;
  return b.stage === 'fade' ? 1 + clamp(b.t, 0, 0.99) : 0;
}
export const scapeSize = (v) => (v <= 1 ? v : 1 - smooth(1.55, 1.98, v));

// --- Packing: an organ in one float (24 bits a float32 holds exactly) and a plant's state in four ------------------------------------
export const BODY = -1, SCAPE = -2;   // `organ.w` of a part that is no organ: the lasting body (trunk, rhizome), a flower stem
export function packOrgan({ az, el, phase, rank }) {
  const T = Math.PI * 2, A = Math.round((((az % T) + T) % T) / T * 128) % 128, e = Math.round(clamp(el / (Math.PI / 2), 0, 1) * 31);
  return ((A * 32 + e) * 64 + (Math.floor((((phase % 1) + 1) % 1) * 64) % 64)) * 32 + Math.round(clamp(rank, 0, 1) * 31);
}
export function unpackOrgan(w) {
  const k1 = Math.floor(w / 32), k2 = Math.floor(k1 / 64);
  return { rank: (w % 32) / 31, phase: (k1 % 64) / 64, el: ((k2 % 32) / 31) * (Math.PI / 2), az: (Math.floor(k2 / 32) / 128) * Math.PI * 2 };
}
export const packState = (dead, scape) => Math.floor(clamp(scape, 0, 1.99) * 64) + clamp(dead, 0, 0.99);

// Which chunks of a plant's geometry (render/geo.js Builder.mark) make one organ: a leaf with the stalk that ends at its base (a stalk with
// several leaves at its end is one organ with all of them), or what the builder grouped itself (`group`). chunks: [{ from, to, leaf, group,
// scape }] with from/to = [x, y, z]; returns per chunk { organ: index | BODY | SCAPE, pivot } and the number of organs.
export function findOrgans(chunks, eps = 0.02) {
  const near = (a, b) => a && b && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < eps;
  const out = chunks.map(() => ({ organ: BODY, pivot: [0, 0, 0] })), key = new Map();
  let n = 0;
  const idOf = (k) => { if (!key.has(k)) key.set(k, n++); return key.get(k); };
  chunks.forEach((c, i) => {
    if (c.scape) { out[i] = { organ: SCAPE, pivot: c.group?.pivot ?? c.from }; return; }
    if (c.group) { out[i] = { organ: idOf(c.group), pivot: c.group.pivot }; return; }
    if (!c.leaf) return;
    const s = chunks.findIndex((q) => !q.leaf && !q.group && !q.scape && near(q.to, c.from));
    out[i] = { organ: idOf(s >= 0 ? 's' + s : 'c' + i), pivot: s >= 0 ? chunks[s].from : c.from };
    if (s >= 0) chunks.forEach((q, j) => { if (!q.leaf && !q.group && !q.scape && near(q.to, c.from) && near(q.from, chunks[s].from)) out[j] = { organ: out[i].organ, pivot: chunks[s].from }; });
  });
  return { parts: out, count: n };
}
