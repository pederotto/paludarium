import { useState, useEffect } from 'preact/hooks';
import { Icon } from './icons.jsx';
import { S, openModal } from './store.js';
import { ctx } from '../app/ctx.js';
import { TANKS, TANK_ORDER } from '../content/tanks.js';
import { loadPresets } from '../app/lazy-gen.js';
import { KidsWorlds } from './kids/KidsWorlds.jsx';
import { MODES } from '../app/modes.js';
import { setMode } from '../app/modes-runtime.js';
import { TankLineup, sizeText } from './TankScale.jsx';
import './explorer.css';

export function Title() {
  const [view, setView] = useState('menu');
  return (
    <div class="title">
      {view === 'menu' ? <Menu go={setView} /> : view === 'kids' ? null : <Generated back={() => setView('menu')} />}
      {view === 'kids' ? <KidsWorlds back={() => setView('menu')} /> : null}
      <div class="foot">
        <span>Version {__APP_VERSION__}</span><span>·</span>
        <a href={`${import.meta.env.BASE_URL}credits.txt`} target="_blank" rel="noopener" style={{ color: 'inherit' }}>Credits and licences</a>
      </div>
    </div>
  );
}

// How the next tank plays (remembered; Settings has it too): one line, so the first screen asks one question, not four.
function Realism() {
  const cur = S.mode.value === 'kids' ? 'explorer' : S.mode.value, m = MODES[cur];
  return (
    <div class="realism">
      <div class="seg" role="radiogroup" aria-label="How realistic?">
        {['explorer', 'naturalist'].map((id) => <button key={id} role="radio" aria-checked={id === cur} class={id === cur ? 'on' : ''} onClick={() => setMode(id, { quiet: true })}>{MODES[id].name}</button>)}
      </div>
      <p>{m.blurb}</p>
    </div>
  );
}

const Entry = ({ icon, title, sub, primary, onClick }) => (
  <button class={'btn entry' + (primary ? ' primary' : '')} onClick={onClick}><Icon name={icon} size={20} /><span><b>{title}</b><small>{sub}</small></span></button>
);

function Menu({ go }) {
  const meta = ctx.meta;
  const start = ctx.start;
  return (
    <div class="box">
      <h1 class="serif">Paludarium</h1>
      <p class="tag-line">Build a living world of moss, stone and water. Then keep it alive.</p>
      <div class="menu">
        {meta ? <Entry primary icon="play" title="Continue" sub={`${meta.name}, day ${meta.day}`} onClick={() => start.continue()} /> : null}
        <Entry primary={!meta} icon="sprout" title="New career" sub="Start with a jar of moss, work up to a rainforest" onClick={() => start.career()} />
        <Entry icon="waterfall" title="Ready-made worlds" sub="Real places, planted and stocked for you" onClick={() => go('gen')} />
        <Entry icon="mountain" title="Sandbox" sub="The starter paludarium, with everything unlocked" onClick={() => start.sandbox('starter')} />
        <div class="more">
          <button class="btn ghost sm" onClick={() => start.sandbox('empty')}><Icon name="grid" size={14} />Empty tank</button>
          <button class="btn ghost sm" onClick={() => go('kids')}><Icon name="smile" size={14} />Kids' corner</button>
          <button class="btn ghost sm" onClick={() => openModal('settings')}><Icon name="settings" size={14} />Settings</button>
        </div>
      </div>
      <Realism />
    </div>
  );
}

// Pre-formed, procedurally generated terrariums: pick a size and a style, or roll the dice.
function Generated({ back }) {
  const [presets, setPresets] = useState(null);
  const [tier, setTier] = useState('standard');
  const [seeds, setSeeds] = useState({});
  useEffect(() => { loadPresets().then(setPresets).catch(() => setPresets([])); }, []);
  // The tank behind the menu becomes the size picked, standing in the room at its real size (Game.previewTank); leaving
  // brings the starter tank back. A short wait, so clicking along the row builds only the size you stop at.
  useEffect(() => { const t = setTimeout(() => ctx.game?.previewTank?.(tier), 260); return () => clearTimeout(t); }, [tier]);
  useEffect(() => () => { ctx.game?.previewTank?.('standard'); }, []);
  const seed = (id) => seeds[id] ?? 1000 + ([...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 9000);
  const list = (presets ?? []).filter((p) => !p.tiers || p.tiers.includes(tier));
  const surprise = () => { const p = list[(Math.random() * list.length) | 0]; if (p) ctx.start.preset(p.id, (Math.random() * 99999) | 0, tier); };
  return (
    <div class="box" style={{ maxWidth: 640 }}>
      <button class="btn ghost sm" onClick={back}><Icon name="chevronL" size={14} /> Back</button>
      <h1 class="serif" style={{ fontSize: 'clamp(30px, 4.5vw, 46px)', marginTop: 8 }}>Ready-made worlds</h1>
      <p class="tag-line" style={{ marginTop: 8 }}>Each one is built after a real place, planted, stocked and left running. The dice give you another version of it.</p>
      <div class="seg tiers">{TANK_ORDER.map((t) => <button key={t} class={tier === t ? 'on' : ''} onClick={() => setTier(t)}>{TANKS[t].name.split(' ')[0]}</button>)}</div>
      <TankLineup pick={tier} onPick={setTier} />
      <p class="tank-size"><b>{TANKS[tier].name}</b> · {sizeText(TANKS[tier])}{TANKS[tier].closed ? ' · sealed' : ''} <span class="key">· the bar is 30 cm</span></p>
      {presets === null ? <p class="note">Loading…</p> : !presets.length ? <p class="note">The generator is not available in this build.</p> : (
        <div class="cols" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', maxHeight: '46vh', overflowY: 'auto', alignContent: 'start', gridAutoRows: 'max-content' }}>
          {list.map((p) => (
            <div key={p.id} class="tile glass" style={{ cursor: 'pointer' }} onClick={() => ctx.start.preset(p.id, seed(p.id), tier)}>
              <h4>{p.name}</h4><p>{p.blurb}</p>
              <div class="foot"><span class="tag">seed {seed(p.id)}</span>
                <button class="btn sm ghost" title="New seed" onClick={(e) => { e.stopPropagation(); setSeeds({ ...seeds, [p.id]: (Math.random() * 99999) | 0 }); }}><Icon name="swap" size={13} /></button></div>
            </div>
          ))}
        </div>
      )}
      <div style={{ marginTop: 12, display: 'flex', gap: 8 }}><button class="btn primary" onClick={surprise} disabled={!list.length}><Icon name="wand" size={16} /> Surprise me</button></div>
    </div>
  );
}
