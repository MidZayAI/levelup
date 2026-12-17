import * as G from '../game.js';
import * as S from '../store.js';
import * as fx from '../fx.js';
import { esc, ic, fmtD, uid, $ } from '../util.js';
import { chart } from './chart.js';

const KEY = 'levelup-shoot-draft';
let sd = { rounds: [], set: 0, att: 10 };
try { sd = { ...sd, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) {}
const saveDraft = () => { try { localStorage.setItem(KEY, JSON.stringify(sd)); } catch (e) {} };

export function render(el, ctx) {
  const L = G.shootList(), tg = G.shTarget(), [m, a] = G.shotsOf(sd.rounds), p = G.pct(m, a);
  const best = Math.max(0, ...L.map(s => G.pct(...G.shotsOf(s.rounds))));
  const F = L.map(s => G.shotsOf(s.rounds.filter(r => r.s === 0))), R = L.map(s => G.shotsOf(s.rounds.filter(r => r.s > 0)));
  const fs = F.reduce((x, y) => [x[0] + y[0], x[1] + y[1]], [0, 0]), rs = R.reduce((x, y) => [x[0] + y[0], x[1] + y[1]], [0, 0]);
  let last = -1;
  el.innerHTML = `
  <div class="row" style="margin-bottom:14px"><h1 class="sp">Three-point session</h1><span class="tgt">${ic('goal')} Target ${tg}%</span></div>
  <div class="card">
    <div class="row" style="align-items:flex-end;gap:18px;flex-wrap:wrap">
      <div class="bignum${a && p >= tg ? ' hit' : ''}">${a ? p + '%' : '0%'}</div>
      <div class="sp" style="min-width:min(100%,200px)"><p style="font-weight:800;color:var(--head)">${a ? `${m} of ${a} made · ${sd.rounds.length} round${sd.rounds.length === 1 ? '' : 's'}` : 'How many did you make this round?'}</p>
        <p class="mut small">Best session: ${best}% · Tap a number after each round.</p></div>
      <label class="small mut" style="font-weight:800;white-space:nowrap">Shots per round
        <select id="shAtt" style="min-height:40px;margin-left:6px">${[5, 10, 15, 20, 25].map(n => `<option${n === sd.att ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
    </div>
    <div class="keys">${Array.from({ length: sd.att + 1 }, (_, i) => `<button class="btn ${i >= Math.ceil(sd.att * tg / 100) ? 'pri' : ''}" data-a="shot" data-m="${i}" aria-label="${i} made">${i}</button>`).join('')}</div>
    <div class="chips">${sd.rounds.map(r => { const b = r.s !== last && last !== -1 ? '<span class="chip brk">break</span>' : ''; last = r.s; return b + `<span class="chip${r.m / r.a * 100 >= tg ? ' hot' : ''}">${r.m}/${r.a}</span>`; }).join('')}</div>
    <div class="row" style="gap:10px;flex-wrap:wrap">
      <button class="btn" data-a="shBreak">${ic('timer')} Break</button>
      <button class="btn" data-a="shUndo">Undo</button>
      <span class="sp"></span>
      <button class="btn pri" data-a="shSave" ${sd.rounds.length ? '' : 'disabled'}>Finish session</button>
    </div>
  </div>
  <div class="lbl">Your three-point %</div>
  <div class="card"><svg class="ch" id="shChart"></svg>
    ${L.length ? `<p class="small" style="margin-top:8px">First set: <b>${G.pct(...fs)}%</b> · After breaks: <b>${rs[1] ? G.pct(...rs) + '%' : '–'}</b>${rs[1] && G.pct(...fs) - G.pct(...rs) >= 5 ? '. You fade as you tire, so leg and conditioning work should help your shot.' : rs[1] && G.pct(...rs) - G.pct(...fs) >= 5 ? '. You heat up as you go, so warm up longer before your first set.' : ''}</p>` : ''}</div>
  <div class="lbl">History</div>
  <div class="card tbl"><table><thead><tr><th>Date</th><th>Made</th><th>%</th><th>First set</th><th>After breaks</th><th></th></tr></thead><tbody>
    ${L.slice().reverse().map(s => { const [mm, aa] = G.shotsOf(s.rounds), f = G.shotsOf(s.rounds.filter(r => r.s === 0)), l = G.shotsOf(s.rounds.filter(r => r.s > 0));
      return `<tr><td>${fmtD(s.date)}</td><td>${mm}/${aa}</td><td><b>${G.pct(mm, aa)}%</b></td><td>${G.pct(...f)}%</td><td>${l[1] ? G.pct(...l) + '%' : '–'}</td><td><button class="btn sm ghost" data-a="delShot" data-id="${esc(s.id)}" aria-label="Delete session">${ic('x')}</button></td></tr>`; }).join('') || '<tr><td colspan="6" class="mut">No sessions yet.</td></tr>'}
  </tbody></table></div>`;
  chart($('#shChart', el), [{ pts: L.map(s => ({ x: fmtD(s.date), y: G.pct(...G.shotsOf(s.rounds)) })), c: 'var(--orange)' }], { goal: tg, fmt: v => Math.round(v) + '%' });
  $('#shAtt', el).onchange = e => { sd.att = +e.target.value; saveDraft(); e.target.blur(); ctx.rerender(); };
}

export const actions = {
  shot(b, ctx) { sd.rounds.push({ m: +b.dataset.m, a: sd.att, s: sd.set }); fx.sfx.key(+b.dataset.m); saveDraft(); ctx.rerender(); },
  shBreak(b, ctx) { if (sd.rounds.length && sd.rounds[sd.rounds.length - 1].s === sd.set) { sd.set++; fx.sfx.tap(); saveDraft(); ctx.rerender(); } },
  shUndo(b, ctx) { sd.rounds.pop(); sd.set = sd.rounds.length ? sd.rounds[sd.rounds.length - 1].s : 0; fx.sfx.undo(); saveDraft(); ctx.rerender(); },
  delShot(b, ctx) { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Delete?'; return; } S.del('shoot/' + b.dataset.id); },
  shSave(b, ctx) {
    if (!sd.rounds.length) return;
    const T = ctx.T, tg = G.shTarget(), best = Math.max(0, ...G.shootList().map(s => G.pct(...G.shotsOf(s.rounds))));
    const id = T + '-' + uid(), [m, a] = G.shotsOf(sd.rounds), p = G.pct(m, a), beat = p >= tg, pb = p > best && G.shootList().length > 0;
    let xp = 0;
    ctx.act(() => {
      S.put('shoot/' + id, { date: T, rounds: sd.rounds });
      const d = G.day(T); const mul = G.mult();
      d.done['shoot:' + id] = Math.round((15 + (beat ? 25 : 0) + (pb ? 25 : 0)) * mul); xp = d.done['shoot:' + id];
      const h = G.hab(ctx.c, 'hoops'); if (h && !d.done.hoops) { d.done.hoops = Math.round(h.xp * mul); xp += d.done.hoops; }
      G.saveDay(T, d);
    });
    sd = { rounds: [], set: 0, att: sd.att }; saveDraft(); ctx.rerender();
    fx.moment({ title: pb ? 'New personal best!' : beat ? 'Target smashed!' : 'Session complete!', sub: beat ? `You beat your ${tg}% target.` : `Target was ${tg}%. Next time.`,
      stats: [{ label: 'Accuracy', value: p, suffix: '%', color: beat ? 'var(--orange)' : 'var(--blue)' }, { label: 'Made', value: m, suffix: '/' + a, color: 'var(--teal)' }, { label: 'XP', value: xp, prefix: '+', color: 'var(--gold-d)' }],
      sound: beat ? fx.sfx.level : fx.sfx.check, confetti: beat });
  },
};
