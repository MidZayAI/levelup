// Monthly Wrapped: a tap-through recap of last month. Private, inside the app only.
import * as G from '../game.js';
import * as fx from '../fx.js';
import { esc, ic, addD, pd, today, $ } from '../util.js';

const MONTH = ym => pd(ym + '-01').toLocaleDateString(undefined, { month: 'long' });
export const prevMonth = (T = today()) => addD(T.slice(0, 7) + '-01', -1).slice(0, 7);

export function monthStats(ym) {
  const c = G.cfg(), D = G.days(), ks = Object.keys(D).filter(k => k.startsWith(ym)).sort(), ds = ks.map(k => D[k]);
  const s = { ym, xp: ds.reduce((a, d) => a + G.dayXP(d), 0), active: ks.filter(k => G.dayXP(D[k]) > 0).length, perfect: ds.filter(d => d.perfect > 0).length };
  // best streak run inside the month (freezes keep it alive, like the real streak)
  const hist = G.streakInfo().hist; let run = 0; s.bestRun = 0;
  for (let k = ym + '-01'; k.startsWith(ym); k = addD(k, 1)) { run = hist[k] === 'on' || hist[k] === 'frz' ? run + 1 : hist[k] === 'sick' ? run : 0; s.bestRun = Math.max(s.bestRun, run); }
  // habits: top and weakest
  const hab = c.habits.filter(h => !G.isTracker(h)), rate = hab.map(h => {
    let sched = 0, done = 0; for (let k = ym + '-01'; k.startsWith(ym) && k <= today(); k = addD(k, 1)) { const d = D[k], dn = !!(d && d.done[h.id]); if (G.schedOn(h, k) && (dn || !G.sickOn(k))) sched++; if (dn) done++; }
    return { h, sched, done, r: sched ? done / sched : null };
  });
  const top = rate.slice().sort((a, b) => b.done - a.done)[0]; s.top = top && top.done ? top : null;
  const weak = rate.filter(x => x.r != null && x.sched >= 5).sort((a, b) => a.r - b.r)[0]; s.weak = weak && weak.r < 0.8 ? weak : null;
  // shooting
  const L = G.shootList(), cur = L.filter(x => x.date.startsWith(ym)), prev = L.filter(x => x.date.startsWith(prevMonth(ym + '-15')));
  if (cur.length) {
    const all = cur.flatMap(x => x.rounds), [m, a] = G.shotsOf(all);
    s.shots = { m, a, sessions: cur.length, best: Math.max(...cur.map(x => G.pct(...G.shotsOf(x.rounds)))) };
    const by = {}; all.forEach(r => { const mv = G.roundMove(r).mv; by[mv] = (by[mv] || 0) + r.a; });
    const used = Object.entries(by).sort((x, y) => y[1] - x[1])[0]; s.shots.used = used ? G.moveOf(used[0], c).name : null;
    let imp = null; for (const mv of Object.keys(by)) {
      const [m1, a1] = G.shotsOf(cur.flatMap(x => G.ofMove(x.rounds, mv))), [m0, a0] = G.shotsOf(prev.flatMap(x => G.ofMove(x.rounds, mv)));
      if (a1 >= 20 && a0 >= 20) { const g = G.pct(m1, a1) - G.pct(m0, a0); if (g > 0 && (!imp || g > imp.g)) imp = { name: G.moveOf(mv, c).name, g }; }
    }
    s.shots.imp = imp;
  }
  // body
  const wa = G.weightAvg().filter(x => !x.held && x.k.startsWith(ym)); if (wa.length >= 3) s.lbs = Math.round((wa[0].y - wa[wa.length - 1].y) * 10) / 10;
  s.photos = G.photos().sessions.filter(x => x.date.startsWith(ym)).length;
  s.clean = ds.filter(d => d.clean === 'y').length;
  const sl = ds.filter(d => d.sleep).map(d => d.sleep); if (sl.length) s.sleep = Math.round(sl.reduce((a, b) => a + b, 0) / sl.length * 10) / 10;
  const wk = ds.filter(d => d.wake).map(d => G.toMin(d.wake)); if (wk.length) s.wake = G.fmtTime(G.fromMin(Math.round(wk.reduce((a, b) => a + b, 0) / wk.length)));
  const tg = {}; ds.filter(d => d.mood >= 4).forEach(d => (d.tags || []).forEach(t => { tg[t] = (tg[t] || 0) + 1; }));
  const tt = Object.entries(tg).sort((a, b) => b[1] - a[1])[0]; if (tt && tt[1] >= 2) s.tag = tt[0];
  s.treats = (G.game().buys || []).filter(b => (b.at || '').startsWith(ym)).map(b => b.name);
  return s;
}

function cards(s) {
  const M = MONTH(s.ym), out = [];
  out.push({ k: 'orange', t: `Your ${M}`, big: s.xp.toLocaleString() + ' XP', sub: `${s.active} active day${s.active === 1 ? '' : 's'}. Here's what you built.` });
  if (s.perfect || s.bestRun >= 2) out.push({ k: 'gold', t: 'Consistency', big: `${s.bestRun}-day run`, sub: s.perfect ? `${s.perfect} Perfect Day${s.perfect === 1 ? '' : 's'}` : 'Longest streak this month' });
  if (s.top) out.push({ k: 'blue', t: 'Top habit', big: s.top.h.name, sub: `Done ${s.top.done} time${s.top.done === 1 ? '' : 's'}` });
  if (s.shots) out.push({ k: 'orange', t: 'From three', big: `${s.shots.m}/${s.shots.a}`, sub: `${G.pct(s.shots.m, s.shots.a)}% over ${s.shots.sessions} session${s.shots.sessions === 1 ? '' : 's'} · best ${s.shots.best}%${s.shots.used ? ` · most taken: ${s.shots.used}` : ''}${s.shots.imp ? ` · ${s.shots.imp.name} up ${s.shots.imp.g} pts` : ''}` });
  if (s.lbs != null && s.lbs > 0) out.push({ k: 'good', t: 'Body', big: `−${s.lbs} lbs`, sub: `7-day average, start to end of ${M}${s.photos ? ` · ${s.photos} photo set${s.photos === 1 ? '' : 's'}` : ''}` });
  else if (s.photos) out.push({ k: 'good', t: 'Body', big: `${s.photos} photo set${s.photos === 1 ? '' : 's'}`, sub: 'Future you will be glad you took them.' });
  if (s.clean) out.push({ k: 'teal', t: 'Streak tracker', big: `${s.clean} day${s.clean === 1 ? '' : 's'}`, sub: 'Every one of them counts.' });
  if (s.sleep || s.wake) out.push({ k: 'blue', t: 'Sleep', big: s.sleep ? `${s.sleep} h avg` : s.wake, sub: s.sleep && s.wake ? `Up around ${s.wake} on average` : s.wake ? 'Average wake-up' : 'Average sleep' });
  if (s.tag) out.push({ k: 'gold', t: 'Best days', big: `"${s.tag}"`, sub: 'The tag that showed up most on your good and great days.' });
  if (s.treats.length) out.push({ k: 'gold', t: 'Treats earned', big: s.treats.length + '', sub: s.treats.slice(0, 3).join(', ') });
  out.push({ k: 'orange', t: 'Next month', big: s.weak ? s.weak.h.name : 'Keep stacking', sub: s.weak ? (s.weak.r ? `Done on ${Math.round(s.weak.r * 100)}% of its days in ${M}. Make it your focus and watch it climb.` : `A fresh start. Make it your focus and watch the grid fill up.`) : 'You were steady across the board. Same energy.' });
  return out;
}

export function show(ym) {
  const s = monthStats(ym), cs = cards(s); let i = 0;
  const o = document.createElement('div'); o.className = 'urge wrap'; o.id = 'wrapBox'; document.body.appendChild(o);
  const draw = () => {
    const c = cs[i];
    o.innerHTML = `<div class="ubox"><div class="wsegs">${cs.map((_, j) => `<i class="${j <= i ? 'on' : ''}"></i>`).join('')}</div>
      <div class="wcard ${c.k}"><p>${esc(c.t)}</p><h2>${esc(c.big)}</h2><span>${esc(c.sub)}</span></div>
      <div class="row" style="gap:10px;margin-top:18px"><button class="btn sp" data-w="back" ${i ? '' : 'disabled'}>Back</button><button class="btn pri sp" data-w="next">${i < cs.length - 1 ? 'Next' : 'Done'}</button></div>
      <button class="lnk" data-w="close" style="margin-top:14px">Close</button></div>`;
  };
  o.addEventListener('click', e => {
    const b = e.target.closest('[data-w]'), a = b ? b.dataset.w : (e.target.closest('.wcard') ? 'next' : null); if (!a) return;
    if (a === 'close' || (a === 'next' && i === cs.length - 1)) { o.remove(); return; }
    i = a === 'back' ? Math.max(0, i - 1) : i + 1; fx.sfx.tap(); draw();
  });
  draw(); requestAnimationFrame(() => o.classList.add('on')); fx.sfx.level();
}

// First open of a new month: show last month once.
export function maybeShow() {
  const ym = prevMonth(), g = G.game();
  if ((g.wrappedSeen || '') >= ym) return false;
  const D = G.days(), any = Object.keys(D).some(k => k.startsWith(ym) && G.dayXP(D[k]) > 0);
  g.wrappedSeen = ym; G.saveGame(g);
  if (!any) return false;
  show(ym); return true;
}
