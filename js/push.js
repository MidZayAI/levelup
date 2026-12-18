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
  const j = sub.toJSON();
  const r = await fetch(Sync.baseUrl() + '/rest/v1/push_subs?on_conflict=endpoint', {
    method: 'POST', headers: { ...h, Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York' }),
  });
  if (!r.ok) throw new Error('Could not save this device (' + r.status + ').');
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
  return j.sent || 0;
}
