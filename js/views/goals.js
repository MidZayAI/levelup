import * as G from '../game.js';
import * as fx from '../fx.js';
import { esc, ic, fmtD, daysBetween, uid, $ } from '../util.js';

export function render(el, ctx) {
  const c = ctx.c, T = ctx.T;
  el.innerHTML = `<h1>Life goals</h1>
  <p class="mut" style="margin:4px 0 18px">One small step at a time. Each step is worth 75 XP and beats a boss on your path. Habits keep you healthy; these move your life forward.</p>
  <div class="stack">${c.goals.map(g => {
    const dn = g.steps.filter(x => x.done).length, nx = g.steps.find(x => !x.done), last = g.steps.map(x => x.done).filter(Boolean).sort().pop(), gap = last ? daysBetween(last, T) : null;
    return `<div class="card goal">
      <div class="row"><h3 class="sp" style="margin:0">${esc(g.name)}</h3><span class="small mut">${dn}/${g.steps.length}</span></div>
      ${g.why ? `<p class="mut small" style="margin-top:4px">${esc(g.why)}</p>` : ''}
      <div class="pbar sm" style="margin-top:10px"><i style="width:${g.steps.length ? dn / g.steps.length * 100 : 0}%"></i></div>
      ${gap != null && gap >= 7 ? `<p class="small stale" style="margin-top:6px">Untouched for ${gap} days</p>` : ''}
      ${nx ? `<div class="next"><b>Next step</b><p style="font-weight:800;color:var(--head);margin:4px 0 12px">${esc(nx.text)}</p><button class="btn pri" data-a="step" data-g="${esc(g.id)}" data-s="${esc(nx.id)}">Done · +75 XP</button></div>` : `<div class="next"><b>All steps done</b><p>Add the next one below.</p></div>`}
      <details><summary>All steps and edit</summary>
        <ol>${g.steps.map(s => `<li class="${s.done ? 'd' : ''}"><input type="checkbox" id="ck-${esc(s.id)}" data-a="stepck" data-g="${esc(g.id)}" data-s="${esc(s.id)}"${s.done ? ' checked' : ''} aria-label="Done: ${esc(s.text)}"><span>${esc(s.text)}${s.done ? ` <span class="small mut">(${fmtD(s.done)})</span>` : ''}</span><button class="btn sm ghost" data-a="delStep" data-g="${esc(g.id)}" data-s="${esc(s.id)}" aria-label="Delete step">${ic('x')}</button></li>`).join('')}</ol>
        <div class="addrow"><input id="ns-${esc(g.id)}" data-addstep="${esc(g.id)}" placeholder="Add a small step" aria-label="New step for ${esc(g.name)}"><button class="btn blue" data-a="addStep" data-g="${esc(g.id)}">Add</button></div>
        <p style="margin-top:12px"><button class="btn sm red" data-a="delGoal" data-g="${esc(g.id)}">Delete goal</button></p>
      </details></div>`;
  }).join('')}</div>
  <div class="card soft" style="margin-top:18px"><h3>Add a goal</h3><p class="mut small" style="margin-bottom:10px">Something big? Add it, then break it into steps small enough to do in a day.</p>
    <div class="addrow"><input id="newGoal" placeholder="e.g. Save $1,000" aria-label="New goal"><button class="btn pri" data-a="addGoal">Add goal</button></div></div>`;
}
export const actions = {
  stepck(b, ctx) { ctx.stepDone(b.dataset.g, b.dataset.s, b.checked); b.blur(); },
  delStep(b, ctx) {
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Delete?'; return; }
    const c = G.cfg(), g = c.goals.find(x => x.id === b.dataset.g), s = g?.steps.find(x => x.id === b.dataset.s); if (!s) return;
    if (s.done) { const d = G.day(s.done); delete d.done['step:' + s.id]; G.saveDay(s.done, d); }
    g.steps = g.steps.filter(x => x !== s); G.saveCfg(c);
  },
  addStep(b) {
    const i = $('#ns-' + b.dataset.g), v = i.value.trim(); if (!v) return;
    const c = G.cfg(); c.goals.find(x => x.id === b.dataset.g).steps.push({ id: uid(), text: v, done: null });
    i.value = ''; i.blur(); G.saveCfg(c); fx.sfx.tap(); fx.toast('Step added');
  },
  addGoal() {
    const i = $('#newGoal'), v = i.value.trim(); if (!v) return;
    const c = G.cfg(); c.goals.push({ id: uid(), name: v, why: '', steps: [] }); i.value = ''; i.blur(); G.saveCfg(c);
    fx.sfx.tap(); fx.toast('Goal added. Now break it into small steps.');
  },
  delGoal(b) {
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Tap again to delete'; return; }
    const c = G.cfg(); c.goals = c.goals.filter(x => x.id !== b.dataset.g); G.saveCfg(c);
  },
};
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  if (e.target.dataset?.addstep) document.querySelector(`[data-a=addStep][data-g="${CSS.escape(e.target.dataset.addstep)}"]`)?.click();
  if (e.target.id === 'newGoal') document.querySelector('[data-a=addGoal]')?.click();
});
