// Body: private, encrypted progress photos (front / side / back) and the comparison slider.
import * as G from '../game.js';
import * as S from '../store.js';
import * as Sync from '../sync.js';
import * as V from '../vault.js';
import * as fx from '../fx.js';
import { esc, ic, fmtD, uid, daysBetween, $, $$ } from '../util.js';

const POSES = [['front', 'Front', 'Face the camera, arms relaxed at your sides.'], ['side', 'Side', 'Turn to your right, stand tall, arms relaxed.'], ['back', 'Back', 'Turn your back to the camera, arms relaxed.']];
const TIPS = ['Same spot and lighting every time', 'Morning, after the bathroom, before eating', 'Same clothes (or less), every time', 'Phone at chest height, or propped up with a 10-second timer'];
let cap = null;        // photo session in progress: {sid, step, blobs:{}, prev:{}}
let cmp = { a: null, b: null, pose: 'front', x: 50 };
let busy = '', lockErr = '', hiddenAt = 0, ctxRef = null;
const save = p => S.put('photos/main', p);
const sorted = () => G.photos().sessions.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1));

// Privacy: blank the screen when the app goes to the background; lock again after a minute away.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); document.body.classList.add('veil'); }
  else {
    document.body.classList.remove('veil');
    if (hiddenAt && Date.now() - hiddenAt > 60000 && !V.isRemembered() && V.unlocked()) { V.lock(); if (location.hash === '#body') window.dispatchEvent(new HashChangeEvent('hashchange')); }
  }
});
addEventListener('hashchange', () => { if (location.hash !== '#body') { V.clearViews(); if (cap) Object.values(cap.prev).forEach(u => URL.revokeObjectURL(u)); cap = null; } });

export async function render(el, ctx) {
  ctxRef = ctx;
  if (!Sync.user()) {
    el.innerHTML = `<h1 style="margin-bottom:12px">Body</h1><div class="card"><h3>${ic('lock')} Sign in first</h3>
      <p class="mut" style="margin:8px 0 14px">Progress photos are encrypted on your device, then synced so they show on your phone and computer. Sign in at the top of Settings to start.</p><a class="btn pri" href="#settings">Go to Settings</a></div>`;
    return;
  }
  if (!V.unlocked() && V.hasLock() && await V.tryRemembered()) { /* remembered on this device */ }
  if (!V.unlocked()) { el.innerHTML = lockHTML(); return; }
  if (cap) { el.innerHTML = capHTML(); return; }
  el.innerHTML = mainHTML(ctx);
  fill(el);
  V.flush().then(n => { if (n > 0) fx.toast(`${n} photo file${n > 1 ? 's' : ''} waiting to upload. They'll go up when you're back online.`); });
}

function lockHTML() {
  const first = !V.hasLock();
  return `<div class="vault"><div class="vlock">${ic('lock')}</div>
    <h1>${first ? 'Lock your photos' : 'Photos are locked'}</h1>
    <p class="mut" style="margin:8px 0 18px">${first ? 'Pick a passcode. Your photos are encrypted with it on this device before they sync, so nobody else (not even the database) can see them.' : 'Enter your passcode to view your progress photos.'}</p>
    <input id="vp1" type="password" autocomplete="${first ? 'new-password' : 'current-password'}" placeholder="Passcode (6+ characters)" aria-label="Passcode">
    ${first ? '<input id="vp2" type="password" autocomplete="new-password" placeholder="Type it again" aria-label="Confirm passcode" style="margin-top:10px">' : ''}
    <label class="chk"><input type="checkbox" id="vrem" checked> Remember on this device</label>
    ${first ? '<p class="warn">If you forget this passcode, your photos can\'t be recovered. Not even by you. Write it somewhere safe.</p>' : ''}
    ${lockErr ? `<p class="err">${esc(lockErr)}</p>` : ''}
    <button class="btn big pri" data-a="${first ? 'vSetup' : 'vUnlock'}" ${busy ? 'disabled' : ''}>${busy || (first ? 'Create passcode' : 'Unlock')}</button>
    ${first ? '' : '<button class="lnk" data-a="vForgot" style="margin-top:14px">Forgot it?</button>'}</div>`;
}

function capHTML() {
  const [pose, label, how] = POSES[cap.step], u = cap.prev[pose], first = !G.photos().sessions.length;
  return `<h1 style="margin-bottom:6px">Progress photos</h1>
  <div class="steps">${POSES.map(([p, l], i) => `<span class="${i === cap.step ? 'on' : cap.blobs[p] ? 'ok' : ''}">${cap.blobs[p] ? ic('check') : i + 1} ${l}</span>`).join('')}</div>
  ${cap.step === 0 ? `<div class="card tips"><b>${first ? 'Tips for photos you can compare' : 'Quick reminder'}</b><ul>${(first ? TIPS : TIPS.slice(0, 2)).map(t => `<li>${t}</li>`).join('')}</ul></div>` : ''}
  <div class="card shot"><h2>${label}</h2><p class="mut">${how}</p>
    <div class="frame">${u ? `<img src="${u}" alt="${label} photo preview">` : `<div class="ph">${ic('camera')}</div>`}</div>
    <div class="row" style="gap:10px;flex-wrap:wrap">
      <label class="btn ${u ? '' : 'pri'} sp">${ic('camera')} ${u ? 'Retake' : 'Take photo'}<input type="file" accept="image/*" capture="user" data-pose="${pose}" hidden></label>
      <label class="btn sp">Choose from gallery<input type="file" accept="image/*" data-pose="${pose}" hidden></label></div>
    ${busy ? `<p class="mut" style="margin-top:12px">${esc(busy)}</p>` : ''}
    <div class="row" style="gap:10px;margin-top:16px">
      <button class="btn ghost" data-a="capBack">${cap.step ? 'Back' : 'Cancel'}</button><span class="sp"></span>
      ${cap.step < 2 ? `<button class="btn blue" data-a="capNext" ${u ? '' : 'disabled'}>Next</button>` : `<button class="btn pri" data-a="capSave" ${u && !busy ? '' : 'disabled'}>Save photos</button>`}</div></div>`;
}

function mainHTML(ctx) {
  const ss = sorted(), b = G.bodyInfo(), due = G.photoDue(ctx.T), next = G.nextPhotoDate(ctx.T);
  if (ss.length >= 2) { if (!ss.find(s => s.id === cmp.a)) cmp.a = ss[0].id; if (!ss.find(s => s.id === cmp.b)) cmp.b = ss[ss.length - 1].id; }
  const A = ss.find(s => s.id === cmp.a), B = ss.find(s => s.id === cmp.b);
  const opt = sel => ss.map(s => `<option value="${s.id}" ${s.id === sel ? 'selected' : ''}>${fmtD(s.date)}${s.weight ? ' · ' + s.weight : ''}</option>`).join('');
  const diff = A && B && A.weight && B.weight ? Math.round((B.weight - A.weight) * 10) / 10 : null;
  return `<div class="row" style="margin-bottom:16px"><h1 class="sp">Body</h1><button class="btn sm ghost" data-a="vLock">${ic('lock')} Lock</button></div>
  <div class="stats">
    <div class="stat" style="color:var(--good)">${ic('scale')}<div><b>${b.start && b.n ? Math.max(0, b.down) + ' lbs' : '—'}</b><span>down so far</span></div></div>
    <div class="stat" style="color:var(--blue)">${ic('camera')}<div><b>${ss.length}</b><span>photo set${ss.length === 1 ? '' : 's'}</span></div></div>
  </div>
  <div class="card${due ? ' photo-due' : ''}" style="margin-bottom:16px"><div class="row"><div class="sp"><h3 style="margin:0">${due ? (due.why === '5lb' ? `Milestone photo: down ${due.lb} lbs` : due.why === 'first' ? 'Take your Day 1 photos' : "It's photo day") : 'Next photo day'}</h3>
    <p class="mut small">${due ? 'Front, side and back. +30 XP.' : `${fmtD(next)} · every 2 weeks, plus every ${b.step} lbs down`}</p></div>
    <button class="btn ${due ? 'pri' : ''}" data-a="capStart">${ic('camera')} ${due ? 'Start' : 'Extra set'}</button></div></div>
  ${ss.length >= 2 ? `<div class="lbl">Compare</div><div class="card cmp">
    <div class="row" style="gap:8px;flex-wrap:wrap"><select id="cmpA" aria-label="Before">${opt(cmp.a)}</select><span class="mut">vs</span><select id="cmpB" aria-label="After">${opt(cmp.b)}</select></div>
    <div class="seg">${POSES.map(([p, l]) => `<button class="${cmp.pose === p ? 'on' : ''}" data-a="cmpPose" data-p="${p}">${l}</button>`).join('')}</div>
    <div class="slide-cmp" style="--x:${cmp.x}%"><img id="cmpImgA" alt="Before"><img id="cmpImgB" class="top" alt="After"><i class="bar"></i>
      <span class="tag l">${A ? fmtD(A.date) : ''}</span><span class="tag r">${B ? fmtD(B.date) : ''}</span>
      <input type="range" id="cmpX" min="0" max="100" value="${cmp.x}" aria-label="Drag to compare"></div>
    ${diff != null ? `<p class="small" style="margin-top:10px;font-weight:800;color:${diff <= 0 ? 'var(--good)' : 'var(--head)'}">${diff <= 0 ? '−' + Math.abs(diff) : '+' + diff} lbs in ${daysBetween(A.date, B.date)} days</p>` : ''}</div>` : ''}
  <div class="lbl">Timeline</div>
  ${ss.length ? ss.slice().reverse().map(s => `<div class="card pset"><div class="row"><div class="sp"><b>${fmtD(s.date)}</b><small class="mut" style="display:block">${s.weight ? s.weight + ' lbs · ' : ''}${{ first: 'Day 1', '5lb': 'Milestone', '2wk': '2-week check', extra: 'Extra set' }[s.why] || ''}</small></div>
    <button class="btn ghost sm" data-a="delSet" data-id="${s.id}" aria-label="Delete this set">${ic('x')}</button></div>
    <div class="thumbs">${s.poses.map(p => `<img data-sid="${s.id}" data-pose="${p}" alt="${p}" ${V.cachedURL(s.id, p, true) ? `src="${V.cachedURL(s.id, p, true)}"` : ''}>`).join('')}</div></div>`).join('')
    : '<div class="card"><p class="mut">No photos yet. Your Day 1 set is the one you\'ll be most glad you took.</p></div>'}
  <p class="mut small" style="margin-top:14px">${ic('lock')} Encrypted on this device before upload. Backups and exports don't include photos. Settings has the passcode options.</p>`;
}

async function fill(el) {
  for (const im of $$('.thumbs img:not([src])', el)) V.view(im.dataset.sid, im.dataset.pose, true).then(u => { im.src = u; }).catch(() => { im.classList.add('bad'); });
  const a = $('#cmpImgA', el), b = $('#cmpImgB', el); if (!a) return;
  const ss = G.photos().sessions, A = ss.find(s => s.id === cmp.a), B = ss.find(s => s.id === cmp.b);
  if (A && A.poses.includes(cmp.pose)) V.view(A.id, cmp.pose).then(u => { a.src = u; }).catch(() => {});
  if (B && B.poses.includes(cmp.pose)) V.view(B.id, cmp.pose).then(u => { b.src = u; }).catch(() => {});
  $('#cmpX', el).oninput = e => { cmp.x = +e.target.value; e.target.parentElement.style.setProperty('--x', cmp.x + '%'); };
  $('#cmpA', el).onchange = e => { cmp.a = e.target.value; e.target.blur(); };
  $('#cmpB', el).onchange = e => { cmp.b = e.target.value; e.target.blur(); };
}

// File picked for a pose: shrink it right away (in memory only).
document.addEventListener('change', async e => {
  const f = e.target; if (!f.matches || !f.matches('input[type=file][data-pose]') || !cap || !f.files[0]) return;
  const pose = f.dataset.pose; busy = 'Preparing photo…'; rer();
  try { const blob = await V.shrink(f.files[0]); cap.blobs[pose] = blob; if (cap.prev[pose]) URL.revokeObjectURL(cap.prev[pose]); cap.prev[pose] = URL.createObjectURL(blob); }
  catch (err) { fx.toast("Couldn't read that photo. Try another."); }
  busy = ''; f.value = ''; rer();
});
const rer = () => ctxRef && ctxRef.rerender();

export const actions = {
  async vSetup(b, ctx) {
    ctxRef = ctx; const p1 = $('#vp1').value, p2 = $('#vp2').value, rem = $('#vrem').checked;
    if (p1.length < 6) { lockErr = 'Use at least 6 characters.'; return ctx.rerender(); }
    if (p1 !== p2) { lockErr = "Those don't match. Try again."; return ctx.rerender(); }
    lockErr = ''; busy = 'Locking…'; ctx.rerender();
    await V.setup(p1, rem); busy = ''; fx.sfx.level(); fx.toast('Passcode set. Your photos are private.'); ctx.rerender();
  },
  async vUnlock(b, ctx) {
    ctxRef = ctx; const p = $('#vp1').value, rem = $('#vrem').checked; if (!p) return;
    busy = 'Unlocking…'; lockErr = ''; ctx.rerender();
    const ok = await V.unlock(p, rem); busy = '';
    if (!ok) { lockErr = 'That passcode is not right.'; fx.sfx.undo(); }
    ctx.rerender();
  },
  async vForgot(b, ctx) {
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Tap again to delete all photos and start over'; return; }
    busy = 'Deleting…'; ctx.rerender(); const p = G.photos();
    await V.reset(p.sessions); p.sessions = []; save(p); busy = ''; fx.toast('Photos deleted. Pick a new passcode.'); ctx.rerender();
  },
  vLock(b, ctx) { V.lock(); V.forget(); ctx.rerender(); },
  capStart(b, ctx) { ctxRef = ctx; cap = { sid: uid(), step: 0, blobs: {}, prev: {}, why: (G.photoDue(ctx.T) || { why: 'extra' }).why }; window.scrollTo(0, 0); ctx.rerender(); },
  capBack(b, ctx) { if (cap.step) cap.step--; else { Object.values(cap.prev).forEach(u => URL.revokeObjectURL(u)); cap = null; } ctx.rerender(); },
  capNext(b, ctx) { if (cap.step < 2) cap.step++; window.scrollTo(0, 0); ctx.rerender(); },
  async capSave(b, ctx) {
    ctxRef = ctx; const c = cap; busy = 'Encrypting…'; ctx.rerender();
    try {
      for (const [p] of POSES) if (c.blobs[p]) await V.savePose(c.sid, p, c.blobs[p]);
      const T = ctx.T, d = G.day(T), pz = G.photos(), b0 = G.bodyInfo();
      pz.sessions.push({ id: c.sid, date: T, weight: d.weight || b0.cur || null, poses: POSES.map(x => x[0]).filter(p => c.blobs[p]), why: c.why });
      delete pz.milestone; delete pz.snooze; save(pz);
      busy = 'Uploading…'; ctx.rerender();
      const left = await V.flush();
      Object.values(c.prev).forEach(u => URL.revokeObjectURL(u)); cap = null; busy = '';
      ctx.act(() => G.award(T, 'photo:' + c.sid, 30));
      fx.moment({ title: 'Photo day done!', sub: left > 0 ? "Saved and encrypted. They'll upload when you're back online." : 'Encrypted and synced. Future you will love having these.', art: `<div class="art">${ic('camera')}</div>`, stats: [{ label: 'XP', value: 30, prefix: '+' }], sound: fx.sfx.level, confetti: true });
    } catch (e) { busy = ''; fx.toast(e.message); }
    ctx.rerender();
  },
  cmpPose(b, ctx) { cmp.pose = b.dataset.p; ctx.rerender(); },
  async delSet(b, ctx) {
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Delete?'; b.classList.add('danger'); return; }
    const p = G.photos(), s = p.sessions.find(x => x.id === b.dataset.id); if (!s) return;
    try { await V.removeSession(s.id, s.poses); } catch (e) { fx.toast(e.message); return; }
    p.sessions = p.sessions.filter(x => x.id !== s.id); save(p); fx.toast('Photo set deleted.'); ctx.rerender();
  },
};
