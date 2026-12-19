// Local-first document store on IndexedDB.
// Each document: { path, data, updated_at (ISO), deleted, dirty }
const DB = 'levelup', ST = 'docs';
let idb = null;
const mem = new Map();
const subs = new Set();
let onDirty = () => {};

function open() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ST, { keyPath: 'path' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
function tx(mode) { return idb.transaction(ST, mode).objectStore(ST); }

export async function init() {
  try {
    idb = await open();
    await new Promise((res, rej) => {
      const r = tx('readonly').getAll();
      r.onsuccess = () => { r.result.forEach(d => mem.set(d.path, d)); res(); };
      r.onerror = () => rej(r.error);
    });
  } catch (e) {
    console.warn('IndexedDB unavailable, data will not persist', e);
    idb = null;
  }
}

let ver = 0;
export const version = () => ver;
function persist(doc) {
  ver++;
  mem.set(doc.path, doc);
  if (idb) try { tx('readwrite').put(doc); } catch (e) { console.warn(e); }
}

export const setOnDirty = fn => { onDirty = fn; };
export const subscribe = fn => { subs.add(fn); return () => subs.delete(fn); };
const emit = paths => subs.forEach(f => f(paths));

export function get(path) { const d = mem.get(path); return d && !d.deleted ? d.data : undefined; }
export function list(prefix) {
  const out = {};
  for (const [p, d] of mem) if (!d.deleted && p.startsWith(prefix + '/')) out[p.slice(prefix.length + 1)] = d.data;
  return out;
}
export function put(path, data) {
  persist({ path, data: JSON.parse(JSON.stringify(data)), updated_at: new Date().toISOString(), deleted: false, dirty: true });
  emit([path]); onDirty();
}
export function del(path) {
  persist({ path, data: null, updated_at: new Date().toISOString(), deleted: true, dirty: true });
  emit([path]); onDirty();
}
// For sync
export const dirtyDocs = () => [...mem.values()].filter(d => d.dirty);
export function markClean(path, updated_at) { const d = mem.get(path); if (d && d.updated_at === updated_at) persist({ ...d, dirty: false }); }
export function applyRemote(rows) {
  const changed = [];
  for (const r of rows) {
    const l = mem.get(r.path);
    if (l && l.dirty && l.updated_at >= r.updated_at) continue; // local newer wins
    if (l && !l.dirty && l.updated_at === r.updated_at) continue;
    persist({ path: r.path, data: r.data, updated_at: r.updated_at, deleted: !!r.deleted, dirty: false });
    changed.push(r.path);
  }
  if (changed.length) emit(changed);
  return changed.length;
}
// Backup / restore
export function exportAll() {
  const docs = {};
  for (const [p, d] of mem) if (!d.deleted) docs[p] = d.data;
  return { app: 'levelup', version: 2, exported: new Date().toISOString(), docs };
}
export function importDocs(docs, { overwrite = true } = {}) {
  let n = 0;
  for (const [p, data] of Object.entries(docs)) {
    if (!overwrite && get(p) !== undefined) continue;
    persist({ path: p, data, updated_at: new Date().toISOString(), deleted: false, dirty: true }); n++;
  }
  emit(Object.keys(docs)); onDirty();
  return n;
}
