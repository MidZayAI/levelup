// Encrypted photo vault. Photos are encrypted on this device before upload; the passcode never leaves it.
// A random photo key (AES-GCM 256) encrypts every photo. Your passcode (PBKDF2, 600k rounds) only wraps
// that key, so changing the passcode never touches the photos. The server only ever sees scrambled bytes.
import * as G from './game.js';
import * as Sync from './sync.js';

const ITER = 600000, BUCKET = 'photos', te = new TextEncoder();
const b64 = u => { let s = ''; new Uint8Array(u).forEach(c => { s += String.fromCharCode(c); }); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

let key = null, remembered = false;
const urls = new Map(); // path -> object URL of a decrypted image (memory only)
export const unlocked = () => !!key;
export const isRemembered = () => remembered;
export const hasLock = () => !!G.cfg().photoLock;
export function lock() { key = null; clearViews(); }
export function clearViews() { urls.forEach(u => URL.revokeObjectURL(u)); urls.clear(); }

// ---------- small IndexedDB: remembered key + encrypted copies ----------
let dbp = null;
function db() {
  return dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open('levelup-vault', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('blobs'); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
}
async function idb(store, op, k, v) {
  const d = await db();
  return new Promise((res, rej) => {
    const s = d.transaction(store, op === 'get' || op === 'keys' ? 'readonly' : 'readwrite').objectStore(store);
    const r = op === 'get' ? s.get(k) : op === 'put' ? s.put(v, k) : op === 'keys' ? s.getAllKeys() : s.delete(k);
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}

// ---------- crypto ----------
async function kek(pass, salt) {
  const base = await crypto.subtle.importKey('raw', te.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function seal(k, bytes) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, bytes));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return out;
}
async function unseal(k, data) { const u = new Uint8Array(data); return crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, k, u.slice(12)); }
const useKey = raw => crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
async function unwrap(pass) {
  const L = G.cfg().photoLock;
  try { return new Uint8Array(await unseal(await kek(pass, unb64(L.salt)), unb64(L.wrapped))); } catch (e) { return null; }
}
async function keep(remember) {
  remembered = !!remember;
  if (remember) await idb('kv', 'put', 'key', { id: G.cfg().photoLock.id, key }); else await idb('kv', 'del', 'key').catch(() => {});
}

export async function setup(pass, remember) {
  const raw = crypto.getRandomValues(new Uint8Array(32)), salt = crypto.getRandomValues(new Uint8Array(16));
  const wrapped = await seal(await kek(pass, salt), raw);
  const c = G.cfg(); c.photoLock = { v: 1, id: Math.random().toString(36).slice(2), salt: b64(salt), wrapped: b64(wrapped) }; G.saveCfg(c);
  key = await useKey(raw); raw.fill(0); await keep(remember);
}
export async function unlock(pass, remember) {
  const raw = await unwrap(pass); if (!raw) return false;
  key = await useKey(raw); raw.fill(0); await keep(remember); return true;
}
export async function tryRemembered() {
  if (key) return true; if (!hasLock()) return false;
  const r = await idb('kv', 'get', 'key').catch(() => null);
  if (!r || r.id !== G.cfg().photoLock.id) return false;
  key = r.key; remembered = true; return true;
}
export async function forget() { remembered = false; await idb('kv', 'del', 'key').catch(() => {}); }
export async function changePass(oldPass, newPass) {
  const raw = await unwrap(oldPass); if (!raw) return false;
  const salt = crypto.getRandomValues(new Uint8Array(16)), wrapped = await seal(await kek(newPass, salt), raw); raw.fill(0);
  const c = G.cfg(); c.photoLock = { ...c.photoLock, salt: b64(salt), wrapped: b64(wrapped) }; G.saveCfg(c); return true;
}

// ---------- images ----------
// Shrink on this device: about 1080 px JPEG for the photo, 240 px for the thumbnail.
export async function shrink(file, max = 1080, q = 0.82) {
  let bmp; try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { bmp = await createImageBitmap(file); }
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height)), w = Math.round(bmp.width * s), h = Math.round(bmp.height * s);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(bmp, 0, 0, w, h); bmp.close && bmp.close();
  return new Promise(res => cv.toBlob(res, 'image/jpeg', q));
}

// ---------- storage ----------
const pathOf = (sid, pose, thumb) => `${Sync.user().id}/${sid}/${pose}${thumb ? '.t' : ''}.bin`;
async function hdrs(type) { const h = await Sync.authHeaders(); delete h['Content-Type']; if (type) h['Content-Type'] = type; return h; }
async function upload(path, bytes) {
  const r = await fetch(`${Sync.baseUrl()}/storage/v1/object/${BUCKET}/${path}`, { method: 'POST', headers: { ...(await hdrs('application/octet-stream')), 'x-upsert': 'true' }, body: bytes });
  if (!r.ok) throw new Error('Photo upload failed (' + r.status + ')');
}
async function download(path) {
  const r = await fetch(`${Sync.baseUrl()}/storage/v1/object/authenticated/${BUCKET}/${path}`, { headers: await hdrs() });
  if (!r.ok) throw new Error('Photo download failed (' + r.status + ')');
  return new Uint8Array(await r.arrayBuffer());
}

// Encrypt and save one pose (photo + thumbnail). Kept encrypted on this device until uploaded.
export async function savePose(sid, pose, blob) {
  if (!key) throw new Error('Unlock first.');
  const thumb = await shrink(blob, 240, 0.7);
  for (const [b, t] of [[blob, false], [thumb, true]]) {
    const p = pathOf(sid, pose, t), sealed = await seal(key, new Uint8Array(await b.arrayBuffer()));
    await idb('blobs', 'put', p, { data: sealed, pending: true });
  }
}
// Upload anything still waiting. Returns how many are still waiting.
export async function flush() {
  if (!Sync.user()) return -1;
  let left = 0;
  for (const p of await idb('blobs', 'keys')) {
    const r = await idb('blobs', 'get', p); if (!r || !r.pending) continue;
    try { await upload(p, r.data); await idb('blobs', 'put', p, { data: r.data }); } catch (e) { left++; }
  }
  return left;
}
// Object URL for a pose, decrypted in memory only.
export async function view(sid, pose, thumb) {
  const p = pathOf(sid, pose, thumb); if (urls.has(p)) return urls.get(p);
  if (!key) throw new Error('Locked');
  let r = await idb('blobs', 'get', p);
  if (!r) { r = { data: await download(p) }; await idb('blobs', 'put', p, r); }
  const u = URL.createObjectURL(new Blob([await unseal(key, r.data)], { type: 'image/jpeg' }));
  urls.set(p, u); return u;
}
export const cachedURL = (sid, pose, thumb) => (Sync.user() ? urls.get(pathOf(sid, pose, thumb)) : null);
export async function removeSession(sid, poses) {
  const paths = poses.flatMap(x => [pathOf(sid, x, false), pathOf(sid, x, true)]);
  for (const p of paths) { await idb('blobs', 'del', p).catch(() => {}); if (urls.has(p)) { URL.revokeObjectURL(urls.get(p)); urls.delete(p); } }
  const r = await fetch(`${Sync.baseUrl()}/storage/v1/object/${BUCKET}`, { method: 'DELETE', headers: await hdrs('application/json'), body: JSON.stringify({ prefixes: paths }) });
  if (!r.ok) throw new Error('Delete failed (' + r.status + ')');
}
// Forgot the passcode: delete every photo and start over.
export async function reset(sessions) {
  for (const s of sessions) await removeSession(s.id, s.poses).catch(() => {});
  const c = G.cfg(); delete c.photoLock; G.saveCfg(c); await forget(); lock();
}
