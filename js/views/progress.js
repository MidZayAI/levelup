import * as G from '../game.js';
import { esc, ic, FLAME, fmtD, addD, pd, ds, isWk, daysBetween, wkStart, $ } from '../util.js';
import { chart } from './chart.js';
import * as W from './wrapped.js';
import * as Sick from '../sick.js';

let hsel = null;
function habitsCard(ctx) {
  const c = ctx.c, T = ctx.T, hs = c.habits.filter(h => !G.isTracker(h));
  if (!hs.length) return '';
  if (!hs.some(h => h.id === hsel)) hsel = hs[0].id;
  const h = hs.find(x => x.id === hsel), st = G.habitStats(h, T), start = addD(wkStart(T), -25 * 7), hist = G.habitHistory(h, start, addD(wkStart(T), 6));
  const cells = hist.map(x => `<i class="${x.k > T ? 'fut' : x.done ? 'on' : x.sick ? 'sick' : x.sched ? 'miss' : ''}" title="${x.k}${x.done ? ' ✓' : ''}"></i>`).join('');
  return `<div class="card" style="margin-top:16px"><h3 style="margin-bottom:10px">Habits</h3>
    <div class="moves sm">${hs.map(x => `<button class="mvc${x.id === hsel ? ' on' : ''}" data-a="hbSel" data-id="${esc(x.id)}">${esc(x.name)}</button>`).join('')}</div>
    <div class="hstats">${st.strength != null ? `<div><b>${st.strength}%</b><span>strength · ${G.strengthLabel(st.strength)}</span></div>` : ''}${st.cur != null ? `<div><b>${st.cur}</b><span>current streak</span></div><div><b>${st.best}</b><span>best streak</span></div>` : ''}<div><b>${st.total}</b><span>total check-offs</span></div></div>
    <div class="hgrid">${cells}</div>
    <p class="mut small" style="margin-top:8px">Last 26 weeks, Monday at the top. Strength is forgiving: one missed day only dips it a little, and steady weeks build it up.${hist.some(x => x.sick) ? ' Teal squares are sick days, and they never count against you.' : ''}</p></div>`;
}

export function render(el, ctx) {
  const c = ctx.c, T = ctx.T, D = G.days(), s = G.streakInfo(), lv = G.levelInfo();
  const perfects = Object.values(D).filter(d => d.perfect > 0).length;
  const wa = G.weightAvg(D).slice(-90), ws = wa.map(x => x.k), body = G.bodyInfo(D);
  const avg = wa.map(x => ({ x: fmtD(x.k), y: x.y, skip: x.held })), lastAvg = wa.filter(x => !x.held).pop()?.y, held = wa.some(x => x.held), eps = G.sickEps();
  const l14 = Array.from({ length: 14 }, (_, i) => addD(T, i - 13)), mx = Math.max(60, ...l14.map(k => G.dayXP(D[k])));
  // month calendar
  const t0 = pd(T), first = new Date(t0.getFullYear(), t0.getMonth(), 1), lead = (first.getDay() + 6) % 7, dim = new Date(t0.getFullYear(), t0.getMonth() + 1, 0).getDate();
  const sl = Object.keys(D).sort().filter(k => D[k].sleep > 0).slice(-60);
  const slAvg = sl.length ? Math.round(sl.slice(-7).reduce((a, k) => a + D[k].sleep, 0) / Math.min(7, sl.length) * 10) / 10 : null;
  const tagIns = tagInsights(D), hours = urgeHours(D), wk = Object.keys(D).sort().filter(k => D[k].wake).slice(-30), wakeGoal = c.wake?.goal || '09:00';
  const mood = moodInsight(D), hc = h => c.habits.some(x => x.id === h), ci = G.cleanInfo(T), cName = G.hab(c, 'clean')?.name || 'Clean streak';
  const wym = W.prevMonth(ctx.T), hasW = Object.keys(D).some(k => k.startsWith(wym));
  el.innerHTML = `<div class="row" style="margin-bottom:16px;gap:10px;flex-wrap:wrap"><h1 class="sp">Progress</h1>${hasW ? `<button class="btn sm gold" data-a="wrapOpen" data-ym="${wym}">${ic('star')} ${pd(wym + '-01').toLocaleDateString(undefined, { month: 'long' })} Wrapped</button>` : ''}</div>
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
      ${Array.from({ length: dim }, (_, i) => { const k = ds(new Date(t0.getFullYear(), t0.getMonth(), i + 1)), h = s.hist[k]; return `<i class="${h === 'on' ? 'on' : h === 'frz' ? 'frz' : h === 'sick' ? 'sick' : ''}${k === T ? ' t' : ''}" title="${k}">${i + 1}</i>`; }).join('')}</div>
      <p class="mut small" style="margin-top:10px">Orange: streak day. Blue: saved by a freeze.${Object.values(s.hist).includes('sick') ? ' Teal: sick, streak paused.' : ''}</p></div>
    <div class="card"><h3>XP, last 14 days</h3><div class="bars">${l14.map(k => `<div class="${D[k]?.perfect ? 'pf' : ''}" style="height:${G.dayXP(D[k]) / mx * 100}%" title="${fmtD(k)}: ${G.dayXP(D[k])} XP"></div>`).join('')}</div><p class="mut small" style="margin-top:10px">Gold bars are Perfect Days.</p></div>
  </div>
  ${hc('sleep') ? `<div class="card" style="margin-top:16px"><div class="row"><h3 class="sp">Sleep</h3><span class="small mut">${slAvg ? `7-night average ${slAvg} h` : ''}</span></div>
    <svg class="ch" id="slChart"></svg><p class="mut small">Green band is the healthy range for adults, ${G.SLEEP_LO} to ${G.SLEEP_HI} hours.</p></div>` : ''}
  ${hc('eat') || hc('mood') ? `<div class="card" style="margin-top:16px"><h3>Eating and mood, last 14 days</h3><div class="hm">
    <div class="r"><span></span>${l14.map(k => `<span class="mut" style="text-align:center">${pd(k).getDate()}</span>`).join('')}</div>
    ${hc('eat') ? `<div class="r"><span>Eating</span>${l14.map(k => `<i class="c${D[k]?.eat ? ' e' + D[k].eat : ''}" title="${D[k]?.eat ? G.EAT.find(e => e.v === D[k].eat).label : ''}"></i>`).join('')}</div>` : ''}
    ${hc('mood') ? `<div class="r"><span>Mood</span>${l14.map(k => `<i class="c${D[k]?.mood ? ' md' + D[k].mood : ''}" title="${D[k]?.mood ? G.MOODS[D[k].mood - 1] : ''}"></i>`).join('')}</div>` : ''}
    </div>${tagIns.length ? `<div class="ins">${tagIns.map(t => `<p>${t}</p>`).join('')}</div>` : ''}${mood ? `<p class="small" style="margin-top:12px;font-weight:800;color:var(--head)">${mood}</p>` : '<p class="mut small" style="margin-top:12px">Log sleep and mood for a couple of weeks and you will see how they connect.</p>'}</div>` : ''}
  ${hc('clean') ? `<div class="card" style="margin-top:16px"><h3>${esc(cName)}</h3><div class="stats" style="margin-top:10px">
    <div class="stat" style="color:var(--teal)">${ic('shield')}<div><b>${ci.cur}</b><span>current</span></div></div>
    <div class="stat" style="color:var(--gold-d)">${ic('star')}<div><b>${ci.best}</b><span>best</span></div></div>
    <div class="stat" style="color:var(--blue)">${ic('check')}<div><b>${ci.total}</b><span>total days</span></div></div>
    <div class="stat" style="color:var(--orange)">${ic('bolt')}<div><b>${Object.values(D).reduce((a, d) => a + ((d.cnt || {}).urge || 0), 0)}</b><span>urges beaten</span></div></div>
    </div><p class="mut small" style="margin-top:10px">Total and best never go down.</p>
    ${hours.total >= 3 ? `<h3 style="margin-top:18px">When urges hit</h3><div class="hours">${hours.b.map((n, i) => `<div><i style="height:${n / hours.max * 100}%" class="${n === hours.max ? 'hot' : ''}"></i><span>${['12a', '3a', '6a', '9a', '12p', '3p', '6p', '9p'][i]}</span></div>`).join('')}</div>
      <p class="small" style="margin-top:8px;font-weight:800;color:var(--head)">Riskiest time: ${hours.label}. Plan something for that window.</p>` : '<p class="mut small" style="margin-top:6px">Use "Having an urge?" and you will see which hours are riskiest.</p>'}</div>` : ''}
  ${wk.length ? `<div class="card" style="margin-top:16px"><div class="row"><h3 class="sp">Wake-up time</h3><span class="small mut">Goal ${G.fmtTime(wakeGoal)}</span></div><svg class="ch" id="wkChart"></svg><p class="mut small">Lower is earlier. A steady wake time is the strongest fix for oversleeping.</p></div>` : ''}
  ${habitsCard(ctx)}
  <div class="card" style="margin-top:16px"><div class="row"><h3 class="sp">Weight</h3><span class="small mut">${ws.length ? `Latest ${D[ws[ws.length - 1]].weight} · 7-day avg ${lastAvg ?? '–'}` : ''}</span></div>
    ${body.start && ws.length ? `<div class="wgoal"><span><b>${body.down > 0 ? body.down : 0} lbs</b> down</span>${body.goal ? `<span><b>${body.toGo}</b> to go</span>` : `<a href="#settings">Set a goal weight</a>`}<span><b>${Math.floor(Math.max(0, body.down) / body.step)}</b> milestones</span></div>${body.pct != null ? `<div class="pbar sm" style="margin:6px 0 4px"><i style="width:${body.pct}%;background:var(--good)"></i></div>` : ''}` : ''}
    <svg class="ch" id="wtChart"></svg><p class="mut small">Dots are daily weigh-ins; the line is your 7-day average. Watch the line, since daily numbers jump around.${body.goal ? ' Dashed line is your goal.' : ''}${held ? ` Shaded weigh-ins are from sick days and the ${G.HOLD_DAYS} days after. They're mostly water, so they stay out of the average and milestones.` : ''}</p>
    <div class="skl"><div class="row"><b class="sp">Sick days</b><button class="btn sm" data-a="skAdd">Add</button></div>
    ${eps.slice().reverse().slice(0, 6).map(e => { const w = sickDrop(D, e); return `<button class="ske" data-a="skEdit" data-id="${esc(e.id)}"><b>${Sick.range(e)}</b><small>${esc(G.sickText(e))}${w ? ` · ${w} lbs${G.isGut(e) ? ', mostly water' : ''}` : ''}${e.note ? ' · ' + esc(e.note) : ''}</small></button>`; }).join('') || '<p class="mut small">None logged. Add one to explain a sudden drop.</p>'}</div></div>
  <div class="card" style="margin-top:16px"><h3>Habits, last 14 days</h3><div class="hm">
    <div class="r"><span></span>${l14.map(k => `<span class="mut" style="text-align:center">${pd(k).getDate()}</span>`).join('')}</div>
    ${c.habits.filter(h => h.sched !== 'counter' && h.kind !== 'clean').map(h => `<div class="r"><span title="${esc(h.name)}">${esc(h.name)}</span>${l14.map(k => { const na = (h.sched === 'weekdays' && !isWk(k)) || G.sickOn(k); return `<i class="c${D[k]?.done?.[h.id] ? ' on' : na ? ' na' : ''}"></i>`; }).join('')}</div>`).join('')}
  </div></div>`;
  const sc = $('#slChart', el); if (sc) chart(sc, [{ pts: sl.map(k => ({ x: fmtD(k), y: D[k].sleep })), c: 'var(--blue)' }], { band: [G.SLEEP_LO, G.SLEEP_HI] });
  const wc = $('#wkChart', el); if (wc) chart(wc, [{ pts: wk.map(k => ({ x: fmtD(k), y: G.toMin(D[k].wake) / 60 })), c: 'var(--gold-d)' }], { goal: G.toMin(wakeGoal) / 60, fmt: v => { const m = Math.round(v * 60), h = Math.floor(m / 60) % 24, mm = m % 60; return `${h % 12 || 12}${mm ? ':' + String(mm).padStart(2, '0') : ''}${h < 12 ? 'a' : 'p'}`; } });
  chart($('#wtChart', el), [{ pts: wa.map(x => ({ x: fmtD(x.k), y: x.w, ...(x.held ? { c: 'var(--teal)', note: G.sickOn(x.k) ? G.sickText(x.held) : 'recovering' } : {}) })), c: 'var(--mut)', dots: 1, noLine: 1 }, { pts: avg, c: 'var(--orange)' }], { ...(body.goal && ws.length ? { goal: body.goal } : {}), shade: wa.map((x, i) => (x.held ? i : -1)).filter(i => i >= 0) });
}

// How far weight moved during an episode: lowest weigh-in then vs the last one before it, like "−5.2".
function sickDrop(D, e) {
  const ks = Object.keys(D).filter(k => D[k].weight > 0).sort(), b = ks.filter(k => k < e.from && daysBetween(k, e.from) <= 7).pop(), in_ = ks.filter(k => k >= e.from && k <= (e.to ? addD(e.to, 1) : '9999')).map(k => D[k].weight);
  if (!b || !in_.length) return ''; const x = Math.round((D[b].weight - Math.min(...in_)) * 10) / 10; return x >= 1 ? '−' + x : '';
}

// "Your mood averages 4.1 after 7–9 h nights vs 3.2 otherwise." Needs a few of each to say anything.
function moodInsight(D) {
  const ks = Object.keys(D).filter(k => D[k].mood && D[k].sleep);
  const a = ks.filter(k => D[k].sleep >= G.SLEEP_LO && D[k].sleep <= G.SLEEP_HI).map(k => D[k].mood), b = ks.filter(k => !(D[k].sleep >= G.SLEEP_LO && D[k].sleep <= G.SLEEP_HI)).map(k => D[k].mood);
  if (a.length < 3 || b.length < 3) return '';
  const av = x => Math.round(x.reduce((s, v) => s + v, 0) / x.length * 10) / 10;
  return `Your mood averages ${av(a)} / 5 after ${G.SLEEP_LO}–${G.SLEEP_HI} h nights, vs ${av(b)} after other nights.`;
}

// "Your mood is 0.8 higher on days you hooped." Needs a tag on at least 4 mood days, and 4 without.
function tagInsights(D) {
  const ds = Object.values(D).filter(d => d.mood), tags = [...new Set(ds.flatMap(d => d.tags || []))];
  const av = x => x.reduce((s, v) => s + v, 0) / x.length;
  return tags.map(t => { const a = ds.filter(d => (d.tags || []).includes(t)).map(d => d.mood), b = ds.filter(d => !(d.tags || []).includes(t)).map(d => d.mood);
    return a.length >= 4 && b.length >= 4 ? { t, diff: Math.round((av(a) - av(b)) * 10) / 10 } : null; })
    .filter(x => x && Math.abs(x.diff) >= 0.3).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff)).slice(0, 3)
    .map(x => `Mood is <b>${Math.abs(x.diff)} ${x.diff > 0 ? 'higher' : 'lower'}</b> on "${esc(x.t)}" days.`);
}
// Urges grouped into 3-hour windows.
function urgeHours(D) {
  const b = [0, 0, 0, 0, 0, 0, 0, 0]; Object.values(D).forEach(d => (d.urgeH || []).forEach(h => b[Math.floor(h / 3)]++));
  const max = Math.max(1, ...b), i = b.indexOf(Math.max(...b)), f = h => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;
  return { b, max, total: b.reduce((a, n) => a + n, 0), label: `${f(i * 3)} to ${f((i * 3 + 3) % 24)}` };
}

export const actions = {
  skAdd() { Sick.open(); },
  skEdit(b) { const e = G.sickEps().find(x => x.id === b.dataset.id); if (e) Sick.open(e); },
  hbSel(b, ctx) { hsel = b.dataset.id; ctx.rerender(); },
  wrapOpen(b) { W.show(b.dataset.ym); },
};
