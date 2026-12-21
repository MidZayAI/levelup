// Weekly review: Sunday evening for this week, or the first visit after a week ends for last week.
import * as G from '../game.js';
import * as fx from '../fx.js';
import { esc, ic, addD, pd, today, wkStart } from '../util.js';

export function weekStats(ws, c = G.cfg()) {
  const ks = [0, 1, 2, 3, 4, 5, 6].map(i => addD(ws, i)), ds = ks.map(k => G.day(k));
  const xp = ds.map(G.dayXP), tot = xp.reduce((a, b) => a + b, 0), bi = xp.indexOf(Math.max(...xp));
  const counts = c.habits.filter(h => !G.isTracker(h)).map(h => [h, ds.filter(d => d.done[h.id]).length]).sort((a, b) => b[1] - a[1]);
  const sl = ds.map(d => d.sleep).filter(Boolean), wk = ds.map(d => d.wake).filter(Boolean);
  return {
    tot, best: tot ? pd(ks[bi]).toLocaleDateString(undefined, { weekday: 'long' }) : '', bestXP: xp[bi] || 0,
    perfect: ds.filter(d => d.perfect).length, top: counts[0] && counts[0][1] ? counts[0][0].name : '',
    clean: ds.filter(d => d.clean === 'y').length, urges: ds.reduce((a, d) => a + ((d.cnt || {}).urge || 0), 0),
    sleep: sl.length ? Math.round(sl.reduce((a, b) => a + b, 0) / sl.length * 10) / 10 : null,
    sick: ks.filter(k => k <= today() && G.sickOn(k)).length,
    wake: wk.length ? G.fmtTime(G.fromMin(Math.round(wk.reduce((a, w) => a + G.toMin(w), 0) / wk.length))) : null,
  };
}

export function maybeShow() {
  const T = today(), ws = wkStart(T), g = G.game();
  const sundayEve = pd(T).getDay() === 0 && new Date().getHours() >= 18;
  const target = sundayEve ? ws : addD(ws, -7);
  if (g.reviewSeen && g.reviewSeen >= target) return;
  const c = G.cfg(), s = weekStats(target, c), focusWeek = sundayEve ? addD(ws, 7) : ws;
  if (!s.tot) { g.reviewSeen = target; G.saveGame(g); return; }
  const opts = c.habits.filter(h => !G.isTracker(h) && ['daily', 'weekdays', 'weekly'].includes(h.sched));
  const lines = [
    s.best && `Best day: <b>${esc(s.best)}</b> (${s.bestXP} XP)`,
    s.top && `Most consistent: <b>${esc(s.top)}</b>`,
    s.clean && `<b>${s.clean}</b> clean day${s.clean > 1 ? 's' : ''}${s.urges ? `, ${s.urges} urge${s.urges > 1 ? 's' : ''} beaten` : ''}`,
    s.sick && `<b>${s.sick}</b> sick day${s.sick > 1 ? 's' : ''}. Resting was the right call.`,
    s.sleep && `Average sleep: <b>${s.sleep} h</b>`,
    s.wake && `Average wake-up: <b>${s.wake}</b>`,
  ].filter(Boolean);
  fx.moment({
    title: sundayEve ? 'Your week in review' : 'Last week in review',
    sub: s.perfect ? `${s.perfect} Perfect Day${s.perfect > 1 ? 's' : ''}. Look at what you built.` : 'Every check-off counted. Here is what you built.',
    art: `<div class="art" style="color:var(--orange)">${ic('chart', 'art')}</div>`,
    stats: [{ label: 'XP', value: s.tot, color: 'var(--orange)' }, { label: 'Perfect Days', value: s.perfect, color: 'var(--gold-d)' }],
    extra: `<div class="rv">${lines.map(l => `<p>${l}</p>`).join('')}</div>
      ${opts.length ? `<p class="small" style="font-weight:800;margin:14px 0 8px;color:var(--head)">Pick one focus for ${sundayEve ? 'next' : 'this'} week (1.5x XP):</p>
      <div class="tags" style="justify-content:center;margin-bottom:18px">${opts.map(h => `<button class="btn sm" data-a="focus" data-id="${esc(h.id)}" data-w="${focusWeek}">${esc(h.name)}</button>`).join('')}</div>` : ''}`,
    button: sundayEve ? 'Ready for next week' : "Let's go", sound: fx.sfx.level, confetti: s.perfect > 0,
    then: () => { const gg = G.game(); gg.reviewSeen = target; G.saveGame(gg); },
  });
}
