import * as G from '../game.js';
import { esc, ic, FLAME, fmtD, addD, pd, ds, isWk, daysBetween, $ } from '../util.js';
import { chart } from './chart.js';

export function render(el, ctx) {
  const c = ctx.c, T = ctx.T, D = G.days(), s = G.streakInfo(c), lv = G.levelInfo(c);
  const perfects = Object.values(D).filter(d => d.perfect > 0).length;
  const ws = Object.keys(D).sort().filter(k => D[k].weight > 0).slice(-90);
  const avg = ws.map(k => { const win = ws.filter(t => t <= k && daysBetween(t, k) < 7); return { x: fmtD(k), y: Math.round(win.reduce((a, t) => a + D[t].weight, 0) / win.length * 10) / 10 }; });
  const l14 = Array.from({ length: 14 }, (_, i) => addD(T, i - 13)), mx = Math.max(60, ...l14.map(k => G.dayXP(D[k])));
  // month calendar
  const t0 = pd(T), first = new Date(t0.getFullYear(), t0.getMonth(), 1), lead = (first.getDay() + 6) % 7, dim = new Date(t0.getFullYear(), t0.getMonth() + 1, 0).getDate();
  el.innerHTML = `<h1 style="margin-bottom:16px">Progress</h1>
  <div class="stats">
    <div class="stat">${FLAME()}<div><b>${s.s}</b><span>day streak</span></div></div>
    <div class="stat" style="color:var(--gold-d)">${ic('star')}<div><b>${s.best}</b><span>best streak</span></div></div>
    <div class="stat" style="color:var(--orange)">${ic('bolt')}<div><b>${lv.tot}</b><span>total XP</span></div></div>
    <div class="stat" style="color:var(--blue)">${ic('crown')}<div><b>${perfects}</b><span>perfect days</span></div></div>
    <div class="stat" style="color:var(--teal)">${ic('lift')}<div><b>${G.liftList().length}</b><span>workouts</span></div></div>
    <div class="stat" style="color:var(--orange)">${ic('ball')}<div><b>${G.shootList().length}</b><span>shooting sessions</span></div></div>
  </div>
  <div class="grid2" style="margin-top:16px">
    <div class="card"><h3>${t0.toLocaleDateString(undefined, { month: 'long' })} streak</h3>
      <div class="cal">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => `<span class="mut">${x}</span>`).join('')}${'<span></span>'.repeat(lead)}
      ${Array.from({ length: dim }, (_, i) => { const k = ds(new Date(t0.getFullYear(), t0.getMonth(), i + 1)), h = s.hist[k]; return `<i class="${h === 'on' ? 'on' : h === 'frz' ? 'frz' : ''}${k === T ? ' t' : ''}" title="${k}">${i + 1}</i>`; }).join('')}</div>
      <p class="mut small" style="margin-top:10px">Orange: streak day. Blue: saved by a freeze.</p></div>
    <div class="card"><h3>XP, last 14 days</h3><div class="bars">${l14.map(k => `<div class="${D[k]?.perfect ? 'pf' : ''}" style="height:${G.dayXP(D[k]) / mx * 100}%" title="${fmtD(k)}: ${G.dayXP(D[k])} XP"></div>`).join('')}</div><p class="mut small" style="margin-top:10px">Gold bars are Perfect Days.</p></div>
  </div>
  <div class="card" style="margin-top:16px"><div class="row"><h3 class="sp">Weight</h3><span class="small mut">${ws.length ? `Latest ${D[ws[ws.length - 1]].weight} · 7-day avg ${avg[avg.length - 1].y}` : ''}</span></div>
    <svg class="ch" id="wtChart"></svg><p class="mut small">Dots are daily weigh-ins; the line is your 7-day average. Watch the line, since daily numbers jump around.</p></div>
  <div class="card" style="margin-top:16px"><h3>Habits, last 14 days</h3><div class="hm">
    <div class="r"><span></span>${l14.map(k => `<span class="mut" style="text-align:center">${pd(k).getDate()}</span>`).join('')}</div>
    ${c.habits.filter(h => h.sched !== 'counter').map(h => `<div class="r"><span title="${esc(h.name)}">${esc(h.name)}</span>${l14.map(k => { const na = h.sched === 'weekdays' && !isWk(k); return `<i class="c${D[k]?.done?.[h.id] ? ' on' : na ? ' na' : ''}"></i>`; }).join('')}</div>`).join('')}
  </div></div>`;
  chart($('#wtChart', el), [{ pts: ws.map(k => ({ x: fmtD(k), y: D[k].weight })), c: 'var(--mut)', dots: 1, noLine: 1 }, { pts: avg, c: 'var(--orange)' }]);
}
