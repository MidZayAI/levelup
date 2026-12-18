// Treat shop: spend coins on real-life rewards you pick. Spending never lowers your level.
import * as G from '../game.js';
import * as fx from '../fx.js';
import { esc, ic, uid, fmtD, $ } from '../util.js';

export const COIN = (cls = '') => `<svg class="coin ${cls}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#ffc53d" stroke="#d99a00" stroke-width="2"/><circle cx="12" cy="12" r="6" fill="none" stroke="#d99a00" stroke-width="1.6"/><path d="M12 8.5v7" stroke="#d99a00" stroke-width="2" stroke-linecap="round"/></svg>`;

export function render(el, ctx) {
  const c = ctx.c, g = G.game(), ci = G.coinInfo(g), buys = (g.buys || []).slice().reverse();
  const log = (g.coinLog || []).slice(-5).reverse();
  el.innerHTML = `
  <section class="hero gold-hero"><div class="coinbig">${COIN('art')}</div>
    <div><p style="font-weight:800;opacity:.85">Your coins</p><h1 id="coinBal">${ci.bal.toLocaleString()}</h1>
    <p class="sub">1 coin for every 10 XP, plus bonuses for streak milestones. Buying treats never lowers your level.</p></div></section>
  <div class="lbl">Treats</div>
  ${(c.treats || []).map(t => { const can = ci.bal >= t.price, p = Math.min(100, ci.bal / t.price * 100);
    return `<div class="trk treat${can ? ' ready' : ''}"><div class="row"><span class="hi">${ic('quest')}</span>
      <div class="sp"><b>${esc(t.name)}</b><small>${COIN('mini')} ${t.price.toLocaleString()}${can ? ' · You can afford this!' : ` · ${(t.price - ci.bal).toLocaleString()} to go`}</small></div>
      <button class="btn ghost sm" data-a="delTreat" data-id="${esc(t.id)}" aria-label="Remove ${esc(t.name)}">${ic('x')}</button></div>
      ${can ? `<button class="btn gold" data-a="buy" data-id="${esc(t.id)}" style="width:100%;margin-top:12px">Treat yourself</button>`
        : `<div class="row" style="margin-top:12px;gap:10px"><div class="pbar sm gold sp"><i style="width:${p}%"></i></div><button class="btn sm" data-a="buy" data-id="${esc(t.id)}" aria-disabled="true">Saving</button></div>`}</div>`; }).join('')}
  <div class="card" style="margin-top:6px"><h3 style="margin-bottom:10px">Add a treat</h3>
    <div class="addrow"><input id="trName" placeholder="e.g. Movie night, new headphones" aria-label="Treat name">
    <input id="trPrice" type="number" inputmode="numeric" min="10" step="10" placeholder="Coins" aria-label="Price in coins" style="max-width:110px"><button class="btn pri" data-a="addTreat">Add</button></div>
    <p class="mut small" style="margin-top:10px">Price guide: about 100 coins is a good day of habits. Small treats 100 to 300, big goals 1,000+.</p></div>
  ${buys.length ? `<div class="lbl">Treats you've earned</div><div class="card">${buys.slice(0, 10).map(b => `<div class="row" style="padding:6px 0"><span class="sp" style="font-weight:800;color:var(--head)">${esc(b.name)}</span><span class="small mut">${fmtD(b.at)} · ${b.price}</span></div>`).join('')}</div>` : ''}
  ${log.length ? `<div class="lbl">Bonus coins</div><div class="card">${log.map(l => `<div class="row" style="padding:6px 0"><span class="sp">${esc(l.why)}</span><span class="small" style="color:var(--gold-d);font-weight:800">+${l.n}</span></div>`).join('')}</div>` : ''}`;
}

export const actions = {
  buy(b, ctx) {
    const c = G.cfg(), t = (c.treats || []).find(x => x.id === b.dataset.id); if (!t) return;
    const ci = G.coinInfo();
    if (ci.bal < t.price) { fx.toast(`${(t.price - ci.bal).toLocaleString()} more coins to go. Keep stacking days.`); return; }
    const g = G.game(); (g.buys = g.buys || []).push({ id: t.id, name: t.name, price: t.price, at: ctx.T }); G.saveGame(g);
    fx.moment({ kind: 'gold', title: 'Treat unlocked!', sub: `${t.name}. You earned this, so enjoy it fully.`, art: `<div class="art">${COIN('art')}</div>`,
      stats: [{ label: 'Spent', value: t.price, color: 'var(--gold-d)' }, { label: 'Left', value: G.coinInfo().bal, color: 'var(--orange)' }], sound: fx.sfx.chest, confetti: true, button: 'Enjoy it' });
  },
  addTreat() {
    const n = $('#trName'), p = $('#trPrice'), name = n.value.trim(), price = Math.round(+p.value);
    if (!name) { n.focus(); return; } if (!(price > 0)) { fx.toast('Give it a price in coins.'); p.focus(); return; }
    const c = G.cfg(); c.treats = [...(c.treats || []), { id: uid(), name, price }]; n.value = ''; p.value = ''; document.activeElement?.blur(); G.saveCfg(c); fx.sfx.tap();
  },
  delTreat(b) {
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.innerHTML = '?'; return; }
    const c = G.cfg(); c.treats = (c.treats || []).filter(t => t.id !== b.dataset.id); G.saveCfg(c);
  },
};
