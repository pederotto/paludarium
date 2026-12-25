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
5. A fish that wanted into the glass or a jet stood before it: it turns along it (`m.turned`, `sim/fishmind.js`).

`tools/steps/set-fish.mjs` on finished tanks, version 34fb17c against this one, all animals:

| Tank (animal time) | Moved by the safety net | Longest a fish hung still |
|---|---|---|
| Blackwater (240 s) | 26 → 6 | 94 s → 4 s |
| Orinoco (150 s) | 20 → 3 | 49 s → 4 s |
| Everglades (150 s) | 6 → 0 | 147 s → 4 s |
| Cascade (150 s) | 0 → 1 | 99 s → 0 s |

One run each. What is left in Blackwater is mostly one corydoras in one nook at the front glass.

## Open
1. **Bodies.** Neon, cardinal, ember, celestial pearl danio, cory, otocinclus and betta are still procedural: no mouth, gill cover or scales, plate fins with a stepped base. They wait for the owner's models.
2. No skeleton or muscles in any fish: the wave and the C are shader curves fitted to measured fish, not bones.
3. No change of heading per kick.
4. Cruising speed by body size, top escape speed and resting shares have no source yet (`est`).
5. The clown loach's model has no separate fins, so its fins only follow the body.
