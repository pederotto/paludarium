# Paludarium

## Assets
- Raw assets are dropped in `art-src/drop/`, any name, any kind, unsorted. When the user says
  they dropped something, or asks for art work, look there first.
- **Paludarium Drop** (https://claude.ai/artifact/3vUJANJZcqCpwkR9gudWs4) is how files get there from
  another computer or a phone. When the user says they dropped files in it: `ArtifactData` query `drops` where
  `status == "waiting"` with `out_dir` (never without: parts are base64). Each manifest says how it travelled:
  - `via: "assets"` (videos and web images, v4): `pieces` [{id, bytes, sha256}]. Fetch each piece with the
    `Artifact` tool, `action: "read"`, `path: <piece id>`, one call per piece (`paths` does not take asset ids); it
    lands as `<id>.<ext>` in the scratchpad's `artifact-files/<artifact uuid>/`. Then
    `node tools/drop-pull.mjs <out_dir> --assets=<that folder> --out=<dest>`; it prints the piece hashes.
  - db parts (other kinds, and anything sent before v4): `ArtifactData` list `drops/<id>/parts` with `out_dir`
    too, then `node tools/drop-pull.mjs <out_dir> --out=<dest>`; it prints the file's sha256.
  The tool checks every byte against the browser's SHA-256 and exits 1 on a bad file. Videos and third-party
  reference pictures go to `paludarium master/.agents/refs/` (never git); game assets to `art-src/drop/`. For each
  file that passed, ONE `update` (a `batch` for several) marks it received: `{ status: "pulled", pulledPieces:
  [<printed hashes>] }` for pieces or `{ status: "pulled", pulledSha256: <printed sha256> }` for parts, plus
  `pulledBytes` and `pulledAt`. Do not delete pieces or parts yourself: the Drop page deletes them once the receipt
  matches what was sent (live while it is open, otherwise the next time it is opened) and sets `assetsLeft: 0` or
  `partsLeft: 0`. Only if the store is full and the page cannot be opened, delete pieces with the `Artifact` tool
  (`action: "delete"`, `path: <piece id>`) or parts with a `batch`. Then process as below.
  Never mark or delete a file that failed its check. For each file: decide what it
  is, optimise it into `public/assets/` (creatures: `npm run import-creatures`; models and
  textures: gltf-transform and sharp as in `tools/import-polyhaven.mjs` and
  `tools/import-seedthree.cjs`), move the original to `art-src/raw/`, add source and licence to
  `CREDITS.md`, run `npm run test:unit`, commit. Never delete an original. Ask if the kind is unclear.
- Size rule: no file over 50 MB in git (GitHub refuses 100 MB). Larger files need Git LFS set up first.
- `public/assets/` is what the game serves; `art-src/` is what we keep. Do not hand-edit
  `public/assets/creatures/manifest.json`: `npm run import-creatures` writes it.
- Hardscape and plant models in `public/assets/models/` are meshopt-compressed with WebP textures: after importing one run `node tools/compress-models.mjs public/assets/models/<name>.glb` (keeps vertex data float32, which sim/decor.js reads). Creature models load only when their species first appears (`Animals.loadModel`).
- Orchid flowers and textures are made in headless Blender (`blender -b --factory-startup`), sources in `art-src/orchids/` (`orchidlib.py`, a `<species>.py` per flower, `petal_bake.py`, `petal_relief_bake.py`, `leaf_bake.py`, `export_heads.py`, `pack_*.py`): the heads go to `src/sim/orchid-heads.js` (generated: do not edit it by hand), the petal atlas, relief atlas and leaf maps to `public/assets/orchids/*.webp`. To change one: edit the script, run the bake, then its `pack_*.py` (the bakes write git-ignored intermediates in `art-src/orchids/baked/`), re-run `node tools/bake-portraits.mjs --only=<ids>` and check the result in the game with `tools/steps/plant-head.mjs` and `plant-scene.mjs`. No photo pixels go into these maps. The flower mesh now uses all 8 WebGPU vertex buffers: pack new per-vertex data into the existing ones.
- Species and plant pictures (Add menu, Field Guide, Kids) are files in `public/assets/portraits/`: after adding or changing a creature or plant model run `node tools/bake-portraits.mjs [--only=<id>]`. A missing picture is rendered live in the player's browser, which is slow (a second renderer, every model: about a minute, freezes of seconds).
- Back up with `npm run backup` after any batch of assets (see `tools/backup.sh`).
- `dist/` and `test-output/` are build output and are git-ignored.

## Structure and speed
- `docs/DESIGN.md` has the layering rules and the performance notes; read them before touching rendering, loading or anything that runs every frame. `tests/architecture.test.mjs` fails on a new layer violation or an import cycle (`src/util` ▸ `content` ▸ `sim` ▸ `game` ▸ `render` ▸ `engine`, then `editor`/`ui`/`app` on top).
- A tank waits only for the models it holds (`Game.need`), the rest come in behind the game (`Game.background`). Fetch files through `getFile` (`util/netfile.js`: retries, a stall limit), never a bare `fetch`. A model that fails is left out and its saved pieces and plants stay in the save. `tools/steps/load-trouble.mjs` (bad network), `first-load.mjs` (time to play), `save-load.mjs` (a save there and back).
- Measure, do not guess: `npm run build && npx vite preview --port 4173`, then `node tools/perf.mjs` (load, frame rate, long tasks; `--profile=1` for a CPU profile, `--cpu=4 --dpr=2` for a mid-range device). Compare builds interleaved and more than once: the first seconds in headless Chrome are noisy.
- Freezes come from steps, not from steady play: before and after a change that adds materials, meshes or a loading step, run `node tools/journey.mjs [--webgl]` against a preview build and compare the per-step freezes. Shaders build in the background under a per-frame budget (`engine/compiler.js`); a loading screen waits with `game.settle()`. A change that alters the scene pass (its MRT or samples) recompiles every scene shader: avoid it outside a deliberate preset change.
- Nothing slow inside a frame. Slow processes that need no real time are generators run by `sim/jobs.js` under a per-frame budget (erosion is the model). A material must not evaluate expensive noise per fragment: use `noise3` (render/noise3.js, a baked volume) or bake it into a texture, or branch on a uniform (the glass dew once cost half a retina frame).
- Starting a game from the title reuses the title tank (`Game.restartTank`); anything that makes a tank keep state outside `World.clearAll`/`World.restart` has to reset it there. `tools/steps/restart.mjs` checks it.
- Anything that resizes the canvas or rebuilds the pipeline must happen before the frame is drawn, never after (a blank frame is presented otherwise: `tools/steps/blank-frames.mjs`). `engine/governor.js` owns render scale, preset and frame cap; do not add other adaptive logic next to it.
- Record on the real screen, not only on the Mac: `npm run metrics:serve` (add `-- --https` for the WebGPU path) and open the printed address on the other computer, or `npm run metrics:run -- --label=<x>` for a headless run with the same recorder; read recordings with `npm run metrics:report` (`docs/METRICS.md`). Before and after any change to rendering, plants, animals or loading, record the same scenario and compare (`-- --compare <before> <after>`); keep the numbers in the Baselines table of that file. `src/diag` must not import game code (it is handed `window.game`); it costs nothing unless the address has `?metrics`.

## Ground, water and light (25 Dec 2026)
- **Ground pictures come from photographs or are built grain by grain** (`node tools/ground/build.mjs [names]`), 512 px, height in the alpha channel. Never cut one from a generated model's colour map: those are patchworks.
- **The colour of water is what is dissolved in it** (`util/wateroptics.js`, measured absorption; `tests/wateroptics.test.mjs`): no separate knob for fish or plants under water. Peat water and wood give the tannin.
- The lamp's shadow, falloff, caustics and bounce are in `render/lamp.js`; exposure and grading in `engine/gfx.js` `GRADE` with neutral tone mapping. Judge a change on blackwater, choco and highland, on both graphics paths.
- In a material, put a texture read that most pixels do not need in a branch, with `.grad`.

## Movement rule (owner, 6 Oct 2026)
- **No frog movement without a body movement.** A frog moves itself (position, heading, pitch, speed) only while a named body movement is playing, and that movement (1) poses the skeleton (bone rotations through the pose code: `strokeAngles`/`poseStroke`, `leapPose`, the step and climb gaits), (2) activates the muscles that make it (the belly states the muscle layer writes for that pose), and (3) produces its own root motion: thrust from the legs' drive, yaw from the legs' asymmetry plus the torso twist and the hands, never from the sim writing a heading or a position.
- No movement playing means the body is still. The only motion left is passive physics, each bounded and decaying: momentum fading with drag after the last drive, buoyancy and gravity, being carried by moving water or by what it sits on, an impulse from a collision. Anything else (sliding while posed, turning on the spot with the legs doing their normal stroke, setting off from rest before a kick) is a bug.
- **A close turn is led from the front (owner, 6 Oct 2026): the head orients first, the torso next, then the hands, the legs and the pelvis.** The head and trunk channels (`stroke.trunk`) start before the thrust and unwind as the body comes round; the yaw of the body itself comes from the legs.
- **Test movements in the Test Lab (owner, 6 Oct 2026):** `lab.html` (the live site's hidden lab, `src/lab/`): drive the animal to a point, along a path or onto the wall and watch it; headless probes (`tools/steps/`) give numbers, the Lab is where a movement is judged. Its Climb tab sends a climbing frog (the red-eyed tree frog, the reed frog) up the front or a side glass pane, or up an object of the arena (driftwood, roots, a stump, cork, a bamboo pole), by its own crawl and limbs; the readout gives the phase and how it ended, and `tools/steps/lab-climb.mjs` runs every pane and every object kind headless.
- Pads decide who climbs (owner, 6 Oct 2026): toads and the common and edible frogs have none and do not climb (`PADLESS` in `sim/animals.js`); the climbing frogs take the red-eyed tree frog as their base model and gait (`util/climb.js` `crawl` for the arboreal ones, `pulse` for the dart frogs).
- The sim asks for an intent (go there, turn, dive, climb); `sim/animals.js` never writes a frog's position, yaw or pitch directly. A new move is done when it has its skeleton keys, its muscle activation, root motion derived from them, the clip or anatomy source it was read from, and a test in `tests/bodyrule.test.mjs`. Known violations stay there as `todo` until fixed.

## Fish movement (25 Dec 2026)
- **A fish's tail beats because it moves through the water, and by how much.** `util/fishgait.js` turns the speed through the water (`a.vel`, never the ground speed: a fish holding in a current is swimming), the body length and the species' style into beat, sweep, glide and fins; `swim()` steps it, `draw()` and the bench only read it. Never give a fish a clock of its own again: all of them beat at the same 3.8 Hz that way, from a 2 cm tetra to a 12 cm chub, and at 1.6 Hz while hanging still.
- Its numbers are measured ones with their source in the file header; a new species gets a `STYLE` row there, guesses marked `est`. `tests/fishgait.test.mjs` holds every species to the Strouhal number, sweep and stride of real fish; `tools/steps/fish-gait.mjs` reads the same from a running tank.
- An escape is `util/fishstart.js` (C-bend, tail flip, glide), stepped by `Animals.fishEscape`; `scareFish` starts it. When a species is up is its `diel` field (`util/diel.js`), for fish and frogs alike: do not write a second day-night curve.
- A fish chooses only ways it can swim (`S.clear`, `S.low` in `sim/currentat.js`). After a change to fish steering run `tools/steps/set-fish.mjs` on finished tanks: a tank of bare ground hides the faults that roots bring out (`docs/FISH.md`).
- No clear coat under water (`swimFinish`): skin has nearly the water's refractive index, a varnished fish looks like painted plastic.

## Mouth rule (owner, 6 Oct 2026)
- **A mouth is built on a skull and a mandible**, schematic but with the real bones in their real places (the owner's plate of an amphibian skull is the reference), fitted inside the head, before it is cut into a model: the lip line is the tooth line (premaxilla and maxilla above, dentary below), the jaw hinge is the quadrate-articular joint (the jaw bone's pivot), the lower jaw is one rigid piece of bones, the roof of the mouth is the palate bones, the eyes sit in the orbits, and every bone and the cavity lie inside the skin. Plans per animal class, fit, Blender check and tests: `docs/SKELETON.md` "Skulls and mandibles", `tools/rig/skull.mjs`, `tools/blender/skull.py`, `tests/skull.test.mjs`. A new animal's mouth is not done until its skull JSON is fitted and verified.

## Realism gates (owner, 7 Oct 2026)
- Lesson from the European frog head and tongue: a night of symmetry, seam and texture polish, while the tongue went through the skull and the head had no measured targets. Every animal, head, mouth or movement passes these gates in order. **The gates are checks, not stops** (owner, 25 Dec 2026: rules that only make bottlenecks may be rewritten): pass each one yourself, keep its evidence (the table, the numbers, the picture), go on, and show the owner the finished result with that evidence once. Stop and ask only at gate 2 when the base is the wrong animal or a body has to come from the owner's model.
  1. **Targets.** A sourced table first: proportions against SVL for the species, and for a movement its range, speed, phases and what drives it. Mark guesses as guesses.
  2. **Base fit.** Is the base mesh the right animal (family, head shape)? If not, say so and let the owner decide. Do not warp one species into another silently.
  3. **Anatomy.** Measure the model against the table and compare it side by side with the owner's photos: numbers, not "looks better".
  4. **Movement.** Bones and muscles (Movement rule), ONE driven sequence (not free sliders that allow impossible poses), and a test that sweeps the full range frame by frame: no part inside tissue or through the skin, the length and volume caps kept. Then judge it in the Test Lab.
  5. **Polish last.** UVs, bakes, maps, symmetry polish and viewers come only after 1-4 pass. A watertight mesh, closed seams and correct channels are necessary, never proof of realism.
- Reports say what was checked AND what was not. "Done" or "verified" never rests on mesh-health checks alone.

## Land frog rule (owner, 8 Oct 2026)
- **A land frog's terrarium obeys its land/water ratio strictly, counting objects and plants as half dead space.** Every frog and toad has `land` (the share of the floor that is dry it wants) and `landTol` (0.1) in `sim/animals.js`. `World.usable()` measures the USABLE floor: a cell a piece of hardscape stands on or a plant covers counts 0.5 toward the land or water it sits on; share = usable land / (usable land + usable water). Outside the band the frog is stressed with the numbers in its status (`Sim.tankRules`) and the Animals tool and the generator refuse to put it there (`Animals.placement`), so a premade set must be tuned (`level`, `pool` knobs; `tools/steps/land-rule.mjs` measures, `land-tune.mjs` tunes) or it has no frogs. `docs/PREMADE_SETS.md` 6c.

## Hardware constraint (owner, 6 Oct 2026)
- One GPU or Blender job at a time (bakes, headless Chrome renders, tank probes). Work that uses no GPU does not wait for it: run the unit tests as four shards at once (`node --test --test-shard=1/4 tests/*.test.mjs` … `4/4`), edit and read meanwhile. Start no new heavy job above load 6 (`uptime`); every headless run gets a time limit, so a page that crashed cannot hold the machine. (A bake started beside a render batch took this 8 GB Mac to load 16 and the processes were SIGKILLed, exit 137.)

## Git and publishing
- "Push" means the live site too: GitHub Pages (https://pederotto.github.io/paludarium/) deploys `main` on every push (`.github/workflows/pages.yml`, which runs the unit tests and the build). Work happens on `arch/optimize`; after `npm run test:unit` passes, push the branch and then `git push origin arch/optimize:main`, which only succeeds as a fast-forward. Check the Actions run finishes.
- No secrets in the repo or the game (`docs/SECURITY.md`): the repo is public and the game ships to every browser. Keys live in `.env` (git-ignored) or GitHub Actions secrets, never under a `VITE_` name. `tools/check-secrets.mjs` runs as the pre-commit hook, in the unit tests and after every build; do not bypass it, fix what it finds. Commit with the repo's git identity (the GitHub noreply address in `.git/config`); never pass another `user.email`. The game is all rights reserved (`LICENSE`); third-party code or art needs a licence that allows that (MIT, Apache, CC0, CC-BY; not GPL or share-alike) and its notice in `CREDITS.md`.
- History is never rewritten on shared branches: no rebase, squash or "rebase and merge" of anything already pushed, no force push to `main`. Rewritten copies of the same commits (the old `restructure` branch went into PR #1 with new hashes) made git see every file as edited on both sides; joining them took a merge (fb897f2, 2026-10-02). If `git push origin arch/optimize:main` is refused as non-fast-forward, merge `origin/main` into `arch/optimize` first, never the other way round with a rewrite.
