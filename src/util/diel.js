// When an animal is up (25 Dec 2026). One curve, made for the dart frogs, had made every frog quiet at night, the red-eyed tree frog too.
// Each species' row says when it is active (sp.diel, 'day' when it says nothing):
//   day    the dart frogs, the fire-bellied and bumblebee toads, most tank fish
//   night  tree frogs and the common frog, the bullhead, the loaches
//   dusk   busiest while the light comes and goes, awake at night, still by day (the starry night reed frog hunts at dusk)
// Sources: the strawberry dart frog is day-active, true tree frogs and true frogs (Hyla, Rana) night-active (Rosencrans et al. 2018,
// doi 10.1002/cne.24531); the others from the care sheets in content/species-info.js. How much livelier is an estimate.
// Pure.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// light: 0 (dark) … 1 (the lamps full on). Returns 0.2 … 1.2, how active it is, before rain, hunger and comfort.
export function dielActivity(diel, light) {
  const l = clamp(light, 0, 1);
  if (diel === 'night') return 1.2 - 1.0 * l ** 0.6;
  if (diel === 'dusk') return 0.2 + 0.65 * (1 - l) + 0.35 * clamp(4 * l * (1 - l), 0, 1);
  return 0.3 + 0.9 * l;
}

// Is it asleep on its perch, eyes shut? A night animal by day.
export const asleepBy = (diel, light) => diel !== 'day' && diel != null && light > 0.25;

// How eager a male is to call: dart frogs in the first four hours of light, night frogs in the first five of the dark, a little on after.
// minute: of the day; on, off: when the lamps switch (minutes).
export function callMood(diel, minute, on = 480, off = 1200, light = 1) {
  const since = (from) => (((minute % 1440) - from) % 1440 + 1440) % 1440;
  if (diel === 'night' || diel === 'dusk') return light > 0.4 ? 0.04 : since(off) < 300 ? 1 : 0.35;
  return (since(on) < 240 ? 1 : 0.15) * (light > 0.2 ? 1 : 0.2);
}

// How fast a fish goes about its day: a day fish hangs nearly still in the dark, a night fish by day. 0.3 … 1.
export const fishPace = (diel, light) => clamp(0.3 + 0.7 * (diel === 'night' ? 1 - clamp(light, 0, 1) ** 0.6 : diel === 'dusk' ? 1 - 0.7 * clamp(light, 0, 1) : clamp(light * 1.6, 0, 1)), 0.3, 1);
