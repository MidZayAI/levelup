// Routines: run a bundle of habits as a quick step-by-step checklist.
import * as G from './game.js';
import * as fx from './fx.js';
import { esc, ic, $ } from './util.js';
import { milestoneCheck } from './views/today.js';

export const routineHabits = (r, c = G.cfg()) => (r.habits || []).map(id => G.hab(c, id)).filter(h => h && !G.isTracker(h) && h.sched !== 'counter');
export const routineDone = (r, d, c) => { const hs = routineHabits(r, c); return [hs.filter(h => d.done[h.id]).length, hs.length]; };

let st = null; // {r, i, ctx}
export function open(r, ctx) {
  const hs = routineHabits(r, ctx.c), d = G.day(ctx.T); if (!hs.length) return;
  const i = hs.findIndex(h => !d.done[h.id]);
  st = { r, i: i < 0 ? 0 : i, ctx };
  const o = document.createElement('div'); o.className = 'urge rt'; o.id = 'rtBox';
  document.body.appendChild(o); draw(); requestAnimationFrame(() => o.classList.add('on'));
  o.addEventListener('click', onClick);
}
export function close() { const o = $('#rtBox'); if (o) o.remove(); st = null; }

function draw() {
  const o = $('#rtBox'); if (!o || !st) return;
  const c = st.ctx.c, hs = routineHabits(st.r, c), d = G.day(st.ctx.T), h = hs[st.i], done = !!d.done[h.id];
  o.innerHTML = `<div class="ubox"><p class="mut small" style="font-weight:800">${esc(st.r.name)} · step ${st.i + 1} of ${hs.length}</p>
    <div class="pbar" style="margin:10px 0 22px"><i style="width:${hs.filter(x => d.done[x.id]).length / hs.length * 100}%"></i></div>
    <div class="rt-ic${done ? ' done' : ''}">${ic(done ? 'check' : (h.icon || 'star'))}</div>
    <h2>${esc(h.name)}</h2><p class="mut" style="margin-bottom:18px">${done ? 'Already done today' : '+' + h.xp + ' XP'}</p>
    ${h.kind === 'weight' && !done ? `<input id="rtW" type="number" step="0.1" inputmode="decimal" placeholder="lbs" aria-label="Weight in pounds" style="width:100%;margin-bottom:12px;font-size:20px;text-align:center">` : ''}
    <button class="btn big pri" data-r="done" style="width:100%">${done ? 'Next' : 'Done'}</button>
    <div class="row" style="gap:10px;margin-top:10px"><button class="btn sp" data-r="back" ${st.i ? '' : 'disabled'}>Back</button><button class="btn sp" data-r="skip">${st.i < hs.length - 1 ? 'Skip' : 'Finish'}</button></div>
    <button class="lnk" data-r="close" style="margin-top:16px">Close</button></div>`;
}

function onClick(e) {
  const b = e.target.closest('[data-r]'); if (!b || !st) return;
  const a = b.dataset.r, ctx = st.ctx, T = ctx.T, c = ctx.c, hs = routineHabits(st.r, c), h = hs[st.i];
  if (a === 'close') return close();
  if (a === 'back') { st.i = Math.max(0, st.i - 1); return draw(); }
  if (a === 'done') {
    const d = G.day(T);
    if (!d.done[h.id]) {
      if (h.kind === 'weight') { const v = parseFloat($('#rtW')?.value); if (!(v > 0 && v < 1500)) { fx.toast('Type your weight first.'); return; } d.weight = v; }
      const x = Math.round(h.xp * G.mult() * G.focusMult(h.id, T));
      if (G.bounceFor(h, T)) d.done['bounce:' + h.id] = Math.round(5 * G.mult());
      ctx.act(() => { d.done[h.id] = x; G.saveDay(T, d); }); fx.sfx.check(); fx.floatXP(b, '+' + x + ' XP');
      if (h.kind === 'weight') milestoneCheck(ctx);
    }
  }
  if (st.i < hs.length - 1) { st.i++; return draw(); }
  finish();
}

function finish() {
  const { r, ctx } = st, T = ctx.T, d = G.day(T), [n, of] = routineDone(r, d, ctx.c), key = 'routine:' + r.id;
  close();
  if (n === of && !d.done[key]) {
    ctx.act(() => G.award(T, key, 10));
    fx.moment({ title: `${r.name} done!`, sub: 'Every step, checked. That is how days get built.', art: `<div class="art">${ic('check')}</div>`, stats: [{ label: 'Bonus', value: 10, prefix: '+', suffix: ' XP' }], sound: fx.sfx.level, confetti: true });
  } else if (n < of) fx.toast(`${n} of ${of} done. Finish the rest anytime.`);
}
