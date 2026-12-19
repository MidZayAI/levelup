import * as G from '../game.js';
import * as Sync from '../sync.js';
import * as I from '../import.js';
import * as fx from '../fx.js';
import * as Push from '../push.js';
import { esc, ic, uid, $ } from '../util.js';

const ICONS = ['star', 'bolt', 'ball', 'lift', 'scale', 'goal', 'timer', 'crown'];

export function syncText() {
  const st = Sync.getStatus();
  return { syncing: 'Syncing…', synced: 'All synced', error: 'Sync problem: ' + (st.msg || ''), offline: 'Offline. Will sync when you reconnect.', idle: 'Ready' }[st.state] || st.state;
}
let lastPush = '', lastSteps = ''; // last reminder-box contents, so redraws don't flash "Checking…"
function account() {
  if (!Sync.configured()) return `<div class="card"><h3>Sync is off</h3><p class="mut">Your data is saved on this device only. To sync your phone and computer, add your free Supabase project's keys to <b>config.js</b>. The README walks you through it.</p></div>`;
  const u = Sync.user(), st = Sync.getStatus();
  if (!u) return `<div class="card"><h3>Sign in to sync</h3><p class="mut small" style="margin-bottom:12px">Use the same account on your phone and computer. ${st.msg ? esc(st.msg) : ''}</p>
    <form id="authF" class="stack" autocomplete="on"><input id="aEmail" type="email" autocomplete="email" placeholder="Email" required style="width:100%">
    <input id="aPass" type="password" autocomplete="current-password" placeholder="Password (6+ characters)" minlength="6" required style="width:100%">
    <div class="row" style="gap:10px;flex-wrap:wrap"><button class="btn pri" type="submit" data-mode="in">Sign in</button><button class="btn blue" type="submit" data-mode="up">Create account</button></div></form>
    <p class="small" id="aMsg" style="margin-top:10px"></p></div>`;
  return `<div class="card"><h3>Account</h3><p>Signed in as <b>${esc(u.email)}</b></p><p class="mut small" id="syncLabel" style="margin:4px 0 12px">${esc(syncText())}</p>
    <div class="row" style="gap:10px"><button class="btn blue" data-a="syncNow">${ic('sync')} Sync now</button><button class="btn" data-a="signOut">Sign out</button></div></div>`;
}

export function render(el, ctx) {
  const c = ctx.c;
  el.innerHTML = `<h1 style="margin-bottom:16px">Settings</h1>
  ${account()}
  <div class="lbl">Reminders</div>
  <div class="card stack" id="remCard">
    <p class="mut small">Nudges on this device, only when you actually need one. Needs sign-in.</p>
    <div id="pushState" class="row" style="gap:10px;flex-wrap:wrap;min-height:44px">${lastPush || '<span class="mut small">Checking…</span>'}</div>
    <div class="row" style="gap:10px;flex-wrap:wrap"><button class="btn sm" data-a="pushCheck">Run checkup</button><button class="btn sm ghost" data-a="pushRe">Re-connect this phone</button></div>
    <div id="pushSteps" class="checkup">${lastSteps}</div>
    ${[['wake', 'Wake up', 'At your wake goal, if you haven\'t tapped "I\'m up"'], ['eve', 'Evening check-in', 'If eating, mood or your streak tracker aren\'t logged'], ['risk', 'Streak at risk', 'If today doesn\'t count toward your streak yet']].map(([k, t, d]) => {
      const r = (c.remind || {})[k] || {};
      return `<div class="row rem"><div class="sp"><b style="color:var(--head)">${t}</b><small class="mut" style="display:block">${d}</small></div>
        ${k === 'wake' ? `<span class="small mut" style="font-weight:800">${G.fmtTime(c.wake?.goal || '09:00')}</span>` : `<input type="time" id="rt_${k}" value="${esc(r.t || '20:00')}" aria-label="${t} time" style="width:150px;padding:0 8px">`}
        <button class="btn sm ${r.on ? 'pri' : ''}" data-a="remTog" data-k="${k}">${r.on ? 'On' : 'Off'}</button></div>`; }).join('')}
  </div>
  <div class="lbl">Routines</div>
  <div class="card stack">${(c.routines || []).map((r, ri) => `<div class="rted"><input id="rtn_${ri}" value="${esc(r.name)}" aria-label="Routine name" style="width:100%;font-weight:800">
    <div class="tags" style="margin-top:8px">${c.habits.filter(h => !G.isTracker(h) && h.sched !== 'counter').map(h => `<button class="chip tag${r.habits.includes(h.id) ? ' on' : ''}" data-a="rtHab" data-r="${ri}" data-h="${esc(h.id)}">${esc(h.name)}</button>`).join('')}</div></div>`).join('')}
    <p class="mut small">Tap habits to put them in a routine. On Today, run it as a quick checklist; finishing every step gives +10 XP.</p></div>
  <div class="lbl">Body</div>
  <div class="card stack">${(() => { const b = G.bodyInfo(); return `
    <label class="row" style="font-weight:800">Start weight<span class="sp"></span><input type="number" step="0.1" inputmode="decimal" id="bStart" value="${esc(c.body?.start ?? '')}" placeholder="${b.start ?? 'lbs'}" style="width:120px"></label>
    <label class="row" style="font-weight:800">Goal weight<span class="sp"></span><input type="number" step="0.1" inputmode="decimal" id="bGoal" value="${esc(c.body?.goal ?? '')}" placeholder="lbs" style="width:120px"></label>
    <label class="row" style="font-weight:800">Milestone every<span class="sp"></span><select id="bStep" style="width:120px">${[2, 5, 10].map(n => `<option value="${n}" ${(+c.body?.step || 5) === n ? 'selected' : ''}>${n} lbs</option>`).join('')}</select></label>
    <p class="mut small">Start weight defaults to your first weigh-in. Milestones use your 7-day average, so one heavy day never takes anything away.</p>`; })()}
    ${c.photoLock ? `<div class="row rem" style="flex-wrap:wrap;gap:8px"><b class="sp" style="color:var(--head)">Photo passcode</b><button class="btn sm" data-a="pcChange">Change passcode</button></div>
    <div id="pcBox" hidden class="stack"><input type="password" id="pcOld" placeholder="Current passcode" autocomplete="current-password"><input type="password" id="pcNew" placeholder="New passcode (6+)" autocomplete="new-password"><button class="btn pri" data-a="pcSave">Save new passcode</button></div>` : ''}
  </div>
  <div class="lbl">Wake-up goal</div>
  <div class="card"><label class="row" style="font-weight:800">Be up by<span class="sp"></span><input type="time" id="wakeGoal" value="${esc(c.wake?.goal || '09:00')}" style="width:140px"></label>
    <p class="mut small" style="margin-top:8px">Start near when you wake now. After 5 on-time mornings in a week, the app offers moving it 15 minutes earlier.</p></div>
  <div class="lbl">Your reasons</div>
  <div class="card"><p class="mut small" style="margin-bottom:8px">Shown first when you tap "Having an urge?". One per line. Only you see these.</p>
    <textarea id="reasons" rows="4" class="ta">${esc((c.reasons || []).join('\n'))}</textarea></div>
  <div class="lbl">Mood tags</div>
  <div class="card"><p class="mut small" style="margin-bottom:8px">Tap these after your mood check-in. Progress shows which ones go with your best days. Comma-separated.</p>
    <textarea id="tagsIn" rows="2" class="ta">${esc((c.tags || []).join(', '))}</textarea></div>
  <div class="lbl">Money</div>
  <div class="card"><label class="row" style="font-weight:800">Money section<span class="sp"></span><button class="btn sm ${c.money ? 'pri' : ''}" data-a="moneyTog">${c.money ? 'On' : 'Off'}</button></label>
    <p class="mut small" style="margin-top:8px">Paychecks, savings goals and a weekly money check-in. Turn on when you start a job.</p></div>
  <div class="lbl">Habits</div>
  <div class="card"><p class="mut small" style="margin-bottom:12px">Size sets the XP. Small habits stay small, but every daily one counts toward your Perfect Day.</p>
    <div id="ed">${c.habits.map((h, i) => `<div class="ed${G.isTracker(h) ? ' tk' : ''}" data-i="${i}">
      <input data-f="name" value="${esc(h.name)}" aria-label="Habit name" id="hn${i}">
      ${G.isTracker(h) ? `<span class="small mut" style="grid-row:2;grid-column:1/-1;font-weight:800;margin:-2px 0 4px 6px">${{ sleep: 'Sleep slider', rating: 'End-of-day rating', mood: 'Mood check-in', clean: 'Private streak · rename it anything' }[h.kind]}</span>` : `      <select data-f="xp" aria-label="XP" id="hx${i}">${[5, 10, 15, 25, 40, 50].map(x => `<option value="${x}"${x === h.xp ? ' selected' : ''}>${x} XP</option>`).join('')}</select>
      <select data-f="sched" aria-label="When" id="hs${i}">${[['daily', 'Every day'], ['weekdays', 'Weekdays'], ['weekly', 'x per week'], ['counter', 'Counter'], ['bonus', 'Bonus (optional)']].map(([v, t]) => `<option value="${v}"${v === h.sched ? ' selected' : ''}>${t}</option>`).join('')}</select>`}
      <button class="btn ghost" data-a="delHab" data-i="${i}" aria-label="Delete ${esc(h.name)}">${ic('x')}</button></div>`).join('')}</div>
    ${G.TRACKERS.filter(t => !c.habits.some(h => h.id === t.id)).map(t => `<button class="btn sm" style="margin:10px 8px 0 0" data-a="addTrk" data-id="${t.id}">${ic('plus')} ${esc(t.name)}</button>`).join('')}
    <div class="addrow" style="margin-top:10px"><input id="newHab" placeholder="New habit, e.g. Drink water" aria-label="New habit"><button class="btn pri" data-a="addHab">Add</button></div></div>
  <div class="lbl">Game</div>
  <div class="card stack">
    <label class="row" style="font-weight:800">Daily XP goal<span class="sp"></span><select id="dGoal">${[50, 100, 150, 200, 300].map(x => `<option value="${x}"${x === (c.dailyGoal || 100) ? ' selected' : ''}>${x} XP</option>`).join('')}</select></label>
    <label class="row" style="font-weight:800">Sound effects<span class="sp"></span><button class="btn sm ${c.sound !== false ? 'pri' : ''}" data-a="sound">${c.sound !== false ? 'On' : 'Off'}</button></label>
  </div>
  <div class="lbl">Your data</div>
  <div class="card stack">
    <div><h3>Backup</h3><p class="mut small" style="margin-bottom:10px">Download everything to a file, or restore from one.</p>
      <div class="row" style="gap:10px;flex-wrap:wrap"><button class="btn blue" data-a="backup">Download backup</button><label class="btn">Restore from file<input type="file" id="restoreF" accept=".json,application/json" hidden></label></div></div>
    <div class="drop"><h3>Import from Google Keep</h3><p class="mut small" style="margin:6px 0 12px">Export Keep from Google Takeout, unzip it, then pick all the .json files in the Keep folder. Notes with lines like 4/10 become shooting sessions; notes with SUPERSET become workouts. Importing again won't make duplicates.</p>
      <label class="btn pri">Choose Keep files<input type="file" id="keepF" accept=".json,application/json" multiple hidden></label><p class="small" id="keepMsg" style="margin-top:10px"></p></div>
  </div>
  <p class="mut small" style="margin-top:20px">Level up runs in your browser. With sync on, your data lives in your own Supabase project.</p>`;

  $('#ed', el).oninput = e => {
    const r = e.target.closest('.ed'); if (!r) return;
    clearTimeout(r._t); r._t = setTimeout(() => {
      const cc = G.cfg(), h = cc.habits[+r.dataset.i]; if (!h) return; const f = e.target.dataset.f, v = e.target.value;
      if (f === 'xp') h.xp = +v; else if (f === 'sched') { h.sched = v; if (v === 'weekly' && !h.per) h.per = 2; } else h.name = v.trim() || h.name;
      G.saveCfg(cc);
    }, 350);
  };
  $('#ed', el).onchange = e => e.target.blur();
  const saveText = (id, f) => { const t = $(id, el); if (t) t.onchange = () => { const cc = G.cfg(); f(cc, t.value); G.saveCfg(cc); fx.toast('Saved.'); }; };
  const num = v => (v === '' ? null : Math.round(parseFloat(v) * 10) / 10 || null);
  saveText('#bStart', (cc, v) => { cc.body = { ...(cc.body || {}), start: num(v) }; });
  saveText('#bGoal', (cc, v) => { cc.body = { ...(cc.body || {}), goal: num(v) }; });
  saveText('#bStep', (cc, v) => { cc.body = { ...(cc.body || {}), step: +v || 5 }; });
  (c.routines || []).forEach((r, ri) => saveText('#rtn_' + ri, (cc, v) => { if (v.trim() && cc.routines[ri]) cc.routines[ri].name = v.trim(); }));
  saveText('#reasons', (cc, v) => { cc.reasons = v.split('\n').map(x => x.trim()).filter(Boolean); });
  saveText('#tagsIn', (cc, v) => { cc.tags = v.split(',').map(x => x.trim()).filter(Boolean); });
  saveText('#wakeGoal', (cc, v) => { if (!v) return; cc.wake = { ...(cc.wake || {}), goal: v }; cc.remind = cc.remind || {}; cc.remind.wake = { ...(cc.remind.wake || { on: true }), t: v }; });
  ['eve', 'risk'].forEach(k => saveText('#rt_' + k, (cc, v) => { if (!v) return; cc.remind = cc.remind || {}; cc.remind[k] = { ...(cc.remind[k] || { on: true }), t: v }; }));
  pushState(el);
  $('#dGoal', el).onchange = e => { const cc = G.cfg(); cc.dailyGoal = +e.target.value; G.saveCfg(cc); e.target.blur(); };
  const auth = $('#authF', el);
  if (auth) auth.onsubmit = async e => {
    e.preventDefault(); const mode = e.submitter?.dataset.mode || 'in', msg = $('#aMsg', el);
    const em = $('#aEmail', el).value.trim(), pw = $('#aPass', el).value;
    msg.textContent = mode === 'up' ? 'Creating account…' : 'Signing in…'; msg.style.color = '';
    try {
      const r = mode === 'up' ? await Sync.signUp(em, pw) : await Sync.signIn(em, pw);
      if (r === 'confirm') { msg.textContent = 'Check your email to confirm your account, then sign in here.'; return; }
      document.activeElement?.blur(); fx.toast('Signed in. Syncing…'); ctx.rerender();
    } catch (err) { msg.textContent = err.message; msg.style.color = 'var(--red-d)'; }
  };
  $('#restoreF', el).onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const n = await I.restoreBackup(f); fx.toast(`Restored ${n} items.`); } catch (err) { fx.toast(err.message); }
    e.target.value = '';
  };
  $('#keepF', el).onchange = async e => {
    const r = await I.importKeep(e.target.files); e.target.value = '';
    const t = `Imported ${r.shoot} shooting session${r.shoot === 1 ? '' : 's'} and ${r.lift} workout${r.lift === 1 ? '' : 's'}. Skipped ${r.skipped} other note${r.skipped === 1 ? '' : 's'}.`;
    fx.toast(t); const m = $('#keepMsg'); if (m) m.textContent = t;
  };
}
async function pushState(el) {
  const box = $('#pushState', el); if (!box) return;
  let h;
  if (!Push.supported()) h = '<span class="mut small">This browser can\'t show reminders. On Android, open the app in Chrome.</span>';
  else if (!Sync.user()) h = '<span class="mut small">Sign in above first, then turn reminders on.</span>';
  else {
    const sub = await Push.current().catch(() => null), on = sub && Notification.permission === 'granted';
    h = on ? `<span class="good small" style="font-weight:800">${ic('bell')} On for this device</span><span class="sp"></span><button class="btn sm blue" data-a="pushTest">Send a test</button><button class="btn sm" data-a="pushOff">Turn off</button>`
      : `<button class="btn pri" data-a="pushOn">${ic('bell')} Turn on reminders</button>`;
  }
  if (h !== lastPush || box.innerHTML !== h) { lastPush = h; if (box.isConnected) box.innerHTML = h; }
}

export const actions = {
  rtHab(b) { const c = G.cfg(), r = c.routines[+b.dataset.r], id = b.dataset.h; if (!r) return; r.habits = r.habits.includes(id) ? r.habits.filter(x => x !== id) : [...r.habits, id]; G.saveCfg(c); fx.sfx.tap(); },
  pcChange() { const x = $('#pcBox'); x.hidden = !x.hidden; if (!x.hidden) $('#pcOld').focus(); },
  async pcSave(b, ctx) {
    const o = $('#pcOld').value, n = $('#pcNew').value;
    if (n.length < 6) { fx.toast('New passcode needs 6+ characters.'); return; }
    b.disabled = true; const V = await import('../vault.js'), ok = await V.changePass(o, n); b.disabled = false;
    if (!ok) { fx.toast('Current passcode is not right.'); return; }
    await V.forget(); V.lock(); fx.toast('Passcode changed. Unlock Body with the new one.'); ctx.rerender();
  },
  async pushOn(b, ctx) {
    b.disabled = true; b.textContent = 'Turning on…';
    try { await Push.enable(); fx.sfx.level(); fx.toast('Reminders are on. Running a checkup…'); await actions.pushCheck(null, ctx); }
    catch (e) { fx.toast(e.message); }
    lastPush = ''; ctx.rerender();
  },
  async pushCheck(b, ctx) {
    if (b) b.disabled = true;
    const draw = steps => { lastSteps = steps.map(s => `<div class="ck ${s.ok ? 'ok' : 'bad'}"><b>${s.ok ? '✅' : '❌'} ${esc(s.name)}</b><small>${esc(s.msg || '')}</small>${s.ok && !/Did it pop up/.test(s.msg) ? '' : `<small class="fix">${esc(s.fix || '')}</small>`}</div>`).join(''); const box = $('#pushSteps'); if (box) box.innerHTML = lastSteps; };
    lastSteps = '<p class="mut small">Checking…</p>'; const box = $('#pushSteps'); if (box) box.innerHTML = lastSteps;
    try { await Push.checkup(draw); } catch (e) { fx.toast(e.message); }
    if (b) b.disabled = false; lastPush = ''; pushState(document);
  },
  async pushRe(b, ctx) {
    b.disabled = true; b.textContent = 'Re-connecting…';
    try { await Push.reconnect(); fx.toast('Phone re-connected.'); await actions.pushCheck(null, ctx); } catch (e) { fx.toast(e.message); }
    b.disabled = false; b.textContent = 'Re-connect this phone';
  },
  async pushOff(b, ctx) { await Push.disable(); fx.toast('Reminders off for this device.'); ctx.rerender(); },
  async pushTest(b) { b.disabled = true; try { const j = await Push.test(), bad = (j.results || []).find(r => !r.ok); fx.toast(j.sent ? 'Test sent. It should pop up in a few seconds.' : bad ? `Push service said no (${bad.status}). Run the checkup.` : 'No devices found. Tap Re-connect this phone.'); } catch (e) { fx.toast(e.message); } b.disabled = false; },
  remTog(b) { const c = G.cfg(), k = b.dataset.k; c.remind = c.remind || {}; c.remind[k] = { ...(c.remind[k] || {}), on: !(c.remind[k] || {}).on }; G.saveCfg(c); fx.sfx.tap(); },
  moneyTog() { const c = G.cfg(); c.money = !c.money; G.saveCfg(c); fx.sfx.tap(); },
  addHab() { const i = $('#newHab'), v = i.value.trim(); if (!v) return; const c = G.cfg(); c.habits.push({ id: uid(), name: v, xp: 10, sched: 'daily', icon: ICONS[c.habits.length % ICONS.length] }); i.value = ''; i.blur(); G.saveCfg(c); fx.sfx.tap(); },
  addTrk(b) { const t = G.TRACKERS.find(x => x.id === b.dataset.id), c = G.cfg(); if (!t || c.habits.some(h => h.id === t.id)) return; c.habits.push({ ...t }); G.saveCfg(c); fx.sfx.tap(); },
  delHab(b) { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = '?'; return; } const c = G.cfg(); c.habits.splice(+b.dataset.i, 1); G.saveCfg(c); },
  sound(b) { const c = G.cfg(); c.sound = c.sound === false; G.saveCfg(c); fx.setSound(c.sound); fx.sfx.check(); },
  backup() { I.downloadBackup(); fx.toast('Backup downloaded.'); },
  syncNow() { Sync.sync(true); },
  signOut(b, ctx) { Sync.signOut(); fx.toast('Signed out. Your data stays on this device.'); ctx.rerender(); },
};
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'newHab') document.querySelector('[data-a=addHab]')?.click(); });
