// Money: paychecks, savings goals and a weekly check-in. Simple on purpose: no logging every purchase.
import * as G from '../game.js';
import * as S from '../store.js';
import * as fx from '../fx.js';
import { esc, ic, uid, fmtD, wkStart, clone, $ } from '../util.js';

const M0 = { paychecks: [], goals: [], checks: {} };
export const money = () => ({ ...clone(M0), ...clone(S.get('money/main') || {}) });
const save = m => S.put('money/main', m);
const $$$ = n => '$' + (Math.round(n * 100) / 100).toLocaleString(undefined, { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const CHECK = [{ v: 3, label: 'Great', xp: 20 }, { v: 2, label: 'Okay', xp: 15 }, { v: 1, label: 'Overspent', xp: 15, msg: 'Thanks for being honest. Noticing is how next week goes better.' }];

export function render(el, ctx) {
  const c = ctx.c, T = ctx.T;
  if (!c.money) {
    el.innerHTML = `<h1 style="margin-bottom:12px">Money</h1><div class="card"><h3>Turn this on when you start a job</h3>
      <p class="mut" style="margin:8px 0 14px">Log paychecks, build savings goals like an emergency fund, and do a quick weekly money check-in. All of it earns XP.</p>
      <button class="btn pri" data-a="moneyOn">Turn on Money</button></div>`;
    return;
  }
  const m = money(), mo = T.slice(0, 7), ws = wkStart(T), ck = m.checks[ws];
  const monthPay = m.paychecks.filter(p => p.date.slice(0, 7) === mo).reduce((a, p) => a + p.amt, 0);
  const saved = m.goals.reduce((a, g) => a + g.saved, 0);
  el.innerHTML = `<h1 style="margin-bottom:16px">Money</h1>
  <div class="stats">
    <div class="stat" style="color:var(--good)">${ic('bolt')}<div><b>${$$$(monthPay)}</b><span>earned this month</span></div></div>
    <div class="stat" style="color:var(--blue)">${ic('goal')}<div><b>${$$$(saved)}</b><span>saved in goals</span></div></div>
  </div>
  <div class="lbl">Weekly check-in</div>
  <div class="trk${ck ? ' done' : ''}"><div class="row"><span class="hi">${ic(ck ? 'check' : 'chart')}</span><div class="sp"><b>How was spending this week?</b>
    <small>${ck ? (CHECK.find(x => x.v === ck.v).msg || `Logged. +${ck.xp} XP`) : 'Two minutes, every answer earns XP.'}</small></div></div>
    <div class="rate" style="grid-template-columns:repeat(3,1fr)">${CHECK.map(x => `<button class="btn sm${ck?.v === x.v ? (x.v >= 2 ? ' pri' : ' blue') : ''}" data-a="mcheck" data-v="${x.v}">${x.label}</button>`).join('')}</div></div>
  <div class="lbl">Savings goals</div>
  ${m.goals.map(g => { const p = Math.min(100, g.saved / g.target * 100), done = g.saved >= g.target;
    return `<div class="trk${done ? ' done' : ''}"><div class="row"><span class="hi">${ic(done ? 'crown' : 'goal')}</span><div class="sp"><b>${esc(g.name)}</b><small>${$$$(g.saved)} of ${$$$(g.target)}${done ? ' · Goal reached!' : ''}</small></div>
      <button class="btn ghost sm" data-a="delMGoal" data-id="${g.id}" aria-label="Remove ${esc(g.name)}">${ic('x')}</button></div>
      <div class="pbar" style="margin:12px 0"><i style="width:${p}%;background:var(--good)"></i></div>
      ${done ? '' : `<div class="addrow"><input id="dep_${g.id}" type="number" inputmode="decimal" min="1" placeholder="Amount" aria-label="Amount to add"><button class="btn blue" data-a="deposit" data-id="${g.id}">Add to savings</button></div>`}</div>`; }).join('')}
  <div class="card"><h3 style="margin-bottom:10px">New savings goal</h3><div class="addrow"><input id="mgName" placeholder="e.g. Emergency fund, car" aria-label="Goal name">
    <input id="mgTarget" type="number" inputmode="decimal" placeholder="$ target" aria-label="Target amount" style="max-width:120px"><button class="btn pri" data-a="addMGoal">Add</button></div>
    ${m.goals.length ? '' : '<p class="mut small" style="margin-top:10px">A good first goal: a $1,000 emergency fund.</p>'}</div>
  <div class="lbl">Paychecks</div>
  <div class="card"><div class="addrow"><input id="payAmt" type="number" inputmode="decimal" placeholder="Amount, e.g. 850" aria-label="Paycheck amount"><input id="payDate" type="date" value="${T}" aria-label="Paycheck date" style="max-width:170px"><button class="btn pri" data-a="addPay">Log · +25 XP</button></div>
    ${m.paychecks.slice(-6).reverse().map(p => `<div class="row" style="padding:8px 0 0"><span class="sp" style="font-weight:800;color:var(--head)">${$$$(p.amt)}</span><span class="small mut">${fmtD(p.date)}</span><button class="lnk" data-a="delPay" data-id="${p.id}" style="margin-left:10px">Remove</button></div>`).join('')}</div>
  <p class="mut small" style="margin-top:14px">Want a daily "No-spend day" check-off? Add it as a habit in Settings and set it to Bonus (optional), so it never costs you a Perfect Day.</p>`;
}

export const actions = {
  moneyOn() { const c = G.cfg(); c.money = true; G.saveCfg(c); fx.sfx.level(); },
  mcheck(b, ctx) {
    const m = money(), ws = wkStart(ctx.T), x = CHECK.find(k => k.v === +b.dataset.v), first = !m.checks[ws];
    m.checks[ws] = { v: x.v, xp: x.xp, at: ctx.T }; save(m);
    if (first) { fx.sfx.check(); fx.floatXP(b, '+' + x.xp + ' XP'); ctx.act(() => G.award(ctx.T, 'mcheck:' + ws, x.xp)); } else fx.sfx.tap();
    if (x.msg) fx.toast(x.msg);
  },
  addMGoal() {
    const n = $('#mgName'), t = $('#mgTarget'), name = n.value.trim(), target = +t.value;
    if (!name) { n.focus(); return; } if (!(target > 0)) { t.focus(); return; }
    const m = money(); m.goals.push({ id: uid(), name, target, saved: 0 }); document.activeElement?.blur(); save(m); fx.sfx.tap();
  },
  delMGoal(b) { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.innerHTML = '?'; return; } const m = money(); m.goals = m.goals.filter(g => g.id !== b.dataset.id); save(m); },
  deposit(b, ctx) {
    const inp = $('#dep_' + b.dataset.id), amt = +inp?.value; if (!(amt > 0)) { inp?.focus(); return; }
    const m = money(), g = m.goals.find(x => x.id === b.dataset.id); if (!g) return;
    const was = g.saved >= g.target; g.saved = Math.round((g.saved + amt) * 100) / 100; inp.value = ''; inp.blur(); save(m);
    const xp = Math.max(1, Math.min(50, Math.floor(amt / 5)));
    fx.sfx.check(); fx.floatXP(b, '+' + xp + ' XP');
    ctx.act(() => G.award(ctx.T, 'save:' + uid(), xp));
    if (!was && g.saved >= g.target) {
      G.addCoins(200, `Reached savings goal: ${g.name}`);
      fx.moment({ kind: 'gold', title: 'Savings goal reached!', sub: `${g.name}: ${$$$(g.target)}. Future you says thanks.`, art: `<div class="art" style="color:var(--good)">${ic('crown', 'art')}</div>`,
        stats: [{ label: 'Saved', value: Math.round(g.saved), prefix: '$', color: 'var(--good)' }, { label: 'Bonus coins', value: 200, prefix: '+', color: 'var(--gold-d)' }], confetti: true, sound: fx.sfx.level });
    }
  },
  addPay(b, ctx) {
    const a = $('#payAmt'), dt = $('#payDate'), amt = +a.value; if (!(amt > 0)) { a.focus(); return; }
    const m = money(), id = uid(); m.paychecks.push({ id, amt, date: dt.value || ctx.T }); m.paychecks.sort((x, y) => (x.date < y.date ? -1 : 1));
    a.value = ''; document.activeElement?.blur(); save(m);
    fx.sfx.level(); fx.floatXP(b, '+25 XP');
    ctx.act(() => G.award(ctx.T, 'pay:' + id, 25));
    fx.toast('Paycheck logged. Consider moving some into a savings goal.');
  },
  delPay(b) { const m = money(); m.paychecks = m.paychecks.filter(p => p.id !== b.dataset.id); save(m); },
};
