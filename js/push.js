// Phone reminders (Web Push). This device's subscription is saved to your own Supabase project;
// the "remind" function there decides when to send, using your settings and that day's log.
import * as Sync from './sync.js';

export const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const fn = () => Sync.baseUrl() + '/functions/v1/remind';
const b64 = s => { const p = '='.repeat((4 - s.length % 4) % 4), r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, c => c.charCodeAt(0)); };

async function registration() {
  const r = await navigator.serviceWorker.getRegistration();
  if (r) return r;
  await navigator.serviceWorker.register('sw.js');
  return navigator.serviceWorker.ready;
}
export async function current() {
  if (!supported()) return null;
  const r = await navigator.serviceWorker.getRegistration();
  return r ? r.pushManager.getSubscription() : null;
}

export async function enable() {
  if (!supported()) throw new Error('This browser does not support notifications. On Android, use Chrome.');
  const h = await Sync.authHeaders();
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Notifications are blocked. Allow them for this site in your browser settings, then try again.');
  const reg = await registration();
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const k = await fetch(fn() + '?key=1', { headers: { apikey: Sync.anonKey(), Authorization: 'Bearer ' + Sync.anonKey() } }).then(r => r.json());
    if (!k.publicKey) throw new Error('Reminder service is not set up yet.');
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(k.publicKey) });
  }
  await saveSub(sub, h);
}
async function saveSub(sub, h) {
  const j = sub.toJSON();
  const r = await fetch(Sync.baseUrl() + '/rest/v1/push_subs?on_conflict=endpoint', {
    method: 'POST', headers: { ...h, Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York' }),
  });
  if (!r.ok) throw new Error('Could not save this phone to your account (' + r.status + '): ' + (await r.text()).slice(0, 160));
}

export async function disable() {
  const sub = await current(); if (!sub) return;
  try { const h = await Sync.authHeaders(); await fetch(Sync.baseUrl() + '/rest/v1/push_subs?endpoint=eq.' + encodeURIComponent(sub.endpoint), { method: 'DELETE', headers: h }); } catch (e) {}
  await sub.unsubscribe();
}

export async function test() {
  const h = await Sync.authHeaders();
  const r = await fetch(fn(), { method: 'POST', headers: h, body: JSON.stringify({ test: true }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Test failed (' + r.status + ')');
  return j;
}

// Fresh subscription: fixes a stale or broken one.
export async function reconnect() {
  const sub = await current().catch(() => null);
  if (sub) { try { const h = await Sync.authHeaders(); await fetch(Sync.baseUrl() + '/rest/v1/push_subs?endpoint=eq.' + encodeURIComponent(sub.endpoint), { method: 'DELETE', headers: h }); } catch (e) {} await sub.unsubscribe().catch(() => {}); }
  await enable();
}

// Step-by-step checkup. Each step: {name, ok, msg, fix}. Stops at the first hard failure.
export async function checkup(onStep) {
  const steps = [], add = (name, ok, msg, fix) => { const s = { name, ok, msg, fix }; steps.push(s); onStep && onStep(steps); return ok; };
  const ua = navigator.userAgent, chrome = /Chrome\//.test(ua) && !/SamsungBrowser|EdgA|OPR|wv\)/.test(ua);
  if (!add('Browser can show notifications', supported(), supported() ? (chrome ? 'Chrome' : 'Supported') : 'Not supported here',
    'On Android, open the app in Chrome (not Samsung Internet or an in-app browser), then add it to your home screen from Chrome.')) return steps;
  const perm = Notification.permission;
  if (!add('Permission', perm === 'granted', perm === 'granted' ? 'Allowed' : perm === 'denied' ? 'Blocked' : 'Not asked yet',
    perm === 'denied' ? 'Chrome → ⋮ → Settings → Site settings → Notifications → find midzayai.github.io → Allow. Then run the checkup again.' : 'Tap "Turn on reminders" above and choose Allow.')) return steps;
  let reg = null;
  try { reg = await registration(); } catch (e) {}
  if (!add('App service worker', !!(reg && (reg.active || reg.waiting || reg.installing)), reg ? 'Running' : 'Missing', 'Close the app fully and reopen it, then run the checkup again.')) return steps;
  try {
    await reg.showNotification('Level up: local test', { body: 'If you can see this, Android shows notifications from the app.', icon: 'icons/icon-192.png', tag: 'levelup-local' });
    add('Phone can display a notification', true, 'Sent one from this phone just now. Did it pop up?',
      "If nothing appeared: Android Settings → Apps → Chrome → Notifications → turn on everything (including \"Sites\"). Also Battery → Chrome → Unrestricted. Check Do Not Disturb is off.");
  } catch (e) { if (!add('Phone can display a notification', false, e.message, 'Android Settings → Apps → Chrome → Notifications → turn on.')) return steps; }
  const sub = await reg.pushManager.getSubscription();
  if (!add('This phone is subscribed', !!sub, sub ? 'Yes' : 'No', 'Tap "Re-connect this phone" below.')) return steps;
  let h; try { h = await Sync.authHeaders(); } catch (e) { add('Signed in', false, e.message, 'Sign in at the top of Settings.'); return steps; }
  let saved = [];
  try { const r = await fetch(Sync.baseUrl() + '/rest/v1/push_subs?select=endpoint,tz,created_at', { headers: h }); saved = r.ok ? await r.json() : []; } catch (e) {}
  let mine = saved.some(x => x.endpoint === sub.endpoint), fixMsg = '';
  if (!mine) { try { await saveSub(sub, h); mine = true; fixMsg = ' (it was missing, so I saved it now)'; } catch (e) { fixMsg = ': ' + e.message; } }
  if (!add('Phone saved to your account', mine, (mine ? 'Yes' : 'No') + fixMsg + ` · ${saved.length} device${saved.length === 1 ? '' : 's'} on your account`, 'Tap "Re-connect this phone". If it keeps failing, send Claude a screenshot.')) return steps;
  try {
    const j = await test(), me = (j.results || []).find(x => x.endpoint === sub.endpoint) || (j.results || [])[0];
    add('Server sent a test', me ? !!me.ok : (j.sent || 0) > 0, me ? (me.ok ? 'Delivered to the push service. It should pop up in a few seconds.' : `Rejected (${me.status || '?'}): ${me.msg || ''}`) : `Sent ${j.sent || 0}`,
      me && !me.ok && (me.status === 404 || me.status === 410) ? 'This subscription expired. Tap "Re-connect this phone".' : 'If the local test popped up but this one never does, Chrome may be killed in the background: set Battery → Chrome → Unrestricted.');
  } catch (e) { add('Server sent a test', false, e.message, 'The reminder service may be down. Send Claude a screenshot.'); }
  return steps;
}
