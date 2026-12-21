import * as G from '../game.js';
import * as Q from '../quests.js';
import * as fx from '../fx.js';
import { esc, ic, CHEST, pd, isWk, wkStart, daysBetween, addD, today as realToday, $ } from '../util.js';
import * as S from '../store.js';
import { chestMoment } from './path.js';
import * as Urge from '../urge.js';
import * as Rt from '../routine.js';
import * as Sick from '../sick.js';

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

const FACE = i => { const m = ['M8 16.5q4-3.5 8 0', 'M8.5 16q3.5-1.5 7 0', 'M8.5 15.5h7', 'M8.5 14.5q3.5 2 7 0', 'M8 14q4 4 8 0'][i];
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M9 9.5h.01M15 9.5h.01" stroke-width="2.6"/><path d="${m}"/></svg>`; };

function trackerCard(h, d) {
  const done = !!d.done[h.id], nm = esc(h.name);
  if (h.kind === 'sleep') {
    const v = d.sleep ?? 8, t = G.sleepTarget(d._T), r = d.sleep ? G.sleepXP(d.sleep) : null;
    return `<div class="trk${done ? ' done' : ''}"><div class="row"><span class="hi">${ic(done ? 'check' : 'moon')}</span>
      <div class="sp"><b>${nm}</b><small>Healthy range ${G.SLEEP_LO}–${G.SLEEP_HI} h${t ? ` · This week's goal: ${t} h or less` : ''}</small></div><b class="slv" id="slv">${v} h</b></div>
      <input type="range" class="slide" id="slIn" min="4" max="14" step="0.5" value="${v}" aria-label="Hours slept">
      <div class="sticks"><span>4</span><span>7</span><span>9</span><span>14</span></div>
      <div class="row" style="margin-top:8px"><small class="sp ${r && r.xp === 15 ? 'good' : 'mut'}">${r ? `${r.label} · +${(d.done.sleep || 0) + (d.done.sleepgoal || 0)} XP` : 'Slide to how long you slept, then log it.'}</small>
      <button class="btn sm ${done ? '' : 'pri'}" data-a="sleep">${done ? 'Update' : 'Log'}</button></div></div>`;
  }
  if (h.kind === 'rating') {
    const pick = G.EAT.find(e => e.v === d.eat);
    return `<div class="trk${done ? ' done' : ''}"><div class="row"><span class="hi">${ic(done ? 'check' : 'leaf')}</span>
      <div class="sp"><b>${nm}</b><small>${pick ? (pick.msg || `Nice. +${d.done[h.id]} XP`) : 'How did eating go today? Every answer earns XP.'}</small></div></div>
      <div class="rate">${G.EAT.map(e => `<button class="btn sm${d.eat === e.v ? (e.v >= 3 ? ' pri' : ' blue') : ''}" data-a="eat" data-v="${e.v}">${e.label}</button>`).join('')}</div></div>`;
  }
  if (h.kind === 'mood') {
    return `<div class="trk${done ? ' done' : ''}"><div class="row"><span class="hi">${ic(done ? 'check' : 'smile')}</span>
      <div class="sp"><b>${nm}</b><small>${d.mood ? `Feeling ${G.MOODS[d.mood - 1].toLowerCase()} today. Thanks for checking in.` : 'How did today feel overall?'}</small></div></div>
      <div class="faces">${G.MOODS.map((m, i) => `<button class="face m${i + 1}${d.mood === i + 1 ? ' on' : ''}" data-a="mood" data-v="${i + 1}" aria-label="${m}" title="${m}">${FACE(i)}<span>${m}</span></button>`).join('')}</div>
      ${d.mood ? `<p class="small mut" style="margin:12px 0 6px;font-weight:800">What was today like? (optional)</p><div class="tags">${(G.cfg().tags || []).map(t => `<button class="chip tag${(d.tags || []).includes(t) ? ' on' : ''}" data-a="tag" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}</div>`;
  }
  if (h.kind === 'clean') {
    const ci = G.cleanInfo(d._T), urges = (d.cnt || {}).urge || 0;
    const body = d.clean === 'y'
      ? `<p class="good small" style="margin:10px 0 0">Logged clean today. +${d.done[h.id]} XP <button class="lnk" data-a="cleanUndo">Change</button></p>`
      : d.clean === 'slip'
        ? `<p class="small" style="margin:10px 0 6px">Thanks for being honest. ${ci.total ? `Your ${ci.total} clean day${ci.total > 1 ? 's' : ''} still count` : 'Tomorrow is day one'}. <button class="lnk" data-a="cleanUndo">Change</button></p>
           <textarea id="cleanNote" rows="2" placeholder="Optional, private: what led up to it? (helps spot patterns)">${esc(d.note || '')}</textarea>`
        : `<div class="row" style="gap:10px;margin-top:12px;flex-wrap:wrap"><button class="btn pri sp" data-a="clean">Stayed clean today · +${h.xp} XP</button><button class="btn" data-a="slip">I slipped</button></div>`;
    return `<div class="trk clean${done ? ' done' : ''}"><div class="row"><span class="hi">${ic('shield')}</span>
      <div class="sp"><b>${nm}</b><small>Best ${ci.best} · ${ci.total} total${ci.cur ? ` · next milestone: day ${ci.next}` : ''}</small></div>
      <div class="cday"><b>${ci.cur}</b><small>day${ci.cur === 1 ? '' : 's'}</small></div></div>
      ${body}
      <div class="row" style="margin-top:12px"><small class="mut sp">Riding out an urge is the hardest part, and it earns XP. ${urges ? `<b class="good">${urges} today</b>` : ''}</small><button class="btn sm blue" data-a="urgeOpen">Having an urge?</button></div></div>`;
  }
  return '';
}

function wakeCard(c, d, T) {
  const goal = c.wake?.goal || '09:00', g = G.game();
  const ask = G.wakeWeek(T, goal) >= 5 && g.wakeAsk !== wkStart(T) && G.toMin(goal) > 360;
  const next = G.fromMin(G.toMin(goal) - 15);
  const body = d.wake
    ? `<small class="${G.wakeOnTime(d.wake, goal) ? 'good' : 'mut'}">Up at ${G.fmtTime(d.wake)}. ${G.wakeOnTime(d.wake, goal) ? 'On time!' : `Logged. Tomorrow, aim for ${G.fmtTime(goal)}.`} +${d.done.wake} XP <button class="lnk" data-a="wakeUndo">Change</button></small>`
    : `<small>Goal: up by ${G.fmtTime(goal)} · +15 XP on time</small>`;
  return `<div class="trk${d.wake ? ' done' : ''}"><div class="row"><span class="hi">${ic(d.wake ? 'check' : 'sun')}</span><div class="sp"><b>Wake up</b>${body}</div>
    ${d.wake ? '' : `<button class="btn pri" data-a="wake">I'm up</button>`}</div>
    ${ask ? `<div class="row offer"><small class="sp"><b>5 on-time mornings this week!</b> Move your goal to ${G.fmtTime(next)}?</small><button class="btn sm blue" data-a="wakeStep">Move it</button><button class="btn sm" data-a="wakeKeep">Keep</button></div>` : ''}</div>`;
}

function habitRow(h, d, r) {
  if (G.isTracker(h)) return trackerCard(h, d);
  const done = !!d.done[h.id], isReq = r.includes(h), icon = ic(done ? 'check' : (h.icon || 'star'));
  if (h.sched === 'counter') {
    const n = (d.cnt || {})[h.id] || 0;
    return `<div class="habit${n ? ' done' : ''}" data-id="${esc(h.id)}"><span class="hi">${ic(h.icon || 'plus')}</span><span class="nm">${esc(h.name)}<small>${h.xp} XP each</small></span>
      <div class="cnt"><button class="btn sm" data-a="cnt" data-id="${esc(h.id)}" data-n="-1" aria-label="Minus one">${ic('minus')}</button><b>${n}</b><button class="btn sm pri" data-a="cnt" data-id="${esc(h.id)}" data-n="1" aria-label="Plus one">${ic('plus')}</button></div></div>`;
  }
  if (h.kind === 'weight') {
    return `<div class="habit${done ? ' done' : ''}" data-id="${esc(h.id)}"><span class="hi">${icon}</span><span class="nm">${esc(h.name)}${isReq ? '' : ''}<small>${done ? 'Logged ' + d.weight + ' lbs' + trend(d._T) : h.xp + ' XP'}</small></span>
      <input id="wIn" type="number" step="0.1" inputmode="decimal" placeholder="lbs" aria-label="Weight in pounds" value="${d.weight ?? ''}"><button class="btn sm ${done ? '' : 'pri'}" data-a="wlog">${done ? 'Update' : 'Log'}</button></div>`;
  }
  const extra = h.sched === 'weekly' ? ` · ${G.weekCount(h.id, wkStart(d._T))}/${h.per || 2} this week` : '';
  const xp = done ? d.done[h.id] : h.xp;
  return `<div class="habit${done ? ' done' : ''}" data-a="tog" data-id="${esc(h.id)}" role="button" tabindex="0" aria-pressed="${done}">
    <span class="hi">${icon}</span><span class="nm">${esc(h.name)}${G.focusMult(h.id, d._T) > 1 ? ` <span class="focus" title="This week's focus: 1.5x XP">${ic('star')} Focus</span>` : ''}${!done && G.bounceFor(h, d._T) ? ' <span class="bounce">Bounce back +5</span>' : ''}<small>${done && xp > h.xp * G.mult() ? 'Critical! ' : ''}${done ? 'Done' : 'Tap to complete'}${extra}</small></span>
    <span class="xp">${done ? '+' : ''}${xp} XP</span></div>`;
}

function trend(T) { if (G.weightHeld(T)) return ' · Kept out of your trend while your body recovers'; const b = G.bodyInfo(); return b.n >= 3 && b.start ? (b.down > 0 ? ` · Trend: down ${b.down}` : ' · Trend: holding steady') : ''; }
function routineCards(c, d) {
  const late = new Date().getHours() >= 15, rs = (c.routines || []).filter(r => Rt.routineHabits(r, c).length).sort((a, b) => (late ? (a.id === 'pm' ? -1 : 1) : (a.id === 'am' ? -1 : 1)));
  if (!rs.length) return '';
  return `<div class="rts">${rs.map(r => { const [n, of] = Rt.routineDone(r, d, c), all = n === of;
    return `<button class="rtc${all ? ' done' : ''}" data-a="rtOpen" data-id="${esc(r.id)}"><span class="hi">${ic(all ? 'check' : r.id === 'pm' ? 'moon' : 'sun')}</span><span class="sp"><b>${esc(r.name)}</b><small>${all ? (d.done['routine:' + r.id] ? 'Done · +10 XP bonus' : 'All done') : `${n} of ${of} · Start`}</small></span><span class="pring" style="--p:${of ? n / of * 100 : 0}"></span></button>`; }).join('')}</div>`;
}
// ---------- sick days ----------
let sickAll = false; // on a sick day: show the normal habit list anyway
function sickCard(ep, d, T) {
  const n = daysBetween(ep.from, T) + 1, open = !ep.to;
  return `<div class="trk sickc"><div class="row"><span class="hi">${ic('sick')}</span><div class="sp"><b>${open ? `Sick day${n > 1 ? ' ' + n : ''}` : 'On the mend'}</b><small>${esc(G.sickText(ep))}${ep.note ? ' · ' + esc(ep.note) : ''}</small></div></div>
    <p class="small" style="margin:10px 0 12px">${open ? 'Your streak is paused. The only job today is getting better.' : 'Rest tonight. Tomorrow is an easy day to ease back in.'}</p>
    <div class="row" style="gap:8px;flex-wrap:wrap">${open ? '<button class="btn pri sp" data-a="sickBetter">Feeling better</button>' : ''}<button class="btn${open ? '' : ' sp'}" data-a="sickEdit" data-id="${esc(ep.id)}">Edit</button></div></div>
  <div class="lbl">Recovery</div>${G.RECOVER.map(r => { const on = !!d.done[r.id]; return `<div class="habit${on ? ' done' : ''}" data-a="rcTog" data-id="${r.id}" role="button" tabindex="0" aria-pressed="${on}"><span class="hi">${ic(on ? 'check' : r.icon)}</span><span class="nm">${r.name}<small>${on ? 'Done' : r.sub}</small></span><span class="xp">+${on ? d.done[r.id] : 10} XP</span></div>`; }).join('')}`;
}
function sickExtras(c, d, T) {
  if (G.sickOn(T)) return '';
  const last = G.sickEps().filter(e => e.to).pop(), drop = G.bigDrop(T);
  if (G.easeDay(T)) return `<div class="trk sickc"><div class="row"><span class="hi">${ic('sun')}</span><div class="sp"><b>Welcome back</b><small>Easy day: ${Math.ceil(G.req(c, T).length * 0.3)} check-offs keep your streak. Skip hard workouts until you're eating and drinking normally.</small></div></div>
    <button class="lnk" data-a="sickEdit" data-id="${esc(last.id)}" style="margin-top:10px">Still sick? Edit</button></div>`;
  if (drop) return `<div class="trk sickc"><div class="row"><span class="hi">${ic('scale')}</span><div class="sp"><b>Down ${drop.lbs} lbs since ${drop.since === addD(T, -1) ? 'yesterday' : pd(drop.since).toLocaleDateString(undefined, { weekday: 'long' })}</b><small>A drop that fast is mostly water. Were you sick? Logging it keeps it out of your trend.</small></div></div>
    <div class="row" style="gap:8px;margin-top:12px"><button class="btn blue sp" data-a="sickLog" data-from="${drop.since}">I was sick</button><button class="btn" data-a="dropNo">No</button></div></div>`;
  return '';
}
function photoCard(T) {
  const due = G.photoDue(T); if (!due) return '';
  const t = due.why === '5lb' ? `You're down ${due.lb} lbs!` : due.why === 'first' ? 'Take your Day 1 photos' : 'Progress photo day';
  const sub = due.why === '5lb' ? 'Milestone photo unlocked. Capture it.' : due.why === 'first' ? 'The most valuable photo of the whole journey. Only you can see it.' : 'Two weeks since your last set. 3 quick photos, +30 XP.';
  return `<div class="trk photo-due"><div class="row"><span class="hi">${ic('camera')}</span><div class="sp"><b>${t}</b><small>${sub}</small></div></div>
    <div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap"><a class="btn pri sp" href="#body" data-a="photoGo">Take now</a><button class="btn sm" data-a="photoSnooze">Tomorrow</button>${due.why === 'first' ? '' : '<button class="btn sm ghost" data-a="photoSkip">Skip this one</button>'}</div></div>`;
}

export function render(el, ctx) {
  const c = ctx.c, T = ctx.T, d = G.day(T); d._T = T;
  const r = G.req(c, T), lv = G.levelInfo(), todayXP = G.dayXP(G.day(T)), goal = c.dailyGoal || 100;
  const frac = Math.min(1, todayXP / goal), C = 2 * Math.PI * 40;
  const g = G.game(), boostLeft = Math.max(0, (g.boostUntil || 0) - Date.now());
  const evening = new Date().getHours() >= 18 || T < realToday();
  const tr = k => h => G.isTracker(h) && k.includes(h.kind);
  const eve = ['Evening check-in', tr(['rating', 'mood', 'clean'])];
  const groups = [...(evening ? [eve] : []), ['Morning', tr(['sleep']), 'wake'], ['Every day', h => h.sched === 'daily' && !G.isTracker(h)], [isWk(T) ? 'Weekdays' : 'Weekdays (optional today)', h => h.sched === 'weekdays'], ['This week', h => h.sched === 'weekly'], ['Count them', h => h.sched === 'counter'], ['Bonus (optional)', h => h.sched === 'bonus'], ...(evening ? [] : [eve])];
  const n = r.filter(h => d.done[h.id]).length;
  const qs = Q.questsFor(T), ep = G.sickOn(T), rest = ep && !sickAll;
  if (rest) groups.splice(0, groups.length, ['If you feel up to it', h => h.kind === 'weight' || h.kind === 'mood' || h.kind === 'clean' || h.kind === 'sleep']);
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
  ${ep ? sickCard(ep, d, T) : sickExtras(c, d, T)}
  ${rest ? '' : `${routineCards(c, d)}
  ${ep ? '' : photoCard(T)}
  ${goalQuest(c, T)}`}
  ${groups.map(([t, f, w]) => { const hs = c.habits.filter(f); return hs.length || w ? `<div class="lbl">${t}</div>${w ? wakeCard(c, d, T) : ''}${hs.map(h => habitRow(h, d, r)).join('')}` : ''; }).join('')}
  ${ep ? `<p style="margin-top:16px"><button class="lnk" data-a="sickAll">${rest ? 'Show my normal habits' : 'Hide my normal habits'}</button></p>` : ''}
  ${rest ? '' : `<div class="card perfect" style="margin-top:22px"><div class="row"><h3 class="sp" style="margin:0">${d.perfect ? `Perfect Day! +${d.perfect} XP` : `Perfect Day · ${n} of ${r.length}`}</h3>${ic('star')}</div>
    <p class="mut small" style="margin-top:4px">${d.perfect ? 'Every daily habit done. Bonus earned.' : 'Finish every daily habit for a +50% XP bonus.'}</p>
    <div class="pips">${r.map(h => `<i class="${d.done[h.id] ? 'on' : ''}" title="${esc(h.name)}"></i>`).join('')}</div></div>
  <div class="card" style="margin-top:16px"><div class="row"><h3 class="sp" style="margin:0">Daily quests</h3><a href="#quests" style="color:var(--blue);font-weight:800">Open</a></div>
    ${qs.map(q => { const p = Math.min(Q.progress(q, T), q.target), ok = p >= q.target; return `<div class="quest"><div class="qt"><b>${esc(q.label)}</b><div class="pbar sm gold"><i style="width:${p / q.target * 100}%"></i></div></div>${q.claimed ? `<span class="mut small">${esc(Q.rewardText(q.claimed))}</span>` : `<span class="${ok ? 'ready' : ''}" style="display:contents">${CHEST(false, ok ? 'ready' : '')}</span>`}</div>`; }).join('')}</div>`}
  ${ep ? '' : '<p style="margin-top:16px"><button class="lnk" data-a="sickLog">Feeling sick? Log it</button></p>'}
  <p style="margin-top:16px"><a href="#settings" style="color:var(--blue);font-weight:800">Edit habits</a></p>`;
}

export const actions = {
  tog(b, ctx) {
    const T = ctx.T, id = b.dataset.id, h = G.hab(ctx.c, id); if (!h) return;
    const d = G.day(T);
    if (d.done[id]) { delete d.done[id]; delete d.done['bounce:' + id]; G.saveDay(T, d); fx.sfx.undo(); return; }
    const crit = Math.random() < 0.1, x = Math.round(h.xp * (crit ? 2 : 1) * G.mult() * G.focusMult(id, T));
    fx.floatXP(b, (crit ? 'CRIT +' : '+') + x + ' XP', crit);
    crit ? fx.sfx.crit() : fx.sfx.check();
    const bounce = G.bounceFor(h, T) && !d.done['bounce:' + id];
    ctx.act(() => { d.done[id] = x; if (bounce) d.done['bounce:' + id] = Math.round(5 * G.mult()); G.saveDay(T, d); });
    if (bounce) fx.toast('Never miss twice. Back on track! +5');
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
    milestoneCheck(ctx);
  },
};
// After any weigh-in: pay a newly reached 5-lb milestone (7-day average).
export function milestoneCheck(ctx) {
    const lb = G.weightMilestone();
    if (lb) {
      G.addCoins(100, `Down ${lb} lbs`); const r = Q.openChest('path', 'wt' + lb);
      fx.moment({ kind: 'gold', title: `Down ${lb} lbs!`, sub: 'Your 7-day average just crossed a milestone. That is real change.', art: `<div class="art">${ic('scale')}</div>`,
        stats: [{ label: 'Coins', value: 100, prefix: '+', color: 'var(--gold-d)' }, { label: 'Chest', value: Q.rewardText(r), color: 'var(--orange)' }],
        extra: '<p class="mut" style="margin:-6px 0 18px">Milestone photo unlocked. Find it on Today.</p>', sound: fx.sfx.perfect, confetti: true, then: () => ctx.rerender() });
    }
}
Object.assign(actions, {
  sickLog(b, ctx) { Sick.open(b.dataset.from ? { from: b.dataset.from, to: ctx.T } : null); },
  sickEdit(b) { const ep = G.sickEps().find(x => x.id === b.dataset.id); if (ep) Sick.open(ep); },
  sickBetter() { sickAll = false; Sick.better(); },
  sickAll(b, ctx) { sickAll = !sickAll; ctx.rerender(); },
  dropNo(b, ctx) { const d = G.day(ctx.T); d.wAsk = 1; G.saveDay(ctx.T, d); fx.toast('Got it. Your 7-day average smooths it out.'); },
  rcTog(b, ctx) {
    const T = ctx.T, d = G.day(T), id = b.dataset.id;
    if (d.done[id]) { delete d.done[id]; G.saveDay(T, d); fx.sfx.undo(); return; }
    const x = Math.round(10 * G.mult()); fx.floatXP(b, `+${x} XP`); fx.sfx.check();
    ctx.act(() => { d.done[id] = x; G.saveDay(T, d); });
  },
  rtOpen(b, ctx) { const r = (ctx.c.routines || []).find(x => x.id === b.dataset.id); if (r) Rt.open(r, ctx); },
  photoGo(b, ctx) { ctx.go('body'); },
  photoSnooze(b, ctx) { const p = G.photos(); p.snooze = addD(ctx.T, 1); S.put('photos/main', p); fx.toast('Tomorrow it is.'); ctx.rerender(); },
  photoSkip(b, ctx) { const p = G.photos(); p.snooze = addD(ctx.T, G.PHOTO_EVERY); delete p.milestone; S.put('photos/main', p); fx.toast('Skipped. Next one in 2 weeks.'); ctx.rerender(); },
  step(b, ctx) { ctx.stepDone(b.dataset.g, b.dataset.s, true); },
  sleep(b, ctx) {
    const T = ctx.T, d = G.day(T), v = parseFloat($('#slIn')?.value), first = !d.done.sleep;
    if (!(v >= 4 && v <= 14)) return;
    const tgt = G.sleepTarget(T), r = G.sleepXP(v), m = G.mult();
    d.sleep = v; d.done.sleep = Math.round(r.xp * m);
    if (tgt && v <= tgt) d.done.sleepgoal = Math.round(10 * m); else delete d.done.sleepgoal;
    fx.sfx.check(); fx.floatXP(b, `+${d.done.sleep + (d.done.sleepgoal || 0)} XP`);
    ctx.act(() => G.saveDay(T, d));
    fx.toast(tgt && v <= tgt ? `Closer than last week! Hit your ${tgt} h goal. +10 bonus` : first ? r.label : 'Sleep updated.');
  },
  eat(b, ctx) {
    const T = ctx.T, d = G.day(T), e = G.EAT.find(x => x.v === +b.dataset.v); if (!e) return;
    const first = !d.done.eat; d.eat = e.v; d.done.eat = Math.round(e.xp * G.mult());
    fx.sfx.check(); if (first) fx.floatXP(b, '+' + d.done.eat + ' XP');
    ctx.act(() => G.saveDay(T, d));
    if (e.msg) fx.toast(e.msg);
  },
  mood(b, ctx) {
    const T = ctx.T, d = G.day(T), first = !d.done.mood; d.mood = +b.dataset.v; d.done.mood = Math.round(5 * G.mult());
    fx.sfx.check(); if (first) fx.floatXP(b, '+' + d.done.mood + ' XP');
    ctx.act(() => G.saveDay(T, d));
  },
  clean(b, ctx) {
    const T = ctx.T, d = G.day(T), h = G.hab(ctx.c, 'clean') || { xp: 20, name: 'Clean streak' };
    d.clean = 'y'; d.done.clean = Math.round(h.xp * G.mult()); delete d.note;
    fx.sfx.check(); fx.floatXP(b, '+' + d.done.clean + ' XP');
    ctx.act(() => G.saveDay(T, d));
    const ci = G.cleanInfo(T), g = G.game(), key = 'clean:' + T;
    if (G.isMilestone(ci.cur) && !g.chests[key]) {
      const rw = Q.openChest('path', key), coins = Math.min(200, ci.cur * 5 + 5);
      G.addCoins(coins, `${ci.cur}-day milestone`); fx.toast(`+${coins} coins for your milestone`);
      chestMoment(rw, ci.cur === 1 ? 'Day 1. The start of something.' : `${ci.cur} days strong!`);
    }
  },
  slip(b, ctx) {
    const T = ctx.T, d = G.day(T), before = G.cleanInfo(T);
    d.clean = 'slip'; d.done.clean = 5;
    ctx.act(() => G.saveDay(T, d));
    fx.moment({ kind: 'blue', title: 'Thanks for being honest', sub: before.cur ? `You were on a ${before.cur}-day run. That progress is real, and your total keeps every day.` : 'Logging it is how patterns get beaten. Tomorrow is a fresh start.',
      art: `<div class="art" style="color:var(--blue)">${ic('shield', 'art')}</div>`,
      stats: [{ label: 'Total clean days', value: before.total }, { label: 'Best streak', value: before.best }, { label: 'Honesty XP', value: 5, prefix: '+' }],
      button: 'Start again tomorrow', sound: fx.sfx.tap });
  },
  cleanUndo(b, ctx) {
    const T = ctx.T, d = G.day(T); delete d.clean; delete d.done.clean; delete d.note;
    fx.sfx.undo(); ctx.act(() => G.saveDay(T, d));
  },
  wake(b, ctx) {
    const T = ctx.T, d = G.day(T), now = new Date(), t = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const goal = ctx.c.wake?.goal || '09:00', ok = G.wakeOnTime(t, goal);
    d.wake = t; d.done.wake = Math.round((ok ? 15 : 5) * G.mult());
    fx.sfx.check(); fx.floatXP(b, '+' + d.done.wake + ' XP');
    ctx.act(() => G.saveDay(T, d));
    fx.toast(ok ? 'Up on time. Great start.' : 'Logged. Getting up at all is a win.');
  },
  wakeUndo(b, ctx) { const T = ctx.T, d = G.day(T); delete d.wake; delete d.done.wake; fx.sfx.undo(); ctx.act(() => G.saveDay(T, d)); },
  wakeStep(b, ctx) {
    const c = G.cfg(), nx = G.fromMin(G.toMin(c.wake?.goal || '09:00') - 15); c.wake = { ...(c.wake || {}), goal: nx };
    if (c.remind?.wake) c.remind.wake.t = nx;
    G.saveCfg(c); const g = G.game(); g.wakeAsk = wkStart(ctx.T); G.saveGame(g);
    fx.sfx.level(); fx.toast(`New wake goal: ${G.fmtTime(nx)}`);
  },
  wakeKeep(b, ctx) { const g = G.game(); g.wakeAsk = wkStart(ctx.T); G.saveGame(g); fx.toast('Goal kept. Consistency is the win.'); },
  tag(b, ctx) {
    const T = ctx.T, d = G.day(T), t = b.dataset.t; d.tags = d.tags || [];
    d.tags = d.tags.includes(t) ? d.tags.filter(x => x !== t) : [...d.tags, t];
    fx.sfx.tap(); G.saveDay(T, d);
  },
  urgeOpen(b, ctx) { Urge.open(G.cfg().reasons || []); },
  urgeWin(b, ctx) {
    const T = ctx.T, d = G.day(T); d.cnt = d.cnt || {};
    d.cnt.urge = (d.cnt.urge || 0) + 1; d.done.urge = (d.done.urge || 0) + Math.round(10 * G.mult());
    d.urgeH = [...(d.urgeH || []), new Date().getHours()];
    Urge.close(); fx.sfx.crit();
    ctx.act(() => G.saveDay(T, d));
    fx.moment({ kind: 'blue', title: 'Urge beaten', sub: 'That is the real win. Every one you ride out makes the next one weaker.', art: `<div class="art" style="color:var(--teal)">${ic('shield', 'art')}</div>`,
      stats: [{ label: 'Today', value: d.cnt.urge }, { label: 'XP', value: Math.round(10 * G.mult()), prefix: '+' }], confetti: true, sound: fx.sfx.perfect });
  },
  urgeClose() { Urge.close(); },
  focus(b, ctx) {
    const g = G.game(); g.focus = { week: b.dataset.w || wkStart(ctx.T), id: b.dataset.id }; G.saveGame(g); fx.toast('Focus set: 1.5x XP on it all week.');
    document.querySelectorAll('[data-a=focus]').forEach(x => x.classList.toggle('pri', x === b));
    fx.sfx.tap();
    const m = b.closest('#moment') && document.querySelector('#mbtn'); // picked from the weekly review: that's the last step, so move on
    if (m) setTimeout(() => { if (m.isConnected) m.click(); }, 600);
  },
  urge(b, ctx) {
    const T = ctx.T, d = G.day(T); d.cnt = d.cnt || {};
    d.cnt.urge = (d.cnt.urge || 0) + 1; d.done.urge = (d.done.urge || 0) + Math.round(10 * G.mult());
    fx.sfx.crit(); fx.floatXP(b, '+' + Math.round(10 * G.mult()) + ' XP', true);
    ctx.act(() => G.saveDay(T, d));
    if (d.cnt.urge === 1) fx.toast('Urge beaten. That is the real win.');
  },
});
document.addEventListener('input', e => { if (e.target.id === 'slIn') { const o = document.getElementById('slv'); if (o) o.textContent = e.target.value + ' h'; } });
document.addEventListener('change', e => {
  if (e.target.id === 'slIn') e.target.blur();
  if (e.target.id === 'cleanNote') { const T = realToday(), d = G.day(T); if (d.clean === 'slip') { d.note = e.target.value.trim(); G.saveDay(T, d); fx.toast('Note saved privately.'); } }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'wIn') document.querySelector('[data-a=wlog]')?.click();
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.habit[data-a=tog],.habit[data-a=rcTog]')) { e.preventDefault(); e.target.click(); }
});
