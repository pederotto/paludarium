// The end of the career's story (content/commissions.js opening-night). The tank stays in the middle: the text stands beside it, low and quiet.
import { ctx } from '../../app/ctx.js';
import { S, closeModal } from '../store.js';
import { Icon } from '../icons.jsx';

export function Finale() {
  const c = ctx.career, s = c?.stats ?? {}, W = ctx.game.world;
  const alive = Object.values(W.animals.by).flat().filter((a) => a.sp !== 'eggs').length;
  const one = (n, many, single) => [n, n === 1 ? single : many];
  const facts = [
    one(c?.day ?? 1, 'days kept', 'day kept'), one(s.commissionsDone ?? 0, 'commissions', 'commission'), one(s.tanksBuilt || 1, 'tanks built', 'tank built'), one(s.plantsPlaced ?? 0, 'plants planted', 'plant planted'),
    [(s.births ?? 0) + (s.metamorphs ?? 0), 'born here'], [alive, 'alive in this one tonight'],
  ];
  return (
    <div class="finale">
      <div class="finale-in">
        <h1 class="serif">Opening Night</h1>
        <p>The lights in the hall go down until the only one left is yours. People stop talking when they reach the glass. A child finds the first animal before anybody else does, as children do.</p>
        <p>Mira puts a jar down next to you: a little soil, a little moss, a fogged lid. "It never needed you, you know," she says. "You kept it anyway. That is the whole job."</p>
        <dl>{facts.map(([n, t]) => <div key={t}><dt>{n}</dt><dd>{t}</dd></div>)}</dl>
        <div class="btn-row">
          <button class="btn primary" onClick={() => { closeModal(); S.photo.value = true; }}><Icon name="camera" size={16} />Take its picture</button>
          <button class="btn" onClick={closeModal}><Icon name="sprout" size={16} />Keep going</button>
        </div>
        <small>Thank you for playing.</small>
      </div>
    </div>
  );
}
