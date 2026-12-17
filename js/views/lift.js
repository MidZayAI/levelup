import * as G from '../game.js';
import * as S from '../store.js';
import * as fx from '../fx.js';
import { esc, ic, fmtD, uid, daysBetween, $, $$ } from '../util.js';
import { chart } from './chart.js';

const KEY = 'levelup-lift-draft';
let ld = {};
try { ld = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}
const saveDraft = () => { try { localStorage.setItem(KEY, JSON.stringify(ld)); } catch (e) {} };
const exName = (c, n, ab) => c.ex[n + (ab ? 'b' : 'a')] || (ab ? 'Exercise B' : 'Exercise A');
let tmI = null, tmLeft = 0;

export function render(el, ctx) {
  const c = ctx.c, L = G.liftList(), last = L[L.length - 1], gap = last ? daysBetween(last.date, ctx.T) : null;
  const filled = Object.values(ld).filter(v => v !== '' && v != null).length;
  el.innerHTML = `
  <div class="row" style="margin-bottom:6px"><h1 class="sp">Workout</h1><span class="tgt">${ic('lift')} ${G.weekCount('workout', G.wkStart(ctx.T))}/${G.hab(c, 'workout')?.per || 2} this week</span></div>
  <p class="mut" style="margin-bottom:16px">${last ? (gap > 30 ? `Last workout was ${gap} days ago (${fmtD(last.date)}). Goals are set at 80% of your recent best to ease back in. First big goal: finish all 5 supersets.` : 'Goals are your last numbers +1. Beat a goal for +5 XP, finish all 5 supersets for +40.') : 'Log your first workout. Goals appear after that.'}</p>
  <div class="card soft timer${tmI ? ' run' : ''}" style="margin-bottom:16px"><span style="font-weight:800">Rest timer</span><button class="btn sm" data-a="rest" data-s="30">30 s</button><button class="btn sm" data-a="rest" data-s="60">1 min</button><button class="btn sm" data-a="rest" data-s="90">90 s</button><span class="t" id="tm">${Math.floor(tmLeft / 60)}:${String(tmLeft % 60).padStart(2, '0')}</span></div>
  <div class="ss">${[1, 2, 3, 4, 5].map(n => {
    const full = [0, 1].every(r => [0, 1].every(ab => ld[`${n}${r}${ab}`] !== undefined && ld[`${n}${r}${ab}`] !== ''));
    return `<div class="ssc${full ? ' full' : ''}"><h3>Superset ${n}${full ? `<span style="color:var(--orange)">${ic('check')}</span>` : ''}</h3>
    <div class="cells"><span></span><span title="${esc(exName(c, n, 0))}">${esc(exName(c, n, 0))}</span><span title="${esc(exName(c, n, 1))}">${esc(exName(c, n, 1))}</span>
    ${[0, 1].map(r => `<span>Round ${r + 1}</span>${[0, 1].map(ab => { const k = `${n}${r}${ab}`, t = G.lfTarget(n, r, ab), v = ld[k] ?? ''; return `<input type="number" inputmode="numeric" min="0" id="L${k}" data-k="${k}" value="${esc(v)}" placeholder="${t != null ? 'goal ' + t : 'reps'}" class="${t != null && v !== '' && +v >= t ? 'hit' : ''}" aria-label="Superset ${n} round ${r + 1} ${esc(exName(c, n, ab))} reps">`; }).join('')}`).join('')}</div></div>`;
  }).join('')}</div>
  <div class="row" style="gap:10px;margin:16px 0;flex-wrap:wrap"><input id="lfNote" placeholder="How did it feel?" aria-label="Workout note" style="flex:1;min-width:200px" value="${esc(ld._note || '')}"><button class="btn pri" data-a="lfSave" ${filled ? '' : 'disabled'}>Finish workout</button></div>
  <details class="card"><summary>Name your exercises</summary><div class="grid2" style="grid-template-columns:repeat(auto-fill,minmax(min(100%,220px),1fr));gap:10px">
    ${[1, 2, 3, 4, 5].flatMap(n => [0, 1].map(ab => `<label class="small mut" style="font-weight:800">Superset ${n} ${ab ? 'B' : 'A'}<input data-ex="${n}${ab ? 'b' : 'a'}" id="ex${n}${ab}" value="${esc(c.ex[n + (ab ? 'b' : 'a')] || '')}" placeholder="${ab ? 'Exercise B' : 'Exercise A'}" style="width:100%;margin-top:4px"></label>`)).join('')}
  </div></details>
  <div class="lbl">Superset 1 total reps</div>
  <div class="card"><svg class="ch" id="lfChart"></svg></div>
  <div class="lbl">History</div>
  <div class="card tbl"><table><thead><tr><th>Date</th><th>Supersets</th><th>SS1 reps</th><th>Note</th><th></th></tr></thead><tbody>
  ${L.slice().reverse().map(w => { const ssn = [1, 2, 3, 4, 5].filter(n => w.ss?.[n]?.some(x => x && x.some(v => v != null))).length, s1 = (w.ss?.[1] || []).flat().filter(v => v != null);
    return `<tr><td>${fmtD(w.date)}${w.date.slice(0, 4) !== ctx.T.slice(0, 4) ? ' ' + w.date.slice(0, 4) : ''}</td><td>${ssn}/5</td><td>${s1.length ? s1.reduce((a, b) => a + b, 0) : '–'}</td><td class="small">${esc(w.note || '')}</td><td><button class="btn sm ghost" data-a="delLift" data-id="${esc(w.id)}" aria-label="Delete workout">${ic('x')}</button></td></tr>`; }).join('') || '<tr><td colspan="5" class="mut">No workouts yet.</td></tr>'}
  </tbody></table></div>`;
  const pts = L.filter(w => w.ss?.[1]?.length === 2 && w.ss[1].every(x => x && x.every(v => v != null))).map(w => ({ x: fmtD(w.date), y: w.ss[1].flat().reduce((a, b) => a + b, 0) }));
  chart($('#lfChart', el), [{ pts, c: 'var(--orange)' }], { fmt: v => Math.round(v) });
  el.oninput = e => {
    const k = e.target.dataset.k;
    if (k) { ld[k] = e.target.value; saveDraft(); const t = G.lfTarget(+k[0], +k[1], +k[2]); e.target.classList.toggle('hit', t != null && e.target.value !== '' && +e.target.value >= t); $('[data-a=lfSave]', el).disabled = false; }
    if (e.target.id === 'lfNote') { ld._note = e.target.value; saveDraft(); }
    const x = e.target.dataset.ex;
    if (x) { clearTimeout(e.target._t); e.target._t = setTimeout(() => { const cc = G.cfg(); cc.ex[x] = e.target.value.trim(); G.saveCfg(cc); }, 500); }
  };
}

export const actions = {
  rest(b) {
    clearInterval(tmI); tmLeft = +b.dataset.s; fx.sfx.tap();
    const show = () => { const t = $('#tm'); if (t) { t.textContent = Math.floor(tmLeft / 60) + ':' + String(tmLeft % 60).padStart(2, '0'); t.parentElement.classList.toggle('run', !!tmI); } };
    tmI = setInterval(() => { tmLeft--; if (tmLeft <= 0) { tmLeft = 0; clearInterval(tmI); tmI = null; fx.sfx.timer(); fx.toast('Rest over. Next set!'); } show(); }, 1000); show();
  },
  delLift(b) { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Delete?'; return; } S.del('lift/' + b.dataset.id); },
  lfSave(b, ctx) {
    const T = ctx.T, ss = {}; let filled = 0, beat = 0;
    for (let n = 1; n <= 5; n++) ss[n] = [0, 1].map(r => [0, 1].map(ab => { const v = ld[`${n}${r}${ab}`]; if (v === undefined || v === '') return null; filled++; const t = G.lfTarget(n, r, ab); if (t != null && +v >= t) beat++; return +v; }));
    if (!filled) { fx.toast('Enter some reps first.'); return; }
    const id = T + '-' + uid(), all = filled === 20, note = (ld._note || '').trim();
    let xp = 0;
    ctx.act(() => {
      S.put('lift/' + id, { date: T, ss, note });
      const d = G.day(T), mul = G.mult();
      if (!d.done.workout) d.done.workout = Math.round((G.hab(ctx.c, 'workout')?.xp || 50) * mul), xp += d.done.workout;
      d.done['lift:' + id] = Math.round((beat * 5 + (all ? 40 : 0)) * mul); xp += d.done['lift:' + id];
      G.saveDay(T, d);
    });
    ld = {}; saveDraft(); ctx.rerender();
    fx.moment({ title: all ? 'All 5 supersets done!' : 'Workout complete!', sub: all ? 'Full workout, no quitting. That\'s the comeback.' : `${filled} of 20 sets logged.`,
      stats: [{ label: 'Sets', value: filled, suffix: '/20', color: 'var(--blue)' }, { label: 'Goals beaten', value: beat, color: 'var(--teal)' }, { label: 'XP', value: xp, prefix: '+', color: 'var(--gold-d)' }],
      sound: fx.sfx.level, confetti: all || beat >= 5 });
  },
};
