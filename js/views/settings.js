import * as G from '../game.js';
import * as Sync from '../sync.js';
import * as I from '../import.js';
import * as fx from '../fx.js';
import { esc, ic, uid, $ } from '../util.js';

const ICONS = ['star', 'bolt', 'ball', 'lift', 'scale', 'goal', 'timer', 'crown'];

function account() {
  if (!Sync.configured()) return `<div class="card"><h3>Sync is off</h3><p class="mut">Your data is saved on this device only. To sync your phone and computer, add your free Supabase project's keys to <b>config.js</b>. The README walks you through it.</p></div>`;
  const u = Sync.user(), st = Sync.getStatus();
  if (!u) return `<div class="card"><h3>Sign in to sync</h3><p class="mut small" style="margin-bottom:12px">Use the same account on your phone and computer. ${st.msg ? esc(st.msg) : ''}</p>
    <form id="authF" class="stack" autocomplete="on"><input id="aEmail" type="email" autocomplete="email" placeholder="Email" required style="width:100%">
    <input id="aPass" type="password" autocomplete="current-password" placeholder="Password (6+ characters)" minlength="6" required style="width:100%">
    <div class="row" style="gap:10px;flex-wrap:wrap"><button class="btn pri" type="submit" data-mode="in">Sign in</button><button class="btn blue" type="submit" data-mode="up">Create account</button></div></form>
    <p class="small" id="aMsg" style="margin-top:10px"></p></div>`;
  const label = { syncing: 'Syncing…', synced: 'All synced', error: 'Sync problem: ' + (st.msg || ''), offline: 'Offline. Will sync when you reconnect.', idle: 'Ready' }[st.state] || st.state;
  return `<div class="card"><h3>Account</h3><p>Signed in as <b>${esc(u.email)}</b></p><p class="mut small" style="margin:4px 0 12px">${esc(label)}</p>
    <div class="row" style="gap:10px"><button class="btn blue" data-a="syncNow">${ic('sync')} Sync now</button><button class="btn" data-a="signOut">Sign out</button></div></div>`;
}

export function render(el, ctx) {
  const c = ctx.c;
  el.innerHTML = `<h1 style="margin-bottom:16px">Settings</h1>
  ${account()}
  <div class="lbl">Habits</div>
  <div class="card"><p class="mut small" style="margin-bottom:12px">Size sets the XP. Small habits stay small, but every daily one counts toward your Perfect Day.</p>
    <div id="ed">${c.habits.map((h, i) => `<div class="ed${G.isTracker(h) ? ' tk' : ''}" data-i="${i}">
      <input data-f="name" value="${esc(h.name)}" aria-label="Habit name" id="hn${i}">
      ${G.isTracker(h) ? `<span class="small mut" style="grid-row:2;grid-column:1/-1;font-weight:800;margin:-2px 0 4px 6px">${{ sleep: 'Sleep slider', rating: 'End-of-day rating', mood: 'Mood check-in', clean: 'Private streak · rename it anything' }[h.kind]}</span>` : `      <select data-f="xp" aria-label="XP" id="hx${i}">${[5, 10, 15, 25, 40, 50].map(x => `<option value="${x}"${x === h.xp ? ' selected' : ''}>${x} XP</option>`).join('')}</select>
      <select data-f="sched" aria-label="When" id="hs${i}">${[['daily', 'Every day'], ['weekdays', 'Weekdays'], ['weekly', 'x per week'], ['counter', 'Counter']].map(([v, t]) => `<option value="${v}"${v === h.sched ? ' selected' : ''}>${t}</option>`).join('')}</select>`}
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
export const actions = {
  addHab() { const i = $('#newHab'), v = i.value.trim(); if (!v) return; const c = G.cfg(); c.habits.push({ id: uid(), name: v, xp: 10, sched: 'daily', icon: ICONS[c.habits.length % ICONS.length] }); i.value = ''; i.blur(); G.saveCfg(c); fx.sfx.tap(); },
  addTrk(b) { const t = G.TRACKERS.find(x => x.id === b.dataset.id), c = G.cfg(); if (!t || c.habits.some(h => h.id === t.id)) return; c.habits.push({ ...t }); G.saveCfg(c); fx.sfx.tap(); },
  delHab(b) { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = '?'; return; } const c = G.cfg(); c.habits.splice(+b.dataset.i, 1); G.saveCfg(c); },
  sound(b) { const c = G.cfg(); c.sound = c.sound === false; G.saveCfg(c); fx.setSound(c.sound); fx.sfx.check(); },
  backup() { I.downloadBackup(); fx.toast('Backup downloaded.'); },
  syncNow() { Sync.sync(true); },
  signOut(b, ctx) { Sync.signOut(); fx.toast('Signed out. Your data stays on this device.'); ctx.rerender(); },
};
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'newHab') document.querySelector('[data-a=addHab]')?.click(); });
