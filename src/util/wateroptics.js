// What the water in a tank does to light (25 Dec 2026). Pure numbers, no three.js: render/uniforms.js hands them to the shaders.
//
// Water takes light away in two ways: it absorbs it (and that has a colour) and it scatters it (particles, which make it look cloudy).
//  - Pure water: Pope & Fry 1997, Appl. Opt. 36:8710, read at 610, 545 and 460 nm, where a screen's red, green and blue sit.
//  - Tannins (the stain of wood, leaves and peat; CDOM to a limnologist) absorb blue most: a(l) = a440 exp(-S (l - 440)), S 0.0155 per nm
//    (est, inside the 0.014 ... 0.018 usual for humic water). Measured in the Rio Negro: a440 = 1.9 ... 20.1 per m (Marinho et al. 2024,
//    Remote Sens. 16:613). Tap water has next to none.
//  - Algae: chlorophyll takes blue and red and leaves green. Silt: takes blue most, scatters hard. Both est, by the look of a green or a muddy tank.
// The old numbers (0.022, 0.011, 0.0095 per cm for clear water) were eight times too strong in the red and ninety times in the blue, with a
// teal glow on top: every tank, the tea-dark ones too, was filled with the same green fog.
const NM = [610, 545, 460];
const PURE = [0.002644, 0.000511, 0.0000979];        // 1/cm
const S_CDOM = 0.0155, STAIN = NM.map((l) => Math.exp(-S_CDOM * (l - 440)));
const ALGAE = [0.013, 0.005, 0.03], SILT = [0.008, 0.018, 0.04], DIRT = [0.003, 0.006, 0.012];   // 1/cm at full strength (est)
export const HAZE = 0.0015;                                  // scatter of clean, filtered water, 1/cm (est: 0.1 ... 0.5 per m)

// tannin: a440 in 1/m; algae, dirt, silt: 0 ... 1. Returns, for red, green and blue:
//  down: lost per cm on the way down from the lamp; see: lost per cm on the way to the eye (1/cm);
//  glow: what an endless depth of it would send back, as a share of the lamp's light; tint: the colour of a tankful, for sheets of water.
export function waterOptics({ tannin = 0, algae = 0, dirt = 0, silt = 0 } = {}) {
  const down = [], see = [], glow = [], tint = [];
  for (let k = 0; k < 3; k++) {
    const a = PURE[k] + tannin / 100 * STAIN[k] + algae * ALGAE[k] + dirt * DIRT[k] + silt * SILT[k];
    const b = HAZE + algae * 0.03 + dirt * 0.02 + silt * 0.06;
    down.push(Math.sqrt(a * a + 0.25 * a * b) / 0.9);  // Kirk: the light field's own loss with depth, the lamp's rays a little aslant
    see.push(a + b);
    glow.push(0.2 * b / (a + b));                      // light scattered once, evenly: a quarter; most of it goes on forward (est 0.2)
    tint.push(0.62 * Math.exp(-a * 40));               // down through 20 cm and back
  }
  return { down, see, glow, tint };
}
