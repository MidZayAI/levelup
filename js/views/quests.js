import * as G from '../game.js';
import * as Q from '../quests.js';
import { esc, ic, CHEST } from '../util.js';
import { goalQuest } from './today.js';
import { chestMoment } from './path.js';

const QI = { xp: 'bolt', perfect: 'star', habits: 'check', step: 'crown', shoot: 'ball', shots: 'ball', stretch: 'bolt', workout: 'lift', apply: 'goal' };

export function render(el, ctx) {
  const T = ctx.T, qs = Q.questsFor(T), c = ctx.c, g = G.game(), lv = G.levelInfo(c);
  const now = new Date(), mid = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1), left = mid - now;
  const pending = Object.keys(g.chests).length, readyPath = [];
  for (let n = 5; n <= lv.L; n += 5) if (G.isChest(n) && !g.chests['L' + n]) readyPath.push(n);
  el.innerHTML = `
  <section class="hero" style="background:var(--gold);border-bottom-color:var(--gold-d);color:#3a2a00">
    <div style="width:96px">${CHEST(false, 'ready')}</div>
    <div><h1 style="color:#3a2a00">Daily quests</h1><p class="sub" style="opacity:1">Finish a quest to open its chest. New quests in ${Math.floor(left / 36e5)}h ${Math.floor(left / 6e4) % 60}m.</p></div>
  </section>
  <div class="card">
    ${qs.map(q => {
      const p = Math.min(Q.progress(q, T), q.target), ok = p >= q.target;
      return `<div class="quest"><span class="qi">${ic(QI[q.type] || 'star')}</span>
        <div class="qt"><b>${esc(q.label)}</b><div class="row" style="gap:10px"><div class="pbar gold sp"><i style="width:${p / q.target * 100}%"></i></div><span class="small mut" style="min-width:56px;text-align:right">${p} / ${q.target}</span></div></div>
        ${q.claimed ? `<span class="small" style="color:var(--orange-d);font-weight:800;max-width:110px;text-align:right">${esc(Q.rewardText(q.claimed))}</span>` : ok ? `<button class="btn gold sm" data-a="qopen" data-id="${esc(q.id)}">Open</button>` : CHEST(false)}
      </div>`;
    }).join('')}
  </div>
  ${readyPath.length ? `<div class="card" style="margin-top:16px;border-color:var(--orange)"><div class="row"><div style="width:60px">${CHEST(false, 'ready')}</div><div class="sp"><h3 style="margin:0">${readyPath.length} path chest${readyPath.length > 1 ? 's' : ''} waiting</h3><p class="mut small">From reaching level ${readyPath.join(', ')}.</p></div><a class="btn pri sm" href="#path">Go</a></div></div>` : ''}
  <div class="lbl">This week</div>
  ${goalQuest(c, T)}
  <p class="mut small" style="margin-top:16px">Chests hold bonus XP, 15 minutes of double XP, or a streak freeze.${pending ? '' : ''}</p>`;
}
export const actions = {
  qopen(b, ctx) {
    let r; ctx.act(() => { r = Q.openChest('quest', b.dataset.id); });
    chestMoment(r, 'Quest chest');
  },
};
