import * as G from '../game.js';
import * as S from '../store.js';
import * as fx from '../fx.js';
import { esc, ic, fmtD, uid, $ } from '../util.js';
import { chart } from './chart.js';

const KEY = 'levelup-shoot-draft';
let sd = { rounds: [], set: 0, att: 10, mv: 'spot', dir: 's' };
try { sd = { ...sd, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) {}
const saveDraft = () => { try { localStorage.setItem(KEY, JSON.stringify(sd)); } catch (e) {} };
let filt = 'all', addOpen = false, showAll = false;
const label = (mv, dir, c) => G.moveOf(mv, c).ab + (G.DIRS[dir] || '');
const typesOf = (rounds, c) => { const t = {}; rounds.forEach(r => { const { mv } = G.roundMove(r); t[mv] = (t[mv] || 0) + r.a; }); return Object.entries(t).map(([k, n]) => `${G.moveOf(k, c).ab} ${n}`).join(' · '); };

export function render(el, ctx) {
  const c = ctx.c, moves = G.shotMoves(c), L = G.shootList(), [m, a] = G.shotsOf(sd.rounds), p = G.pct(m, a);
  if (!moves.some(x => x.id === sd.mv)) sd.mv = 'spot';
  const cur = G.moveOf(sd.mv, c), tg = G.shTarget(sd.mv), mixT = sd.rounds.length ? Math.round(G.mixTarget(sd.rounds) / a * 100) : tg;
  const best = Math.max(0, ...L.map(s => G.pct(...G.shotsOf(s.rounds))));
  const F = L.map(s => G.shotsOf(s.rounds.filter(r => r.s === 0))), R = L.map(s => G.shotsOf(s.rounds.filter(r => r.s > 0)));
  const fs = F.reduce((x, y) => [x[0] + y[0], x[1] + y[1]], [0, 0]), rs = R.reduce((x, y) => [x[0] + y[0], x[1] + y[1]], [0, 0]);
  const ms = G.moveStats(L), used = moves.filter(x => ms[x.id]);
  let last = -1;
  el.innerHTML = `
  <div class="row" style="margin-bottom:14px"><h1 class="sp">Three-point session</h1><span class="tgt">${ic('goal')} ${esc(cur.name)} target ${tg}%</span></div>
  <div class="card">
    <div class="lbl" style="margin:0 0 8px">Shot type</div>
    <div class="moves">${moves.map(x => `<button class="mvc${x.id === sd.mv ? ' on' : ''}" data-a="shMove" data-mv="${esc(x.id)}">${esc(x.name)}${x.d >= 1.4 ? ' <i>★</i>' : ''}</button>`).join('')}
      <button class="mvc add" data-a="shAddOpen">+ Add move</button></div>
    ${addOpen ? `<div class="addrow" style="margin-top:10px"><input id="mvName" placeholder="e.g. Hop into 3, off screen" aria-label="Move name">
      <select id="mvDiff" aria-label="Difficulty" style="max-width:130px">${G.DIFFS.map(([n, d], i) => `<option value="${d}" ${i === 2 ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <button class="btn pri" data-a="shAddMove">Add</button></div>` : ''}
    <div class="dirs">${[['l', '← Going left'], ['s', 'Straight'], ['r', 'Going right →']].map(([k, t]) => `<button class="${sd.dir === k ? 'on' : ''}" data-a="shDir" data-d="${k}">${t}</button>`).join('')}</div>
    <div class="row" style="align-items:flex-end;gap:18px;flex-wrap:wrap;margin-top:16px">
      <div class="bignum${a && p >= mixT ? ' hit' : ''}">${a ? p + '%' : '0%'}</div>
      <div class="sp" style="min-width:min(100%,200px)"><p style="font-weight:800;color:var(--head)">${a ? `${m} of ${a} made · ${sd.rounds.length} round${sd.rounds.length === 1 ? '' : 's'}` : 'How many did you make this round?'}</p>
        <p class="mut small">${a ? `Target for this mix: ${mixT}%` : `Best session: ${best}%`} · Tap a number after each round.</p></div>
      <label class="small mut" style="font-weight:800;white-space:nowrap">Shots per round
        <select id="shAtt" style="min-height:40px;margin-left:6px">${[5, 10, 15, 20, 25].map(n => `<option${n === sd.att ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
    </div>
    <div class="keys">${Array.from({ length: sd.att + 1 }, (_, i) => `<button class="btn ${i >= Math.ceil(sd.att * tg / 100) ? 'pri' : ''}" data-a="shot" data-m="${i}" aria-label="${i} made">${i}</button>`).join('')}</div>
    <div class="chips">${sd.rounds.map(r => { const b = r.s !== last && last !== -1 ? '<span class="chip brk">break</span>' : ''; last = r.s; const { mv, dir } = G.roundMove(r);
      return b + `<span class="chip${r.m / r.a * 100 >= G.shTarget(mv) ? ' hot' : ''}">${r.m}/${r.a} <small>${esc(label(mv, dir, c))}</small></span>`; }).join('')}</div>
    <div class="row" style="gap:10px;flex-wrap:wrap">
      <button class="btn" data-a="shBreak">${ic('timer')} Break</button>
      <button class="btn" data-a="shUndo">Undo</button>
      <span class="sp"></span>
      <button class="btn pri" data-a="shSave" ${sd.rounds.length ? '' : 'disabled'}>Finish session</button>
    </div>
  </div>
  ${used.length ? `<div class="lbl">Shot types</div><div class="card mvstats">${used.map(x => { const o = ms[x.id], lp = o.l[1] ? G.pct(...o.l) : null, rp = o.r[1] ? G.pct(...o.r) : null;
    return `<div class="mvrow"><div class="sp"><b>${esc(x.name)}</b><small class="mut">${o.a} shots · target ${G.shTarget(x.id)}%${o.last != null ? ` · last ${o.last}%` : ''}</small></div>
      <div class="lr">${lp != null ? `<span>← ${lp}%</span>` : ''}${rp != null ? `<span>${rp}% →</span>` : ''}</div><b class="pc">${G.pct(o.m, o.a)}%</b></div>`; }).join('')}
    ${weakSide(used, ms)}</div>` : ''}
  <div class="lbl">Your three-point %</div>
  <div class="card">${used.length > 1 ? `<div class="moves sm">${[['all', 'All'], ...used.map(x => [x.id, x.ab])].map(([k, t]) => `<button class="mvc${filt === k ? ' on' : ''}" data-a="shFilt" data-f="${esc(k)}">${esc(t)}</button>`).join('')}</div>` : ''}
    <svg class="ch" id="shChart"></svg>
    ${L.length ? `<p class="small" style="margin-top:8px">First set: <b>${G.pct(...fs)}%</b> · After breaks: <b>${rs[1] ? G.pct(...rs) + '%' : '–'}</b>${rs[1] && G.pct(...fs) - G.pct(...rs) >= 5 ? '. You fade as you tire, so leg and conditioning work should help your shot.' : rs[1] && G.pct(...rs) - G.pct(...fs) >= 5 ? '. You heat up as you go, so warm up longer before your first set.' : ''}</p>` : ''}</div>
  <div class="lbl">History</div>
  <div class="card tbl"><table><thead><tr><th>Date</th><th>Made</th><th>%</th><th>Types</th><th>First set</th><th></th></tr></thead><tbody>
    ${L.slice().reverse().slice(0, showAll ? 9999 : 15).map(s => { const [mm, aa] = G.shotsOf(s.rounds), f = G.shotsOf(s.rounds.filter(r => r.s === 0));
      return `<tr><td>${fmtD(s.date)}</td><td>${mm}/${aa}</td><td><b>${G.pct(mm, aa)}%</b></td><td class="small">${esc(typesOf(s.rounds, c))}</td><td>${G.pct(...f)}%</td><td><button class="btn sm ghost" data-a="delShot" data-id="${esc(s.id)}" aria-label="Delete session">${ic('x')}</button></td></tr>`; }).join('') || '<tr><td colspan="6" class="mut">No sessions yet.</td></tr>'}
  </tbody></table>${L.length > 15 && !showAll ? `<button class="lnk" data-a="shAll" style="margin-top:10px">Show all ${L.length} sessions</button>` : ''}</div>`;
  const CL = filt === 'all' ? L : L.filter(s => G.ofMove(s.rounds, filt).length);
  chart($('#shChart', el), [{ pts: CL.map(s => ({ x: fmtD(s.date), y: filt === 'all' ? G.pct(...G.shotsOf(s.rounds)) : G.movePct(s, filt) })), c: 'var(--orange)' }],
    { goal: filt === 'all' ? G.shTarget('spot') : G.shTarget(filt), fmt: v => Math.round(v) + '%' });
  $('#shAtt', el).onchange = e => { sd.att = +e.target.value; saveDraft(); e.target.blur(); ctx.rerender(); };
}

function weakSide(used, ms) {
  for (const x of used) {
    const o = ms[x.id]; if (o.l[1] < 20 || o.r[1] < 20) continue;
    const lp = G.pct(...o.l), rp = G.pct(...o.r);
    if (Math.abs(lp - rp) >= 8) return `<p class="small tip">${ic('bolt')} ${esc(x.name)}: going ${lp < rp ? 'left' : 'right'} is your weaker side (${Math.min(lp, rp)}% vs ${Math.max(lp, rp)}%). Make it a focus.</p>`;
  }
  return '';
}

export const actions = {
  shMove(b, ctx) { sd.mv = b.dataset.mv; fx.sfx.tap(); saveDraft(); ctx.rerender(); },
  shDir(b, ctx) { sd.dir = b.dataset.d; fx.sfx.tap(); saveDraft(); ctx.rerender(); },
  shAll(b, ctx) { showAll = true; ctx.rerender(); },
  shFilt(b, ctx) { filt = b.dataset.f; ctx.rerender(); },
  shAddOpen(b, ctx) { addOpen = !addOpen; ctx.rerender(); setTimeout(() => $('#mvName')?.focus(), 50); },
  shAddMove(b, ctx) {
    const n = $('#mvName').value.trim(), d = +$('#mvDiff').value || 1.25; if (!n) return;
    const c = G.cfg(), id = 'u' + uid(); c.shotMoves = [...(c.shotMoves || []), { id, name: n, ab: n.split(/\s+/).map(w => w[0]).join('').slice(0, 4).toUpperCase(), d }];
    sd.mv = id; addOpen = false; saveDraft(); $('#mvName').blur(); G.saveCfg(c); fx.toast(`Added "${n}".`);
  },
  shot(b, ctx) { sd.rounds.push({ m: +b.dataset.m, a: sd.att, s: sd.set, mv: sd.mv, dir: sd.dir }); fx.sfx.key(+b.dataset.m); saveDraft(); ctx.rerender(); },
  shBreak(b, ctx) { if (sd.rounds.length && sd.rounds[sd.rounds.length - 1].s === sd.set) { sd.set++; fx.sfx.tap(); saveDraft(); ctx.rerender(); } },
  shUndo(b, ctx) { sd.rounds.pop(); sd.set = sd.rounds.length ? sd.rounds[sd.rounds.length - 1].s : 0; fx.sfx.undo(); saveDraft(); ctx.rerender(); },
  delShot(b, ctx) { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Delete?'; return; } S.del('shoot/' + b.dataset.id); },
  shSave(b, ctx) {
    if (!sd.rounds.length) return;
    const T = ctx.T, c = ctx.c, L0 = G.shootList(), rounds = sd.rounds;
    const id = T + '-' + uid(), [m, a] = G.shotsOf(rounds), p = G.pct(m, a), need = G.mixTarget(rounds), beat = m >= Math.ceil(need - 1e-9);
    const mixPct = Math.round(need / a * 100);
    // difficulty bonus: +2 XP per 10 attempts beyond Easy, scaled by how much harder
    const hard = rounds.reduce((x, r) => x + r.a * (G.moveOf(G.roundMove(r).mv, c).d - 1), 0), diffXP = Math.round(hard / 10 * 2 / 0.4);
    const kinds = new Set(rounds.map(r => G.roundMove(r).mv)), variety = kinds.size >= 3;
    // new best % on a move (10+ attempts this session, and you'd tried it before)
    const bests = [...kinds].filter(mv => { const [mm, aa] = G.shotsOf(G.ofMove(rounds, mv)); if (aa < 10) return false;
      const prev = L0.map(s => G.shotsOf(G.ofMove(s.rounds, mv))).filter(([, x]) => x >= 10).map(([x, y]) => G.pct(x, y)); return prev.length && G.pct(mm, aa) > Math.max(...prev); });
    let xp = 0;
    ctx.act(() => {
      S.put('shoot/' + id, { date: T, rounds });
      const d = G.day(T), mul = G.mult();
      d.done['shoot:' + id] = Math.round((15 + (beat ? 25 : 0) + diffXP + (variety ? 15 : 0) + bests.length * 15) * mul); xp = d.done['shoot:' + id];
      const h = G.hab(c, 'hoops'); if (h && !d.done.hoops) { d.done.hoops = Math.round(h.xp * mul); xp += d.done.hoops; }
      G.saveDay(T, d);
    });
    sd = { rounds: [], set: 0, att: sd.att, mv: sd.mv, dir: sd.dir }; saveDraft(); ctx.rerender();
    const extras = [diffXP ? `+${diffXP} for harder shots` : '', variety ? `+15 for mixing ${kinds.size} shot types` : '', ...bests.map(mv => `New best ${G.moveOf(mv, c).name}: ${G.pct(...G.shotsOf(G.ofMove(rounds, mv)))}% (+15)`)].filter(Boolean);
    fx.moment({ title: bests.length ? 'New personal best!' : beat ? 'Target smashed!' : 'Session complete!', sub: beat ? `You beat the ${mixPct}% target for this shot mix.` : `Target for this mix was ${mixPct}%. Harder shots still count.`,
      stats: [{ label: 'Accuracy', value: p, suffix: '%', color: beat ? 'var(--orange)' : 'var(--blue)' }, { label: 'Made', value: m, suffix: '/' + a, color: 'var(--teal)' }, { label: 'XP', value: xp, prefix: '+', color: 'var(--gold-d)' }],
      extra: extras.length ? `<div class="rv" style="margin-bottom:16px">${extras.map(x => `<p>${esc(x)}</p>`).join('')}</div>` : '', sound: beat || bests.length ? fx.sfx.level : fx.sfx.check, confetti: beat || bests.length > 0 });
  },
};
