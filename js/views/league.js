import * as G from '../game.js';
import * as L from '../league.js';
import { esc } from '../util.js';

export const shield = (t, cls = '') => {
  const c = L.TIERS[t].color;
  return `<svg class="shield ${cls}" viewBox="0 0 60 68" aria-hidden="true"><path d="M30 2l26 9v20c0 17-11 29-26 35C15 60 4 48 4 31V11z" fill="${c}"/><path d="M30 10l18 6v15c0 12-8 21-18 25-10-4-18-13-18-25V16z" fill="#fff3"/><text x="30" y="42" text-anchor="middle" font-family="Nunito,sans-serif" font-weight="900" font-size="20" fill="#fff">${t + 1}</text></svg>`;
};
const COLS = ['#ff7a1a', '#2f6bff', '#19b5c9', '#e3a400', '#ff4f6d', '#7a5af8', '#2fbf71', '#c27c4a', '#8f9bb0'];

export function render(el, ctx) {
  const T = ctx.T, lg = L.settle(), ws = G.wkStart(T), rows = L.table(ws, lg.tier), tier = L.TIERS[lg.tier];
  el.innerHTML = `
  <div class="lhead">
    <div class="shields">${L.TIERS.map((_, i) => shield(i, i === lg.tier ? 'on' : '')).join('')}</div>
    <h1>${esc(tier.name)} League</h1>
    <p class="mut">Top 3 move up · bottom 3 move down · ends in ${L.endsIn()}</p>
    <p class="mut small" style="margin-top:6px">Your rivals are paced on your own past weeks, so beating them means beating your old self.</p>
  </div>
  <div class="card" style="padding:10px">
    ${rows.map((r, i) => {
      const rk = i + 1;
      return `${rk === 4 && lg.tier < 4 ? '<div class="zone up">Promotion zone above</div>' : ''}${rk === 8 && lg.tier > 0 ? '<div class="zone down">Demotion zone below</div>' : ''}
      <div class="lrow r${rk}${r.you ? ' you' : ''}"><span class="rk">${rk}</span><span class="av" style="background:${r.you ? 'var(--orange)' : COLS[i % COLS.length]}">${esc(r.name.split(' ').map(w => w[0]).join('').slice(0, 2))}</span><span class="nm">${esc(r.name)}</span><span class="x">${r.xp} XP</span></div>`;
    }).join('')}
  </div>
  ${lg.last ? `<p class="mut small" style="margin-top:14px">Last week: #${lg.last.rank} with ${lg.last.xp} XP in ${esc(L.TIERS[lg.last.from].name)}.</p>` : ''}`;
}
