import * as G from '../game.js';
import * as Q from '../quests.js';
import * as fx from '../fx.js';
import { esc, ic, CHEST, pd, isWk, wkStart, daysBetween, $ } from '../util.js';

export function goalQuest(c, T) {
  const ws = wkStart(T), doneWk = G.allSteps(c).filter(x => x.done && x.done >= ws).length;
  const open = c.goals.map(g => ({ g, s: g.steps.find(x => !x.done), last: g.steps.map(x => x.done).filter(Boolean).sort().pop() || '' }))
    .filter(x => x.s).sort((a, b) => (a.last < b.last ? -1 : a.last > b.last ? 1 : 0));
  const o = open[0];
  if (!o) return `<div class="card goalq ok"><h3>All goal steps done</h3><p class="mut">Add your next steps in Life goals.</p></div>`;
  const gap = o.last ? daysBetween(o.last, T) : null;
  return `<div class="card goalq${doneWk ? ' ok' : ''}">
    <div class="row"><h3 class="sp">${doneWk ? 'Weekly quest complete' : 'Weekly quest: move a life goal forward'}</h3>${ic('crown')}</div>
    <p class="mut small">${esc(o.g.name)}${gap != null ? ` · last step ${gap} day${gap === 1 ? '' : 's'} ago` : ''}${doneWk ? ` · ${doneWk} step${doneWk > 1 ? 's' : ''} this week` : ''}</p>
    <p class="step">${esc(o.s.text)}</p>
    <button class="btn" data-a="step" data-g="${esc(o.g.id)}" data-s="${esc(o.s.id)}">Done · +75 XP</button></div>`;
}

function habitRow(h, d, r) {
  const done = !!d.done[h.id], isReq = r.includes(h), icon = ic(done ? 'check' : (h.icon || 'star'));
  if (h.sched === 'counter') {
    const n = (d.cnt || {})[h.id] || 0;
    return `<div class="habit${n ? ' done' : ''}" data-id="${esc(h.id)}"><span class="hi">${ic(h.icon || 'plus')}</span><span class="nm">${esc(h.name)}<small>${h.xp} XP each</small></span>
      <div class="cnt"><button class="btn sm" data-a="cnt" data-id="${esc(h.id)}" data-n="-1" aria-label="Minus one">${ic('minus')}</button><b>${n}</b><button class="btn sm pri" data-a="cnt" data-id="${esc(h.id)}" data-n="1" aria-label="Plus one">${ic('plus')}</button></div></div>`;
  }
  if (h.kind === 'weight') {
    return `<div class="habit${done ? ' done' : ''}" data-id="${esc(h.id)}"><span class="hi">${icon}</span><span class="nm">${esc(h.name)}${isReq ? '' : ''}<small>${done ? 'Logged ' + d.weight + ' lbs' : h.xp + ' XP'}</small></span>
      <input id="wIn" type="number" step="0.1" inputmode="decimal" placeholder="lbs" aria-label="Weight in pounds" value="${d.weight ?? ''}"><button class="btn sm ${done ? '' : 'pri'}" data-a="wlog">${done ? 'Update' : 'Log'}</button></div>`;
  }
  const extra = h.sched === 'weekly' ? ` · ${G.weekCount(h.id, wkStart(d._T))}/${h.per || 2} this week` : '';
  const xp = done ? d.done[h.id] : h.xp;
  return `<div class="habit${done ? ' done' : ''}" data-a="tog" data-id="${esc(h.id)}" role="button" tabindex="0" aria-pressed="${done}">
    <span class="hi">${icon}</span><span class="nm">${esc(h.name)}<small>${done && xp > h.xp * G.mult() ? 'Critical! ' : ''}${done ? 'Done' : 'Tap to complete'}${extra}</small></span>
    <span class="xp">${done ? '+' : ''}${xp} XP</span></div>`;
}

export function render(el, ctx) {
  const c = ctx.c, T = ctx.T, d = G.day(T); d._T = T;
  const r = G.req(c, T), lv = G.levelInfo(c), todayXP = G.dayXP(G.day(T)), goal = c.dailyGoal || 100;
  const frac = Math.min(1, todayXP / goal), C = 2 * Math.PI * 40;
  const g = G.game(), boostLeft = Math.max(0, (g.boostUntil || 0) - Date.now());
  const groups = [['Every day', h => h.sched === 'daily'], [isWk(T) ? 'Weekdays' : 'Weekdays (optional today)', h => h.sched === 'weekdays'], ['This week', h => h.sched === 'weekly'], ['Count them', h => h.sched === 'counter']];
  const n = r.filter(h => d.done[h.id]).length;
  const qs = Q.questsFor(T);
  el.innerHTML = `
  ${boostLeft ? `<div class="boostbar">${ic('bolt')} Double XP active · ${Math.ceil(boostLeft / 60000)} min left</div>` : ''}
  <section class="hero">
    <div class="ring" aria-label="Daily goal ${todayXP} of ${goal} XP"><svg viewBox="0 0 96 96"><circle cx="48" cy="48" r="40" fill="none" stroke="#0002" stroke-width="10"/><circle cx="48" cy="48" r="40" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - frac)}" style="transition:stroke-dashoffset .8s"/></svg><b>${todayXP}</b><small>/ ${goal} XP</small></div>
    <div>
      <p style="font-weight:800;opacity:.9">${pd(T).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
      <h1>Level ${lv.L}</h1>
      <div class="pbar" style="margin-top:12px"><i style="width:${lv.rest / lv.need * 100}%"></i></div>
      <p class="sub">${lv.gated ? `Boss ahead! Finish a life-goal step to reach level ${lv.L + 1}.${lv.banked ? ` ${lv.banked} XP banked.` : ''}` : `${lv.rest} / ${lv.need} XP to level ${lv.L + 1}`}${todayXP >= goal ? ' · Daily goal hit!' : ''}</p>
    </div>
  </section>
  ${goalQuest(c, T)}
  ${groups.map(([t, f]) => { const hs = c.habits.filter(f); return hs.length ? `<div class="lbl">${t}</div>${hs.map(h => habitRow(h, d, r)).join('')}` : ''; }).join('')}
  <div class="card perfect" style="margin-top:22px"><div class="row"><h3 class="sp" style="margin:0">${d.perfect ? `Perfect Day! +${d.perfect} XP` : `Perfect Day · ${n} of ${r.length}`}</h3>${ic('star')}</div>
    <p class="mut small" style="margin-top:4px">${d.perfect ? 'Every daily habit done. Bonus earned.' : 'Finish every daily habit for a +50% XP bonus.'}</p>
    <div class="pips">${r.map(h => `<i class="${d.done[h.id] ? 'on' : ''}" title="${esc(h.name)}"></i>`).join('')}</div></div>
  <div class="card" style="margin-top:16px"><div class="row"><h3 class="sp" style="margin:0">Daily quests</h3><a href="#quests" style="color:var(--blue);font-weight:800">Open</a></div>
    ${qs.map(q => { const p = Math.min(Q.progress(q, T), q.target), ok = p >= q.target; return `<div class="quest"><div class="qt"><b>${esc(q.label)}</b><div class="pbar sm gold"><i style="width:${p / q.target * 100}%"></i></div></div>${q.claimed ? `<span class="mut small">${esc(Q.rewardText(q.claimed))}</span>` : `<span class="${ok ? 'ready' : ''}" style="display:contents">${CHEST(false, ok ? 'ready' : '')}</span>`}</div>`; }).join('')}</div>
  <p style="margin-top:16px"><a href="#settings" style="color:var(--blue);font-weight:800">Edit habits</a></p>`;
}

export const actions = {
  tog(b, ctx) {
    const T = ctx.T, id = b.dataset.id, h = G.hab(ctx.c, id); if (!h) return;
    const d = G.day(T);
    if (d.done[id]) { delete d.done[id]; G.saveDay(T, d); fx.sfx.undo(); return; }
    const crit = Math.random() < 0.1, x = Math.round(h.xp * (crit ? 2 : 1) * G.mult());
    fx.floatXP(b, (crit ? 'CRIT +' : '+') + x + ' XP', crit);
    crit ? fx.sfx.crit() : fx.sfx.check();
    ctx.act(() => { d.done[id] = x; G.saveDay(T, d); });
  },
  cnt(b, ctx) {
    const T = ctx.T, id = b.dataset.id, h = G.hab(ctx.c, id), n = +b.dataset.n; if (!h) return;
    const d = G.day(T); d.cnt = d.cnt || {};
    const v = Math.max(0, (d.cnt[id] || 0) + n); d.cnt[id] = v;
    if (v) d.done[id] = v * h.xp; else delete d.done[id];
    if (n > 0) { fx.sfx.check(); fx.floatXP(b, '+' + h.xp + ' XP'); } else fx.sfx.undo();
    ctx.act(() => G.saveDay(T, d));
  },
  wlog(b, ctx) {
    const inp = $('#wIn'), v = parseFloat(inp && inp.value);
    if (!(v > 0 && v < 1500)) { fx.toast('Type your weight first.'); inp && inp.focus(); return; }
    inp.blur();
    const T = ctx.T, d = G.day(T), first = !d.done.weigh, h = G.hab(ctx.c, 'weigh');
    d.weight = v;
    if (first) { const x = Math.round((h?.xp || 5) * G.mult()); d.done.weigh = x; fx.sfx.check(); fx.floatXP(b, '+' + x + ' XP'); }
    ctx.act(() => G.saveDay(T, d));
    if (!first) fx.toast('Weight updated.');
  },
  step(b, ctx) { ctx.stepDone(b.dataset.g, b.dataset.s, true); },
};
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'wIn') document.querySelector('[data-a=wlog]')?.click();
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.habit[data-a=tog]')) { e.preventDefault(); e.target.click(); }
});
