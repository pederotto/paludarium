# Fish: how they swim, and what is still missing

Written 25 Dec 2026. Code: `src/util/fishgait.js` (the gait, pure), `Animals.swim` (steps it), `Animals.draw` and `src/bench/main.js` (read it),
`src/render/creatures/instanced.js` (`finish.undulate`, `finFlow`), `src/render/creatures/fishfins.js` (which fin a vertex belongs to).
Tests: `tests/fishgait.test.mjs`, `fishstart`, `diel`, `fishflow`. In a tank: `tools/steps/fish-gait.mjs`, `fish-start.mjs`, `set-fish.mjs`.

## The gait
Speed through the water (`a.vel`, not the speed over the ground) and body length give the beat; nothing has a clock of its own.

| | Real fish (source) | Before | Now |
|---|---|---|---|
| Tail beat at cruising speed | rises with speed (Seo 2026) | 3.8 Hz for every fish, 2 to 12 cm | speed / (0.55 to 0.62 x length) |
| Tail beat hanging still | nearly none, the fins row | 1.6 Hz | 0.45 Hz sway of 0.02 of the length, pectorals row |
| Tail sweep, of the body length | 0.15 to 0.21 (Di Santo 2021) | 0.05 to 0.22 | 0.16 to 0.20 |
| Strouhal number | 0.24 to 0.35, median 0.29 (Di Santo 2021) | 0.40 to 1.1 | 0.29 to 0.32 |
| Sway of the snout | 0.03 of the length (Di Santo 2021) | none | 0.045 |
| Bottom fish (bullhead, cory, otocinclus, hillstream loach) | scoot, slide, settle (estimate, no source yet) | crept along at a constant pace | scoot, slide, settle |
| Small tetras | kicks and glides, speed decays in 0.8 s (Calovi 2018) | steady | kicks and glides, 0.8 s |

Sources: Di Santo et al. 2021 (doi 10.1073/pnas.2113206118), Seo et al. 2026 (doi 10.1073/pnas.2616348123), Calovi et al. 2018
(doi 10.1371/journal.pcbi.1005933), Nadler et al. 2018 (doi 10.1242/bio.031997). Estimates are marked `est` in the code.

- A kick moves the body: its way over a whole kick is exactly mean speed x time (`kickWay`), so the mind's energy sums and the schools do not change.
- A dart, a flight, a turn away from glass and holding in a current are steady beating, never a glide.
- The shading normal bends with the body, so light runs along the flank.
- No clear coat under water (`swimFinish`).

## The backbone (`src/sim/fishspine.js`, `src/render/creatures/fishskel.js`)
Every fish is drawn by a skeleton: a skull that does not bend, one bone a vertebra (24 to 40, counted where a count is published), eight stations along the tail's
rays. The bones keep their length, the flesh swells on the hollow side and thins on the other, and the red muscle of each side has its own timing. Bends of a turn
pass from the skull to the tail; an escape bends the whole side at once.

| | Real fish (source) | Drawn |
|---|---|---|
| Tail tip sweep | the style's, 0.16 to 0.20 of the length (Di Santo 2021) | the same: the midline lies on the measured path |
| Sway of the snout | 0.03 of the length (Di Santo 2021) | 0.044 to 0.056: more than real |
| Bend at one joint, front / middle / rear | 0.63 / 1.10 / 2.45 degrees (largemouth bass) | 0.86 / 1.41 / 2.15 degrees |

The bend was worked out without the bass's numbers, so they check it. Where a body ends and its tail fin starts is a number in `PLAN`; for the built fish
`tests/fishbuild.test.mjs` holds it to the mesh, for a model `tools/steps/fish-outline.mjs` measures it.

## Skin, scales and fins (`tools/fish/`)
What made the fish look rough, found with close-ups in a finished tank: pigment turned into dents (an edge filter over the picture used as relief), fins as opaque
plates with torn edges, white leftovers of the pictures, and seven fish with no scales, mouth or gill cover at all.

- **Built** (`node tools/fish/build.mjs [ids]`, all twelve in about 10 s): neon, cardinal, ember, celestial pearl danio, corydoras, otocinclus, the four bettas, pygmy
  sunfish, clown loach. `species.mjs` holds each one's outline, fins, eye, scale counts and colours; `shape.mjs` makes the mesh, `paint.mjs` the three pictures
  (colour with the fins' density, relief, surface). Near mesh 5 400 to 8 700 vertices, far mesh 1 200 to 2 100.
- **From the owner's pictures** (`node tools/fish/photo-skin.mjs`): pale chub and White Cloud Mountain minnow. Same bodies and pictures, new relief, surface, fins, back.
- **Toned down**: rainbowfish and bullhead, half the relief and one smoothness (`art-src/creatures-sets/overrides.json`).

Rules that came out of it:
1. A scale's relief is a slope of about five degrees at the scale's own size and nothing finer. Never make a relief map from a picture's edges.
2. Silver is a mask (guanine under the scales), read as metal by `finish.fishSkin` in `render/creatures/material.js`; blue and green flashes are a second mask that
   shifts with the angle. The red, black and yellow pigment does not shine.
3. The membrane of a fin is nearly clear, the rays carry the colour and fork toward the edge; the density sits in the colour picture's alpha.
4. A picture projected from the side streaks across the back: smooth it there and look at the fish from above.
5. Judge a fish in a tank (`tools/steps/fish-look.mjs`, both graphics paths), then bent and far away (`tools/steps/fish-poses.mjs`). The bench under water draws bodies too dark.

Depth, eye and fin places were measured by eye on free photographs named in `species.mjs` (measured only: no pixel of them is in the game) and on FishBase's counts.

## The head: skull, jaw and gill covers (26 Dec 2026)
Before this no fish opened its mouth: they hung in the water with painted faces and "ate" with shut lips. Now every fish (15 species, the guppy with both sexes and
16 strains) has a cut mouth with an inside, gill covers with a free edge, and four movements of real bones: the lower jaw about the quadrate-articular joint, the upper lip
forward (carps, loaches, perch-like fish; not tetras), the floor of the mouth down, the gill covers out.

- **When** (`util/fishhead.js`, stepped by `Animals.fishHead`): breathing all the time, mouth before gill covers, faster after a sprint, in poor water and in small fish; a bite
  timed so that the mouth is widest as the food goes in; chewing; a yawn now and then, which is catching; a cough that rinses the gills; bettas flare at each other.
- **Drawing**: each vertex of the near mesh carries `_HEAD` (share of the jaw's turn, cm behind the cover's hinge, cm the lip slides, cm the floor drops); the pose rides in the last
  texel of the fish's row of the backbone texture (`fishskel.js` `headVertex`; `headPoint` is the same sum for tests). The far mesh has no mouth. Inside is flesh (material id 5), dark when shut.
- **Making**: `tools/fish/headcut.mjs` cuts, `heads.mjs` says where. Built fish get their heads from `build.mjs`. Scanned and generated ones from
  `node tools/fish/cut-scans.mjs [ids]`, which always cuts the untouched model in `art-src/fish-heads/`: **run it again after `import-creatures`, `guppy-import.mjs` or `photo-skin.mjs`**, or the
  fish has a painted mouth again (`tests/fishhead.test.mjs` fails). Then `skulls.mjs --write` and the portraits.
- **Skull**: the teleost plan of `tools/rig/skull.mjs`, fitted inside every head by `tools/fish/skulls.mjs` (docs/SKELETON.md).
- **Looking**: `head-view.mjs` (a second, no browser), `tools/steps/fish-heads.mjs` (every pose in the game's shader), `fish-look.mjs` with `HEAD=0.62 POSE=…` (in a finished tank),
  `fish-breath.mjs` (a running tank: breaths, bites, yawns, flares in numbers).

In a running tank at 60 frames a second: 107 to 137 breaths a minute in fish of 3 to 5 cm, 82 to 90 in the 10 to 12 cm ones (a zebrafish: 94 at rest, 145 short of oxygen); every meal had
its bite, the mouth 0.68 to 1 open as the food went in. Frame cost in blackwater: 9.8 ms against 9.9 before (no difference). A species added to a tank builds two to three more shaders (0.2 s
until it is there, 0.11 to 0.16 before; longest frame 36 to 45 ms in both).

Sources: order of a bite: Whitlow et al. 2022 (doi 10.1242/jeb.243283), Galindo et al. 2019 (10.1111/ede.12299), Camp and Brainerd 2015 (10.1093/icb/icv034); breathing: Rahbar et al. 2016
(10.1371/journal.pone.0154261), Hughes and Shelton 1958; yawns: Galotti et al. 2025 (10.1038/s42003-025-08004-z). **Estimates**: every opening angle, how the rate falls with size, how long and how
often a fish yawns or flares.

Lessons: a distance measured square to a slanting line is not the height above it (the guppies' lips stood half a per cent of a length apart); an eyeball cut in two by its picture's seam must be moved
as one (a crack ran across every male guppy's pupil since October); a fish that cannot turn tightly enough circles its food for ever, so near it a fish brakes to turn.

## Speed, rest and time of day
Body lengths (BL) a second, nine species in one tank (`tools/steps/fish-start.mjs`, 25 Dec 2026). A real school of 7 cm fish cruises at about 1 BL/s (Nadler 2018).

| | Before, day | Now, day | Now, night |
|---|---|---|---|
| Pale chub | 0.25 to 0.32 | 0.72 | 0.22 |
| Rainbowfish | not measured | 0.70 | 0.22 |
| Neon | 1.54 (its top speed: the neighbours' speeds were added to its own) | 0.72 | 0.24 |
| Corydoras | not measured | 0.26 | 0.22 |
| Clown loach (dusk) | not measured | 0.17 | 0.42 |
| Bullhead (night) | 0.13 | rests 95 % of the time | rests 54 % |

- `sp.diel` in `sim/animals.js` says when a species is up ('day' when absent, 'night', 'dusk'; `util/diel.js`): fish, frogs, calling and sleeping all read it.
- A school blends headings, and blends speeds separately: two fish that want opposite ways must not average to a standstill. How far a fish sees its
  schoolmates is 2.5 body lengths, 9 cm at least (with a flat 9 cm the chubs never schooled).
- Bullhead, hillstream loach and otocinclus rest on the ground (`FISH_RESTS`, `sim/swimrest.js`); the shares are estimates.

## The escape (`util/fishstart.js`)
Frightened (the lens swooping in, a frog's splash, a schoolmate's alarm; nothing in the game eats these fish) it bends into a C away from the danger, the tail flips
through and drives it off, and it glides. Stages 1 and 2 last 42 ms at 3.45 cm (Nadler 2018). In six splashes and six swoops nobody left the water; of the 57 that
fled a splash 25 had started within 20 ms and 34 within 100 ms (Nadler 2018: a third and two thirds). Top speed, bend and how the time grows with length are estimates.

## Roots, rocks and slopes
Fish hung in one place for minutes or were set down elsewhere by the safety net. Causes, all in how they chose and corrected their way:
1. They picked spots behind a root (only the spot was tested, not the way): `S.clear` in `sim/currentat.js`.
2. A fish whose depth lay just under the top of a root had every step undone: now it keeps its height and glides over.
3. A fish inside a piece's cells (the grid is thicker than the piece) could not leave: it swims out the nearest way (`Animals.swimOut`).
4. A bottom fish tested the ground at its present height, so every uphill spot was "in the ground": `S.low`.
5. A fish that brushed the corner of a root slid along it, but its whole speed was cut to a third in every step: it now loses only the part that goes into the root.
6. A fish that wanted into the glass or a jet stood before it: it turns along it (`m.turned`, `sim/fishmind.js`).

`tools/steps/set-fish.mjs` on finished tanks, version 34fb17c against this one, all animals:

| Tank (240 s of animal time, seed 5) | Moved by the safety net | Longest a fish hung still |
|---|---|---|
| Blackwater | 26 → 0 | 94 s → 2 s |
| Orinoco | 20 (in 150 s) → 0 | 49 s → 1 s |
| Everglades (150 s before, 120 s now) | 6 → 0 | 147 s → 1 s |

Two other seeds of each, 120 s: 0 to 3 moved, no fish still for more than 4 s. Hillstream loach in Cascade: 2 moved in 120 s.

## Open
1. **Bodies.** The built fish are drawn from measurements, not from scans. A good model or a set of photographs from the owner would still improve them, the betta first.
2. Guppy: the rim of the tail is still ragged in some strains. Hillstream loach: colour only, no relief or surface picture.
3. The rainbowfish's and bullhead's pictures are patchworks from the generator: toned down, not repainted.
4. The muscles' timing is computed and tested, but shows only as the swelling of the flank.
5. No change of heading per kick.
6. Heads: the female guppy's tiny mouth is ragged very close up, the pale chub's gill edge is a little wavy, the rainbowfish has a pinhole in its nostril (from its scan). A corydoras waits under a
   flake that still floats. Otocinclus and hillstream loach pump with their throats and never bite.
7. Cruising speed by body size, top escape speed and resting shares have no source yet (`est`).
