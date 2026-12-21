// Sick day sheet: which days, symptoms, a note. Used from Today and Progress.
import * as G from './game.js';
import * as fx from './fx.js';
import { esc, ic, addD, fmtD, today, $ } from './util.js';

let e = null;
// ep: an episode to edit, or {from, to} to start a new one. No `to` means still sick.
export function open(ep) {
  close();
  e = { id: null, from: today(), to: null, sy: [], note: '', ...(ep || {}) };
  const o = document.createElement('div'); o.className = 'urge'; o.id = 'skBox';
  document.body.appendChild(o); draw(); requestAnimationFrame(() => o.classList.add('on'));
  o.addEventListener('click', onClick); o.addEventListener('change', keep);
}
export function close() { $('#skBox')?.remove(); e = null; }

function keep() {
  if (!e) return; const T = today();
  e.from = $('#skFrom').value || e.from; if (e.from > T) e.from = T;
  if ($('#skTo')) e.to = $('#skTo').value || e.to;
  if (e.to && e.to > T) e.to = T;
  if (e.to && e.to < e.from) e.to = e.from;
  e.note = $('#skNote').value.trim();
  $('#skFrom').value = e.from; if ($('#skTo')) $('#skTo').value = e.to;
}

function draw() {
  const o = $('#skBox'), T = today(), still = !e.to;
  o.innerHTML = `<div class="ubox sk" role="dialog" aria-modal="true" aria-labelledby="skT">
    <div class="rt-ic sick">${ic('sick')}</div>
    <h2 id="skT">${e.id ? 'Edit sick days' : 'Log sick days'}</h2>
    <p class="mut" style="margin-bottom:16px">Your streak pauses and nothing counts against you.</p>
    <div class="tags" style="justify-content:center">${G.SYMPTOMS.map(s => `<button class="chip tag${e.sy.includes(s) ? ' on' : ''}" data-s="sy" data-v="${s}" aria-pressed="${e.sy.includes(s)}">${s}</button>`).join('')}</div>
    <div class="skd"><label>First day<input type="date" id="skFrom" max="${T}" value="${e.from}"></label>
      ${still ? '' : `<label>Last day<input type="date" id="skTo" max="${T}" value="${e.to}"></label>`}</div>
    <div class="rate" style="margin-top:10px"><button class="btn sm${still ? ' blue' : ''}" data-s="still" aria-pressed="${still}">Still sick</button><button class="btn sm${still ? '' : ' blue'}" data-s="over" aria-pressed="${!still}">It's over</button></div>
    <textarea id="skNote" rows="2" placeholder="Note (optional), like what you ate or when it started" aria-label="Note">${esc(e.note)}</textarea>
    ${G.isGut(e) ? `<p class="skh">Quick weight drops from this are almost all water. Sip fluids with electrolytes. Get medical help if you can't keep fluids down for a day, barely pee, feel dizzy or confused, see blood, or have a high fever or severe belly pain.</p>` : ''}
    <button class="btn big pri" data-s="save" style="width:100%;margin-top:14px">Save</button>
    <div class="row" style="justify-content:center;gap:22px;margin-top:14px">${e.id ? '<button class="lnk" data-s="del">Delete</button>' : ''}<button class="lnk" data-s="close">Cancel</button></div></div>`;
}

function onClick(ev) {
  const b = ev.target.closest('[data-s]'); if (!b || !e) return;
  const a = b.dataset.s; if (a === 'close') return close();
  keep();
  if (a === 'sy') { const v = b.dataset.v; e.sy = e.sy.includes(v) ? e.sy.filter(x => x !== v) : [...e.sy, v]; fx.sfx.tap(); return redraw(); }
  if (a === 'still') { e.to = null; fx.sfx.tap(); return redraw(); }
  if (a === 'over') { if (!e.to) { const y = addD(today(), -1); if (!e.id && e.from > y) e.from = y; e.to = y < e.from ? e.from : y; } fx.sfx.tap(); return redraw(); }
  if (a === 'del') { G.delSick(e.id); close(); fx.toast('Removed.'); return; }
  if (a === 'save') {
    const m = G.saveSick(e); close(); fx.sfx.check();
    fx.toast(m.to ? `Sick days saved: ${range(m)}.` : 'Rest up. Your streak is paused.');
  }
}
function redraw() { const o = $('#skBox'), y = o.scrollTop; draw(); o.scrollTop = y; }
export const range = m => (m.to && m.to !== m.from ? `${fmtD(m.from)} – ${fmtD(m.to)}` : !m.to ? `since ${fmtD(m.from)}` : fmtD(m.from));

// "Feeling better": before 3 PM today becomes the easy first day back; later, today still counts as sick.
export function better() {
  const n = G.sickNow(); if (!n) return;
  const T = today(), y = addD(T, -1), m = { ...n, to: n.from < T && new Date().getHours() < 15 ? y : T };
  G.saveSick(m); fx.sfx.level();
  fx.toast(m.to === T ? 'Glad you’re on the mend. Rest tonight; tomorrow is an easy day.' : 'Welcome back! Today is an easy day.');
}
