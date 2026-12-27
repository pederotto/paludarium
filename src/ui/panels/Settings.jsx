import { useState } from 'preact/hooks';
import { S, closeModal } from '../store.js';
import { Sheet } from './Sheet.jsx';
import { ctx } from '../../app/ctx.js';
import { QUALITY } from '../../engine/gfx.js';
import { DISPLAY, toggleFullscreen, toggleZen, fullscreenSupported, isStandalone } from '../fullscreen.js';
import { MODES } from '../../app/modes.js';
import { setMode } from '../../app/modes-runtime.js';
import { saveSmart } from '../store.js';
import '../explorer.css';

// How this tank is played. Switch at any time; the choice is saved with the game.
function ModePicker() {
  const cur = S.kids.value ? 'kids' : S.mode.value;
  const smart = S.smart.value;
  return (
    <>
      <div class="h3">How you play this tank</div>
      <div class="modelist">
        {['kids', 'explorer', 'naturalist'].map((id) => (
          <button key={id} class={cur === id ? 'on' : ''} disabled={id === 'kids'} title={id === 'kids' ? 'Open the Kids corner from the title screen' : ''} onClick={() => setMode(id)}>
            <b>{MODES[id].name}{id === 'kids' ? ' (from the title screen)' : ''}</b><span>{MODES[id].blurb}</span>
          </button>
        ))}
      </div>
      {cur === 'naturalist' ? <div class="row" style={{ gap: 8 }}><button class={'chip' + (smart ? ' on' : '')} onClick={() => { S.smart.value = !smart; saveSmart(!smart); ctx.tools?.setButtons?.(); }}>Smart place {smart ? 'on' : 'off'}</button><span class="note" style={{ margin: 0 }}>One tap places, orients and spaces things for you.</span></div> : null}
    </>
  );
}

function Sound() {
  const a = ctx.audio;
  const [, bump] = useState(0);
  if (!a) return null;
  return (
    <div class="row" style={{ gap: 10 }}>
      <button class={'chip' + (a.on ? ' on' : '')} onClick={() => { a.setOn(!a.on); bump((n) => n + 1); }}>{a.on ? 'On' : 'Off'}</button>
      <input type="range" min="0" max="1" step="0.05" value={a.volume} disabled={!a.on} onInput={(e) => { a.setVolume(+e.currentTarget.value); bump((n) => n + 1); }} />
    </div>
  );
}

// Simulation realism: erosion on or off and its strength (the water carries soil, banks slump).
function Realism() {
  const w = ctx.game?.world?.water;
  const [v, setV] = useState(w?.erosion?.strength ?? 1);
  if (!w?.erosion) return null;
  if (S.mode.value === 'explorer' && !S.kids.value) return <><div class="h3" style={{ marginTop: 14 }}>Simulation realism</div><p class="note">Explorer keeps erosion at half strength, slumping gentle, and looks after the pump and water level. Switch to Naturalist for every setting.</p></>;
  const set = (x) => { w.setErosion(x); setV(x); };
  return (
    <>
      <div class="h3" style={{ marginTop: 14 }}>Simulation realism</div>
      <div class="row" style={{ gap: 8 }}>
        <button class={'chip' + (v > 0 ? ' on' : '')} onClick={() => set(v > 0 ? 0 : 1)}>Erosion {v > 0 ? 'on' : 'off'}</button>
        <div class="seg">
          {[0.5, 1, 2].map((x) => <button key={x} class={v === x ? 'on' : ''} onClick={() => set(x)}>{x}×</button>)}
        </div>
      </div>
      <p class="note">Moving water carries soil and sand off the ground and drops it where it slows, so streams cut, ponds silt up and deltas grow, and steep unsupported banks slump. Rocks set into the ground, plant roots and stone hold the soil. Strength sets how fast it happens.</p>
    </>
  );
}

const KEYS = [['1 to 0', 'Pick a tool'], ['W A S D, Q E, Z X', 'Move the camera'], ['F', 'Fly to what is selected'], ['Space', 'Pause'], ['L', 'Next lens'], ['V', 'See the hidden build'], ['H', 'Hide the panels'], ['Ctrl Z', 'Undo'], ['Shift F', 'Full screen'], ['Shift Z', 'Zen, no interface'], ['Esc', 'Back']];

export function Settings() {
  const g = ctx.game;
  const q = S.quality.value, auto = S.gfxAuto.value, cap = S.fpsCap.value;
  return (
    <Sheet title="Settings" icon="settings">
      <div class="two">
        <div>
          <div class="h3">Graphics quality</div>
          <div class="seg">
            <button class={auto ? 'on' : ''} onClick={() => { g.gfx.setAuto(true); S.gfxAuto.value = true; S.quality.value = g.gfx.quality; }}>Auto</button>
            {Object.entries(QUALITY).map(([id, v]) => (
              <button key={id} class={!auto && q === id ? 'on' : ''} onClick={() => { g.gfx.setQuality(id, g.scene, g.camera); S.quality.value = id; S.gfxAuto.value = false; }}>{v.label}</button>
            ))}
          </div>
          <p class="note">Auto picks what this computer can show smoothly (now {QUALITY[q].label}). Ultra is the sharpest and needs a strong graphics card; Balanced and Low are for laptops and older machines.</p>
          <div class="h3" style={{ marginTop: 14 }}>Frame rate limit</div>
          <div class="seg">
            {[[30, '30'], [60, '60'], [240, 'None']].map(([n, label]) => <button key={n} class={cap === n ? 'on' : ''} onClick={() => { g.gfx.setCap(n); S.fpsCap.value = n; }}>{label}</button>)}
          </div>
          <p class="note">A limit leaves the graphics card some rest, so a weak computer stays usable and runs cooler. 60 suits most screens; try 30 on an old or very hot machine.</p>
          <div class="h3" style={{ marginTop: 14 }}>Display</div>
          <div class="row" style={{ gap: 8 }}>
            <button class={'chip' + (DISPLAY.value.fs ? ' on' : '')} onClick={() => { closeModal(); toggleFullscreen(); }}>{DISPLAY.value.fs && !isStandalone() ? 'Leave full screen' : 'Full screen'}</button>
            <button class="chip" onClick={() => { closeModal(); toggleZen(); }}>Zen (hide interface)</button>
          </div>
          <p class="note">{fullscreenSupported() ? 'Esc brings the interface back.' : ' This browser cannot go full screen: on an iPhone or iPad use Share, then Add to Home Screen, and open the game from there.'}</p>
          <div class="h3" style={{ marginTop: 14 }}>Keys</div>
          <dl class="keys">{KEYS.map(([k, t]) => <div key={k}><dt>{k}</dt><dd>{t}</dd></div>)}</dl>
          <div class="kv" style={{ marginTop: 14 }}>
            <dt>Renderer</dt><dd>{S.backend.value}</dd>
            <dt>Frame rate</dt><dd>{S.fps.value} fps ({g.gfx.stats.frameMs} ms)</dd>
            <dt>Pixel ratio</dt><dd>{g.renderer.getPixelRatio().toFixed(2)}</dd>
            <dt>Frame limit</dt><dd>{cap >= 240 ? 'none' : cap + ' fps'}</dd>
          </div>
        </div>
        <div>
          <div class="h3">Sound</div>
          <Sound />
          <div style={{ marginTop: 14 }}><ModePicker /></div>
          <Realism />
        </div>
      </div>
    </Sheet>
  );
}
