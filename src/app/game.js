// The game shell: owns the renderer, the camera, the scene and the current
// tank, and runs the frame loop. A tank is a Stage (glass, lights, cabinet),
// a World (ground, water, plants, animals, simulation), WaterFX and Mist;
// loadTank() throws the old ones away and builds new ones for any size.

import * as THREE from 'three/webgpu';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Gfx, QUALITY } from '../engine/gfx.js';
import { Stage } from '../engine/stage.js';
import { CameraRig } from '../engine/camera.js';
import { Emitter } from '../engine/emitter.js';
import { configureTank, TANK, SPEEDS, MINUTES_PER_SECOND } from '../sim/tank.js';
import { TANKS, setCustomTank } from '../content/tanks.js';
import { World } from '../sim/world.js';
import { PIECES } from '../sim/decor.js';
import { PLANTS } from '../sim/plants.js';
import { WaterFX, FX } from '../render/waterfx.js';
import { Mist } from '../render/mist.js';
import { U } from '../render/uniforms.js';
import { Lens } from '../render/lens.js';
import { updateAirflow } from '../render/airflow.js';
import { Plumbing } from '../render/plumbing.js';
import { MossView } from '../render/moss.js';
import { Jets } from '../render/jet.js';
import { GlassMirror } from '../render/glassmirror.js';
import { WallEdge } from '../render/walledge.js';
import { SoilSide } from '../render/soilside.js';
import { ViewLayers } from '../render/layers.js';
import { S } from '../ui/store.js';
import { loadGenerator } from './lazy-gen.js';

// What the 'starter' layout of the standard tank is: the tank behind the title menu and the sandbox's first one (presets.js rainfalls).
export const HERO = { preset: 'rainfalls', seed: 4, tier: 'standard' };

// Daylight outside the room's window by the tank's clock: it comes from about six to eight and goes from five to seven in the evening.
const ramp = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const outside = (minute) => { const h = (minute % 1440) / 60; return ramp(6, 8.5, h) * (1 - ramp(16.5, 19, h)); };

export class Game {
  constructor(host, params = new URLSearchParams(location.search)) {
    this.host = host;
    this.params = params;
    this.events = new Emitter();
    this.speed = 1;                // index into SPEEDS
    this.lapse = 0;                // time-lapse: game minutes per real second, overrides the speed buttons
    this.frozen = false;           // paused by a menu, independent of the speed buttons
    this.rateOverride = null;      // the test lab (src/lab) runs animals at any rate, e.g. 0.25x; null in the game
    this.world = null;
    this.stage = null;
    this.tankId = null;
    this.showcase = false;         // the tank on screen is the title screen's, which nobody has touched
    this.frameHooks = [];          // (dt) callbacks run each frame after the simulation
    this.tickHooks = [];           // (dt) callbacks at ~4 Hz
    this._tickT = 0;
    this.slack = 1.2;              // ms of a frame that background work (erosion) may use
  }

  async boot() {
    const gfx = this.gfx = new Gfx(this.host, this.params);
    await gfx.init();
    this.renderer = gfx.renderer;
    const scene = this.scene = new THREE.Scene();
    // A dark room, so the lit tank is the only bright thing.
    scene.background = new THREE.Color(0x050607);
    try {
      const pm = new THREE.PMREMGenerator(this.renderer);
      scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environmentIntensity = 0.15;
    } catch (e) { console.warn('No environment map', e); }
    this.rig = new CameraRig(this.renderer, gfx.aspect);
    this.camera = this.rig.camera;
    this.controls = this.rig.controls;
    this.rig.collideWith(() => this.world);
    // Surface, X-ray or Bottom layer (render/layers.js); every new tank gets the current one.
    this.layers = new ViewLayers(this);
    this.events.on('tank', () => this.layers.apply());
    window.addEventListener('resize', () => this.resize());
    return this;
  }

  resize() {
    const [w, h] = this.gfx.resize();
    this.rig.size = { w, h };
    this.rig.resize(w / h);
    this.stage?.fitScreen(w / h);
    this.events.emit('resize', w, h);
  }

  // The room around the tank (furniture, floor, wall): shown on the title screen, hidden in play, where the camera stays with
  // the tank. The camera frames the room at a physical scale and the tank alone to fill the view (CameraRig.room).
  // The free camera's limits depend on the room (its framing stands much further back from a small tank), so they follow it.
  setRoom(on) { this.room = on; this.rig.room = on; this.stage?.setRoom(on); if (!this.rig.zone) this.rig.freeLimits(); }

  // One build at a time: a build waits for the world's setup, and a second one started meanwhile (a game started while the
  // title screen's size picker is building its preview) would tear down a half-built world. Any build but a preview also
  // cancels a preview still waiting (previewTank).
  async loadTank(id, opts = {}) {
    if (!opts.preview) this._want = null;
    const before = this._loading;
    let done;
    this._loading = new Promise((r) => { done = r; });
    try { await before; return await this.buildTank(id, opts); } finally { done(); }
  }

  // The title screen's size picker shows the size you pick in the room, at its real size among the furniture, a mug and
  // a light switch: the title tank becomes an empty tank of that size (the standard tank keeps its starter layout). Only
  // the latest pick is built, and starting a game in that size reuses it (restartTank), so the build is paid for once.
  // A portrait screen frames the tank alone (CameraRig.physical), so there it would only cost a build: it keeps the size
  // drawings of the picker.
  async previewTank(id) {
    if (S.screen.value !== 'title' || !TANKS[id] || (id !== 'standard' && !this.rig.physical())) return;
    this._want = id;
    await this._loading;
    if (this._want !== id || this.tankId === id) return;
    await this.loadTank(id, { layout: id === 'standard' ? 'starter' : 'empty', showcase: true, preview: true });
    if (this._want !== id || S.screen.value !== 'title') return;
    this.rig.startOrbit(0.04, 0.12);
    this.rig.view('hero', false);
    this.background();
  }

  // The scanned rocks, logs and plants the title's tank does not use (PIECES and PLANTS `lazy`, 28 MB). background(): all of them, one at a time, once the title or a
  // tank is up. need(): at once, those a tank about to be built uses: { pieces, plants } as lists, or everything when it is not said (a generated tank says its recipe's,
  // a saved one what it holds). They used to start with the title's own files and share the line with them, and every game waited for all of them.
  background() { const W = this.world; if (W) Promise.all([W.decor.preloadMore(), W.plants.preloadMore()]).catch(() => {}); }
  async need({ pieces = Object.keys(PIECES), plants = Object.keys(PLANTS) } = {}) {
    const W = this.world; if (!W) return;
    await W.decor.fetchMissing(); await W.plants.fetchMissing();
    await Promise.all([W.decor.need(pieces), W.plants.need(plants)]);
  }

  // Builds a tank of the given kind and fills it. `layout`: 'empty', 'starter'
  // (only the standard tank has one); `save`: a saved world object to load instead. `showcase`: it is the title
  // screen's tank (see restartTank).
  async buildTank(id, { layout = 'empty', save = null, showcase = false, needs = save ? { pieces: (save.pieces ?? []).map((p) => p.t), plants: (save.plants ?? []).map((p) => p.id) } : undefined } = {}) {
    const same = TANKS[id] ?? TANKS.standard;
    const hero = !save && layout === 'starter' && same.id === 'standard' ? await loadGenerator() : null;
    // A tank is built once the models it holds are in (a saved one's own, a preset's). (The title tank itself never waits for the lazy ones.)
    if (!showcase && this.world) { await this.need(needs); }
    if (this.world && this.showcase && this.tankId === same.id && same.id !== 'custom') return this.restartTank(same, hero, save);
    this.unloadTank();
    // A saved custom tank brings its own size along (app/saves.js), whatever size was built last.
    const sz = save?.tank;
    if (id === 'custom' && sz?.w && sz.d && sz.h) setCustomTank(sz.w, sz.d, sz.h, { remember: false });
    const spec = TANKS[id] ?? TANKS.standard;
    configureTank(spec);
    this.tankId = spec.id;
    this.stage = new Stage(this.scene);
    this.stage.fitScreen(this.camera.aspect);
    this.stage.setRoom(this.room ?? true);
    this.rig.room = this.room ?? true;
    this.worldRoot = new THREE.Group();
    this.worldRoot.name = 'world';
    this.scene.add(this.worldRoot);
    const world = this.world = new World(this.worldRoot);
    window.paludarium = world;
    await world.init();
    if (!showcase) await this.need(needs);
    this.fx = new WaterFX(this.renderer, world);
    world.fx = this.fx;
    world.sound = (name, pos, v) => this.events.emit('sound', name, pos, v);
    world.water.fx = this.fx;
    this.mist = new Mist(this.worldRoot, world);
    world.mist = this.mist;
    // The pump circuit made visible (render/plumbing.js); hidden in photo mode and Kids mode.
    world.plumbing = new Plumbing(this.worldRoot, world);
    world.plumbing.hidden = () => this.gfx.photo || S.kids.value;
    // Spray and bubbles where water leaves a nozzle or lands in a pool (render/jet.js).
    world.jets = new Jets(this.worldRoot, world);
    // Leafy moss shoots near the lens (render/moss.js).
    world.mossView = new MossView(this.worldRoot, world);
    // The build below the ground, seen through the glass (render/soilside.js).
    world.soilSide = new SoilSide(this.worldRoot, world);
    // The side glass mirroring the inside of the tank (render/glassmirror.js); sharp, with one more screen copy, on High and Ultra only.
    world.glassMirror = new GlassMirror(this.worldRoot, world);
    world.wallEdge = new WallEdge(this.worldRoot, world);
    world.glassMirror.allowed = () => this.gfx.quality === 'high' || this.gfx.quality === 'ultra';
    world.stage = this.stage;
    world.animals.camera = this.camera;
    this.lens = new Lens(this.worldRoot, world);
    world.lens = this.lens;
    FX.lightDir.value.copy(this.stage.lightDir);
    if (save) world.load(save);
    else { world.empty(); hero?.generateTerrarium(world, HERO); }
    this.rig.fit();
    this.gfx.build(this.scene, this.camera);
    this.stage.setLid(world.env.lid);
    // Opt-in (?precompile): builds the shaders before the first frame instead of inside it. Measured no faster, see gfx.compile.
    if (this.gfx.params.has('precompile')) await this.gfx.compile();
    this.gfx.governor?.warm(240);   // the first frames of a tank compile its shaders
    this.showcase = showcase;
    this.events.emit('tank', world, spec);
    return world;
  }

  // The title screen's tank is built behind the menu; when the player starts a game with the same kind of tank, it is
  // reset and reused instead of thrown away and rebuilt. Building a world is mostly building shaders (a second and a half
  // on a fast machine, several times that on a slow one), and all of them are still compiled; a reset takes a tenth of a
  // second. Nobody has touched the showcase tank, so it holds nothing a new world would not.
  restartTank(spec, hero, save) {
    const world = this.world;
    this.events.emit('unload', world);
    world.restart('empty', save);
    if (!save) hero?.generateTerrarium(world, HERO);
    this.gfx.governor?.warm(120);
    this.showcase = false;
    this.stage.setLid(world.env.lid);
    this.events.emit('tank', world, spec);
    return world;
  }

  unloadTank() {
    if (!this.world) return;
    this.events.emit('unload', this.world);
    this.world.animals?.release();       // (the rows its skinned bodies hold in the shared bone texture)
    this.fx?.dispose();
    this.stage?.dispose();
    const kill = (o) => {
      // Sprites all share one geometry, and creature meshes share attribute buffers with a cache: leave those alone.
      if (o.userData?.keepGeometry || o.isSprite) { (Array.isArray(o.material) ? o.material : o.material ? [o.material] : []).forEach((m) => m.dispose?.()); return; }
      o.geometry?.dispose?.();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of mats) m.dispose?.();
    };
    this.worldRoot.traverse(kill);
    // After the traverse, which frees the lens's meshes with the rest: its signal effects would otherwise keep the old world
    // alive (render/lens.js).
    this.lens?.dispose();
    this.worldRoot.removeFromParent();
    this.world = null;
  }

  // Photo mode adds depth of field to the post pipeline.
  setPhoto(on) {
    if (this.gfx.photo === on) return;
    this.gfx.photo = on;
    if (this.scene && this.camera) this.gfx.build(this.scene, this.camera);
  }

  // Resolves once everything on screen has its shaders (engine/compiler.js). Loading screens wait for this, so the tank
  // appears whole; meanwhile the page keeps running and shaders build faster than during play.
  async settle(timeout = 3000) {
    const c = this.gfx.compiler;
    c.budget = 40;
    try { return await c.settled(timeout); } finally { c.budget = 8; }
  }

  // The simulated speed multiplier right now (0 while paused).
  get rate() { return this.frozen ? 0 : this.rateOverride ?? (this.lapse || SPEEDS[this.speed]); }
  setSpeed(i) { this.speed = Math.max(0, Math.min(SPEEDS.length - 1, i)); this.events.emit('speed', this.speed); }

  // The frame loop, at most gfx.maxFps frames a second however fast the display refreshes (a 120 Hz screen would otherwise
  // get twice the GPU work for a picture that gains nothing, and a GPU kept busy all the time starves the rest of the
  // desktop). `due` is when the next frame is wanted; frames that come early are skipped.
  start() {
    let last = performance.now(), due = last;
    this.renderer.setAnimationLoop(() => {
      const now = performance.now();
      if (now < due - 1.5) return;
      const step = 1000 / this.gfx.maxFps;
      due = Math.max(due + step, now - step * 0.5);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      this.frame(dt);
    });
  }

  frame(dt) {
    const t0 = performance.now();
    const W = this.world;
    // Background work gets a slice of a frame that has room, and next to nothing after a slow one.
    this.slack = dt > 0.024 ? 0.3 : 1.2;
    if (W) {
      const speed = this.rate;
      if (this.lapse) {
        // Time-lapse: animals keep moving between the sim steps, as at 20x, so they still find food and comfort.
        for (let m = dt * speed * MINUTES_PER_SECOND; m > 0; m -= 10) { const d = Math.min(10, m); W.sim.step(d); for (let k = 0; k < 5; k++) W.animals.move(0.1 * d / 10); }
      } else {
        W.sim.step(dt * speed * MINUTES_PER_SECOND);
        W.animals.move(dt * Math.min(speed, 4));
      }
      W.water.animate(dt, speed, this.slack);
      this.mist.update(dt);
      updateAirflow(W, speed, dt);   // plant sway follows the real air and water movement
      W.plumbing?.update(dt);
      W.jets?.update(dt);
      W.soilSide?.update(dt);
      W.glassMirror?.update(dt);
      W.wallEdge?.update();
      for (const f of this.frameHooks) f(dt);
      this.fx.step();
      this.lens?.update(dt);
      this.layers.update(dt);
      const E = W.env, light = Math.max(E.bright(), this.lapse ? 0.34 : 0);   // a time-lapse keeps nights readable
      U.daylight.value = Math.min(1, light);
      this.stage.setDaylight(light, E.lampWarmth, E.moonlight);
      this.stage.backdrop.set(light, this.room ? 0 : outside(E.minute));
    }
    this.rig.update(dt);
    this.world?.mossView?.update(this.camera);
    // In play, a camera above the tank looks in from the top: the lid and the LED bar would fill the view (the light stays).
    this.stage?.seenFrom(this.camera.position.y);
    this.stage?.setOverhead(this.room === false && this.camera.position.y > TANK.h + 1);
    // The governor looks at the frames before this one is drawn, so a change of resolution is drawn in the same frame and the
    // canvas is never presented blank. A time-lapse makes frames slow for reasons that are not the GPU: not measured.
    const lapse = !!this.lapse;
    if (this._wasLapse && !lapse) this.gfx.governor?.warm(120);
    this._wasLapse = lapse;
    this.gfx.measuring = !lapse;
    this.gfx.compiler.beginFrame();
    this.gfx.frame(dt);
    this.gfx.render();
    this.gfx.cpuMs = performance.now() - t0;   // the governor's hint that the main thread, not the GPU, is the bottleneck
    this._tickT += dt;
    if (this._tickT > 0.25) {
      const step = this._tickT;
      this._tickT = 0;
      for (const f of this.tickHooks) f(step);
    }
  }
}

export { QUALITY, TANK };
