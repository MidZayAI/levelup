// Sync with your own Supabase project, using its plain REST API (no library).
import * as store from './store.js';

const CFG = window.LEVELUP_CONFIG || {};
const URL_ = (CFG.supabaseUrl || '').replace(/\/$/, '');
const KEY = CFG.supabaseAnonKey || '';
export const configured = () => !!(URL_ && KEY && !URL_.includes('YOUR-PROJECT'));

const LS = 'levelup-session';
let session = null;
try { session = JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) {}
let status = { state: configured() ? (session ? 'idle' : 'signed-out') : 'local', msg: '' };
const subs = new Set();
export const onStatus = fn => { subs.add(fn); fn(status); };
function setStatus(state, msg = '') { status = { state, msg, at: Date.now() }; subs.forEach(f => f(status)); }
export const getStatus = () => status;

// The confirmation email links back here with the sign-in tokens after "#". Pick them up, then tidy the address.
if (configured() && location.hash.includes('access_token=')) {
  const p = new URLSearchParams(location.hash.slice(1));
  const at = p.get('access_token');
  try {
    const u = JSON.parse(atob(at.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    session = { access_token: at, refresh_token: p.get('refresh_token'), expires_at: Date.now() + (+p.get('expires_in') || 3600) * 1000, user: { id: u.sub, email: u.email } };
    localStorage.setItem(LS, JSON.stringify(session));
    status = { state: 'idle', msg: '' };
  } catch (e) {}
  history.replaceState(null, '', location.pathname + location.search + '#today');
} else if (location.hash.includes('error_description=')) {
  history.replaceState(null, '', location.pathname + location.search + '#settings');
}
export const user = () => session?.user || null;

function save(s) { session = s; try { s ? localStorage.setItem(LS, JSON.stringify(s)) : localStorage.removeItem(LS); } catch (e) {} }
const hdr = (auth = true) => ({ apikey: KEY, 'Content-Type': 'application/json', ...(auth && session ? { Authorization: 'Bearer ' + session.access_token } : {}) });

async function authCall(path, body) {
  const r = await fetch(URL_ + '/auth/v1/' + path, { method: 'POST', headers: hdr(false), body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.msg || j.error_description || j.message || 'Sign-in failed (' + r.status + ')');
  return j;
}
function keep(j) { save({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (j.expires_in || 3600) * 1000, user: { id: j.user.id, email: j.user.email } }); }

export async function signUp(email, password) {
  const j = await authCall('signup', { email, password });
  if (j.access_token) { keep(j); setStatus('idle'); sync(); return 'in'; }
  return 'confirm';
}
export async function signIn(email, password) {
  const j = await authCall('token?grant_type=password', { email, password });
  keep(j); setStatus('idle'); await sync(true); return 'in';
}
export function signOut() {
  if (session) fetch(URL_ + '/auth/v1/logout', { method: 'POST', headers: hdr() }).catch(() => {});
  save(null); try { localStorage.removeItem('levelup-lastpull'); } catch (e) {}
  setStatus('signed-out');
}
async function fresh() {
  if (!session) return false;
  if (Date.now() < session.expires_at - 60000) return true;
  try { keep(await authCall('token?grant_type=refresh_token', { refresh_token: session.refresh_token })); return true; }
  catch (e) { save(null); setStatus('signed-out', 'Please sign in again.'); return false; }
}

// Signed-in headers for other features (reminders). Refreshes the session if needed.
export async function authHeaders() { if (!(await fresh())) throw new Error('Sign in first (top of Settings).'); return hdr(); }
export const baseUrl = () => URL_;
export const anonKey = () => KEY;

let busy = false, again = false;
export async function sync(full = false) {
  if (!configured() || !session) return;
  if (!navigator.onLine) { setStatus('offline'); return; }
  if (busy) { again = true; return; }
  busy = true; setStatus('syncing');
  try {
    if (!(await fresh())) return;
    // push
    const dirty = store.dirtyDocs();
    for (let i = 0; i < dirty.length; i += 200) {
      const chunk = dirty.slice(i, i + 200);
      const r = await fetch(URL_ + '/rest/v1/docs?on_conflict=user_id,path', {
        method: 'POST', headers: { ...hdr(), Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(chunk.map(d => ({ user_id: session.user.id, path: d.path, data: d.data, deleted: d.deleted, updated_at: d.updated_at }))),
      });
      if (!r.ok) throw new Error('Upload failed (' + r.status + ')');
      chunk.forEach(d => store.markClean(d.path, d.updated_at));
    }
    // pull
    let since = full ? '1970-01-01T00:00:00Z' : (localStorage.getItem('levelup-lastpull') || '1970-01-01T00:00:00Z');
    for (;;) {
      const r = await fetch(URL_ + `/rest/v1/docs?select=path,data,deleted,updated_at,synced_at&synced_at=gt.${encodeURIComponent(since)}&order=synced_at.asc&limit=1000`, { headers: hdr() });
      if (!r.ok) throw new Error('Download failed (' + r.status + ')');
      const rows = await r.json();
      store.applyRemote(rows);
      if (rows.length) { since = rows[rows.length - 1].synced_at; localStorage.setItem('levelup-lastpull', since); }
      if (rows.length < 1000) break;
    }
    setStatus('synced');
  } catch (e) {
    setStatus('error', e.message);
  } finally {
    busy = false;
    if (again) { again = false; setTimeout(sync, 300); }
  }
}

let t;
export function start() {
  store.setOnDirty(() => { clearTimeout(t); t = setTimeout(sync, 1500); });
  addEventListener('online', () => sync());
  addEventListener('focus', () => sync());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
  setInterval(() => sync(), 60000);
  sync();
}
