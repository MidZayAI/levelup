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
  const sl = Object.keys(D).sort().filter(k => D[k].sleep > 0).slice(-60);
  const slAvg = sl.length ? Math.round(sl.slice(-7).reduce((a, k) => a + D[k].sleep, 0) / Math.min(7, sl.length) * 10) / 10 : null;
  const mood = moodInsight(D), hc = h => c.habits.some(x => x.id === h), ci = G.cleanInfo(T), cName = G.hab(c, 'clean')?.name || 'Clean streak';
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
  ${hc('sleep') ? `<div class="card" style="margin-top:16px"><div class="row"><h3 class="sp">Sleep</h3><span class="small mut">${slAvg ? `7-night average ${slAvg} h` : ''}</span></div>
    <svg class="ch" id="slChart"></svg><p class="mut small">Green band is the healthy range for adults, ${G.SLEEP_LO} to ${G.SLEEP_HI} hours.</p></div>` : ''}
  ${hc('eat') || hc('mood') ? `<div class="card" style="margin-top:16px"><h3>Eating and mood, last 14 days</h3><div class="hm">
    <div class="r"><span></span>${l14.map(k => `<span class="mut" style="text-align:center">${pd(k).getDate()}</span>`).join('')}</div>
    ${hc('eat') ? `<div class="r"><span>Eating</span>${l14.map(k => `<i class="c${D[k]?.eat ? ' e' + D[k].eat : ''}" title="${D[k]?.eat ? G.EAT.find(e => e.v === D[k].eat).label : ''}"></i>`).join('')}</div>` : ''}
    ${hc('mood') ? `<div class="r"><span>Mood</span>${l14.map(k => `<i class="c${D[k]?.mood ? ' md' + D[k].mood : ''}" title="${D[k]?.mood ? G.MOODS[D[k].mood - 1] : ''}"></i>`).join('')}</div>` : ''}
    </div>${mood ? `<p class="small" style="margin-top:12px;font-weight:800;color:var(--head)">${mood}</p>` : '<p class="mut small" style="margin-top:12px">Log sleep and mood for a couple of weeks and you will see how they connect.</p>'}</div>` : ''}
  ${hc('clean') ? `<div class="card" style="margin-top:16px"><h3>${esc(cName)}</h3><div class="stats" style="margin-top:10px">
    <div class="stat" style="color:var(--teal)">${ic('shield')}<div><b>${ci.cur}</b><span>current</span></div></div>
    <div class="stat" style="color:var(--gold-d)">${ic('star')}<div><b>${ci.best}</b><span>best</span></div></div>
    <div class="stat" style="color:var(--blue)">${ic('check')}<div><b>${ci.total}</b><span>total days</span></div></div>
    <div class="stat" style="color:var(--orange)">${ic('bolt')}<div><b>${Object.values(D).reduce((a, d) => a + ((d.cnt || {}).urge || 0), 0)}</b><span>urges beaten</span></div></div>
    </div><p class="mut small" style="margin-top:10px">Total and best never go down.</p></div>` : ''}
  <div class="card" style="margin-top:16px"><div class="row"><h3 class="sp">Weight</h3><span class="small mut">${ws.length ? `Latest ${D[ws[ws.length - 1]].weight} · 7-day avg ${avg[avg.length - 1].y}` : ''}</span></div>
    <svg class="ch" id="wtChart"></svg><p class="mut small">Dots are daily weigh-ins; the line is your 7-day average. Watch the line, since daily numbers jump around.</p></div>
  <div class="card" style="margin-top:16px"><h3>Habits, last 14 days</h3><div class="hm">
    <div class="r"><span></span>${l14.map(k => `<span class="mut" style="text-align:center">${pd(k).getDate()}</span>`).join('')}</div>
    ${c.habits.filter(h => h.sched !== 'counter' && h.kind !== 'clean').map(h => `<div class="r"><span title="${esc(h.name)}">${esc(h.name)}</span>${l14.map(k => { const na = h.sched === 'weekdays' && !isWk(k); return `<i class="c${D[k]?.done?.[h.id] ? ' on' : na ? ' na' : ''}"></i>`; }).join('')}</div>`).join('')}
  </div></div>`;
  const sc = $('#slChart', el); if (sc) chart(sc, [{ pts: sl.map(k => ({ x: fmtD(k), y: D[k].sleep })), c: 'var(--blue)' }], { band: [G.SLEEP_LO, G.SLEEP_HI] });
  chart($('#wtChart', el), [{ pts: ws.map(k => ({ x: fmtD(k), y: D[k].weight })), c: 'var(--mut)', dots: 1, noLine: 1 }, { pts: avg, c: 'var(--orange)' }]);
}

// "Your mood averages 4.1 after 7–9 h nights vs 3.2 otherwise." Needs a few of each to say anything.
function moodInsight(D) {
  const ks = Object.keys(D).filter(k => D[k].mood && D[k].sleep);
  const a = ks.filter(k => D[k].sleep >= G.SLEEP_LO && D[k].sleep <= G.SLEEP_HI).map(k => D[k].mood), b = ks.filter(k => !(D[k].sleep >= G.SLEEP_LO && D[k].sleep <= G.SLEEP_HI)).map(k => D[k].mood);
  if (a.length < 3 || b.length < 3) return '';
  const av = x => Math.round(x.reduce((s, v) => s + v, 0) / x.length * 10) / 10;
  return `Your mood averages ${av(a)} / 5 after ${G.SLEEP_LO}–${G.SLEEP_HI} h nights, vs ${av(b)} after other nights.`;
}
