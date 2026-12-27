// What makes a sound: the player's own acts (a rock set down, a plant, digging, pouring, a button), the game's news (a toast's kind) and
// the animals (Game 'sound' events from the simulation: a hop's landing, a frog going into the water). The sounds themselves: engine/sfx.js.
import * as THREE from 'three/webgpu';
import { effect } from '@preact/signals';
import { S } from '../ui/store.js';
import { SPECIES } from '../sim/animals.js';
import { TANK } from '../sim/tank.js';

const WOOD = /log|wood|root|stump|branch|cork|bamboo|vine/i, WATERY = new Set(['water', 'pour']);

export function bindSounds(game, audio) {
  const cam = () => game.camera, p = new THREE.Vector3();
  // Panned by where it is on the screen; a frog seen from across the room is quieter than one in front of the lens.
  audio.where = (pos) => {
    const c = cam(); if (!c) return null;
    const near = c.position.distanceTo(pos); p.copy(pos).project(c);
    return { pan: Math.max(-1, Math.min(1, p.x)) * 0.7, gain: Math.min(1, Math.max(0.18, 0.9 * TANK.w / (TANK.w * 0.35 + near))) };
  };
  audio.whereIs = (id) => { const L = game.world?.animals.by[id]; return L?.length ? L[(Math.random() * L.length) | 0].pos : null; };

  let px = 0;
  const pointer = (e) => { px = e.clientX / innerWidth * 2 - 1; };
  const here = () => { const c = cam(); return c ? p.set(px, 0, 0.5).unproject(c).sub(c.position).normalize().multiplyScalar(TANK.w).add(c.position).clone() : null; };
  addEventListener('pointermove', pointer, { passive: true });
  addEventListener('pointerdown', (e) => { pointer(e); if (e.target.closest?.('button, [role=button], a, select, input[type=checkbox]')) audio.play('tick'); }, true);

  game.events.on('placed', (kind, id) => {
    if (kind === 'piece') audio.play(WOOD.test(id) ? 'wood' : 'rock', here());
    else if (kind === 'plant') audio.play('leaf', here());
    else if (kind === 'animal') { const sp = SPECIES[id]; audio.play(sp?.group === 'Fish' || sp?.where === 'water' ? 'splash' : 'pat', here(), 0.5); }
  });
  game.events.on('stroke', (tool) => audio.play(WATERY.has(tool) ? 'pour' : tool === 'plant' ? 'leaf' : 'dig', here(), 0.8));
  game.events.on('sound', (name, pos, v) => { if (S.screen.value === 'play' && !S.modal.value) audio.play(name, pos, v); });

  let seen = 0;
  effect(() => {
    const t = S.toasts.value.at(-1); if (!t || t.id === seen) return; seen = t.id;
    if (t.kind === 'bad') audio.play('no'); else if (t.kind === 'gold') audio.play('gold'); else if (t.kind === 'good') audio.play(/^Sold/.test(t.text) ? 'sold' : 'good');
  });
}
