// Species portraits for the Add menu, the Field Guide and Kids mode.
//
// They are baked ahead of time into public/assets/portraits/ (tools/bake-portraits.mjs), so the game shows a file. Only a
// species or plant without a file is rendered here, live, from the game's own models by a small second renderer with a
// transparent canvas (cached as a PNG data URL, one at a time): that costs a renderer, every plant model and the species'
// body and shaders, about a minute and freezes of seconds the first time the animal menu opened, so keep the files current.

import * as THREE from 'three/webgpu';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SPECIES, createSpeciesMesh, modelBuilder, poseModelBuilder } from '../sim/animals.js';
import { loadManifest } from '../render/creatures/glb.js';
import { packAnim } from '../render/creatures/instanced.js';
import { skeletonRig, poseStroke, ROW_FLOATS } from '../render/creatures/skeleton.js';
import { lungePose } from '../util/frogstrike.js';
import { HIND, FORE } from '../util/gait.js';
import { PLANTS, Plants } from '../sim/plants.js';
import { U } from '../render/uniforms.js';
import { setFoliageMRT } from '../render/shaders.js';

const SIZE = 320;
const VIEW = new THREE.Vector3(0.62, 0.34, 0.8).normalize();

const DIR = (import.meta.env?.BASE_URL ?? './') + 'assets/portraits/';
let baked = null;   // Promise<Set of '<kind>-<id>'>
function bakedSet() {
  return (baked ??= fetch(DIR + 'index.json').then((r) => (r.ok ? r.json() : [])).then((a) => new Set(a)).catch(() => new Set()));
}

export class Portraits {
  constructor({ live = false } = {}) {
    this.live = live;              // true: always render (the baking tool)
    this.cache = new Map();
    this.queue = Promise.resolve();
    this.ready = null;
  }

  async init() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const r = this.renderer = new THREE.WebGPURenderer({ canvas, alpha: true, antialias: true });
    r.setPixelRatio(1);
    r.setSize(SIZE, SIZE, false);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.setClearColor(0x000000, 0);
    await r.init();
    const scene = this.scene = new THREE.Scene();
    scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.55;
    const key = new THREE.DirectionalLight(0xfff4e6, 3.4); key.position.set(30, 60, 40); scene.add(key);
    const rim = new THREE.DirectionalLight(0x9cc8ff, 1.6); rim.position.set(-40, 20, -30); scene.add(rim);
    scene.add(new THREE.HemisphereLight(0xdfeeff, 0x30281c, 0.9));
    this.cam = new THREE.PerspectiveCamera(26, 1, 0.05, 900);
    this.plants = new Plants(scene);
    this.plants.shadowless = true;     // species built later (on first use) cast none either
    await this.plants.preload();
    await this.plants.preloadMore();
    this.plants.meshes && Object.values(this.plants.meshes).forEach((m) => { m.castShadow = false; });
  }

  get(kind, id) {
    const key = kind + ':' + id;
    if (this.cache.has(key)) return this.cache.get(key);
    if (!this.live) {
      const p = bakedSet().then((set) => (set.has(kind + '-' + id) ? DIR + kind + '-' + id + '.webp' : this.render(kind, id, key)));
      this.cache.set(key, p);
      return p;
    }
    return this.render(kind, id, key);
  }

  render(kind, id, key) {
    const p = this.queue.then(async () => {
      this.ready ??= this.init();
      await this.ready;
      return kind === 'animal' ? this.animal(id) : this.plant(id);
    }).catch((e) => { console.warn('portrait failed', key, e); return null; });
    this.queue = p.then(() => new Promise((r) => setTimeout(r, 30)));
    this.cache.set(key, p);
    return p;
  }

  frame(box, dir = VIEW, pad = 2.3) {
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    const ext = Math.max(s.x, s.y, s.z);
    this.cam.position.copy(c).addScaledVector(dir, ext * pad);
    this.cam.lookAt(c);
    this.cam.updateProjectionMatrix();
  }

  async shot() {
    U.waterLevel.value = -1000;
    // This renderer has no MRT, so foliage materials (built while the main view had one) must not write to it.
    this.scene.traverse((o) => { if (o.material?.userData?.foliage && o.material.mrtNode) setFoliageMRT(o.material, false); });
    await this.renderer.compileAsync?.(this.scene, this.cam);     // (a mesh made just now, e.g. a plant's flowers, is drawn too)
    this.renderer.render(this.scene, this.cam);
    await new Promise((r) => requestAnimationFrame(r));
    this.renderer.render(this.scene, this.cam);
    return this.renderer.domElement.toDataURL('image/png');
  }

  async animal(id) {
    if (!SPECIES[id]) return null;
    if (SPECIES[id].oneBody) { const url = await this.oneBody(id).catch(() => null); if (url) return url; }
    // The scanned, textured model when the species has one (as in the tank), else its procedural body.
    const model = await modelBuilder(id).catch(() => null);
    const lod = model ? model(this.scene, 2) : createSpeciesMesh(this.scene, id, { cap: 2 });
    lod.refine(true);
    lod.near2 = 1e12;
    lod.begin();
    lod.put(new THREE.Vector3(0, 300, 0), new THREE.Quaternion(), SPECIES[id].scale ?? 1, 0, 0, 0, 0, 0);
    lod.end();
    lod.lo.geometry.computeBoundingBox();
    const b = lod.lo.geometry.boundingBox.clone();
    const sc = SPECIES[id].scale ?? 1;      // (the mesh is drawn at the species' scale: a crayfish's claws were cut off at 1.5)
    b.min.multiplyScalar(sc); b.max.multiplyScalar(sc);
    b.translate(new THREE.Vector3(0, 300, 0));
    this.frame(b);
    const url = await this.shot();
    lod.dispose();
    return url;
  }

  // A one-body frog (sp.oneBody: the common frog) in its one body, sitting as in the tank (util/frogstrike.js lungePose at rest: the stance's tilt and lift, its
  // folded legs and planted hands), framed on its posed bones, each with its radius.
  async oneBody(id) {
    const sp = SPECIES[id], build = await poseModelBuilder(id, 'swim'), man = build && (await loadManifest())[`${id}.swim`];
    if (!build || !man?.skeleton || !sp.sit) return null;
    const lod = build(this.scene, 2);
    if (!lod.strokes) { lod.dispose(); return null; }
    lod.refine(true);
    lod.near2 = 1e12;
    const ls = lungePose(sp.sit, 0, 0, 0, HIND, FORE, {}), R = ls.root;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), R.pitch), at = new THREE.Vector3(R.off[0], R.off[1] + 300, R.off[2]);
    lod.begin();
    lod.put(at, q, 1, 0, 0, 0, packAnim(0, 0, 0, 0, 0, 1), 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, ls);
    lod.end();
    const rig = skeletonRig(man.skeleton, {}), row = new Float32Array(ROW_FLOATS), b = new THREE.Box3(), v = new THREE.Vector3();
    poseStroke(rig, ls, row);
    for (let i = 0; i < rig.n; i++) {
      const m = i * 12, r = Math.min(rig.B[i].r ?? 0.3, 1.0);
      if (/^tongue|^hyoid/.test(rig.B[i].name)) continue;
      for (const p of [rig.head[i], rig.tail[i]]) {
        v.set(row[m] * p[0] + row[m + 1] * p[1] + row[m + 2] * p[2] + row[m + 3], row[m + 4] * p[0] + row[m + 5] * p[1] + row[m + 6] * p[2] + row[m + 7], row[m + 8] * p[0] + row[m + 9] * p[1] + row[m + 10] * p[2] + row[m + 11]).applyQuaternion(q).add(at);
        b.expandByPoint(v.clone().addScalar(r)); b.expandByPoint(v.clone().subScalar(r));
      }
    }
    this.frame(b);
    const url = await this.shot();
    lod.dispose();
    return url;
  }

  async plant(id) {
    const sp = PLANTS[id];
    if (!sp) return null;
    const p = this.plants.add(id, new THREE.Vector3(0, 300, 0), { grown: 1, scale: 1, rot: 0.6 });
    if (!p) return null;
    // (orchids2) a flowering plant is drawn in full bloom: the random stage it was born with left about 40 % of the baked portraits without flowers
    if (sp.flower) p.bloom = { stage: 'open', t: 0.5, palette: 0, j: 0.5, k: 1, why: null };
    const box = new THREE.Box3(new THREE.Vector3(-8, 300, -8), new THREE.Vector3(8, 316, 8));
    const m = this.plants.meshes[this.plants.key(p)];
    // This renderer has no MRT, so foliage materials (which may have been built while the main view had one) must not write to it.
    m.geometry.computeBoundingBox();
    const bb = m.geometry.boundingBox.clone();
    const s = p.scale * (0.3 + 0.7 * p.grown) * (sp.modelSize ?? 1);
    bb.min.multiplyScalar(s); bb.max.multiplyScalar(s);
    bb.translate(new THREE.Vector3(0, 300, 0));
    // A flowering plant's heads stand above its leaves: frame them too.
    if (sp.flower?.build) {
      this.plants.drawFlowers(id);
      const fg = this.plants.flowerSrc[id];
      if (fg) {
        fg.computeBoundingSphere();
        const R = fg.boundingSphere.center.length() + fg.boundingSphere.radius;
        for (const h of this.plants.headsOf(p)) {
          const c = h.local.clone().multiplyScalar(s).applyQuaternion(p._q).add(p.pos);
          bb.expandByPoint(c.clone().addScalar(R * s * h.s)).expandByPoint(c.clone().addScalar(-R * s * h.s));
        }
      }
    }
    void box;
    this.frame(bb, new THREE.Vector3(0.35, 0.28, 0.9).normalize(), 2.1);
    const url = await this.shot();
    this.plants.remove(p);
    return url;
  }
}
