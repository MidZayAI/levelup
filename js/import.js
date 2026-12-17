// Import Google Keep notes (from a Google Takeout export) and Level up backups.
import * as S from './store.js';
import { ds, pad } from './util.js';

function noteDate(title, n) {
  const m = title.match(/(\d{1,2})[ \/.-](\d{1,2})[ \/.-](\d{2,4})/);
  if (m) {
    let [, mo, d, y] = m.map(Number); if (y < 100) y += 2000;
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return `${y}-${pad(mo)}-${pad(d)}`;
  }
  const us = n.userEditedTimestampUsec || n.createdTimestampUsec;
  return us ? ds(new Date(us / 1000)) : null;
}
const linesOf = n => (n.textContent ? n.textContent.split(/\r?\n/) : (n.listContent || []).map(x => x.text || '')).map(s => s.trim()).filter(Boolean);

export function parseShooting(title, lines) {
  if (!/shoot|3\s*pt|three/i.test(title)) return null;
  let s = 0, rounds = [];
  for (const l of lines) {
    const m = l.match(/^(\d+)\s*\/\s*(\d+)$/);
    if (m) { const mm = +m[1], aa = +m[2]; if (aa > 0 && mm <= aa) rounds.push({ m: mm, a: aa, s }); }
    else if (/^break/i.test(l) && rounds.length && rounds[rounds.length - 1].s === s) s++;
  }
  return rounds.length >= 2 ? rounds : null;
}
export function parseWorkout(lines) {
  if (!lines.some(l => /superset\s*\d/i.test(l))) return null;
  const ss = {}, seen = {}; let cur = null, stop = false;
  for (const l of lines) {
    const h = l.match(/superset\s*(\d)/i);
    if (h) { const n = +h[1]; seen[n] = (seen[n] || 0); cur = { n, r: seen[n]++, vals: [] }; ss[n] = ss[n] || []; ss[n][cur.r] = [null, null]; continue; }
    if (/^rest/i.test(l) || /^warm/i.test(l) || /^end$/i.test(l)) { cur = null; continue; }
    if (/gave up/i.test(l)) { cur = null; stop = true; continue; }
    const v = l.match(/^(\d+)/);
    if (cur && v && cur.vals.length < 2 && !stop) { cur.vals.push(+v[1]); ss[cur.n][cur.r][cur.vals.length - 1] = +v[1]; }
  }
  return Object.keys(ss).length ? ss : null;
}

// files: FileList of Keep .json notes. Returns {shoot, lift, skipped}
export async function importKeep(files) {
  const out = { shoot: 0, lift: 0, skipped: 0 }, docs = {};
  for (const f of files) {
    if (!/\.json$/i.test(f.name)) { out.skipped++; continue; }
    let n; try { n = JSON.parse(await f.text()); } catch (e) { out.skipped++; continue; }
    if (!n || n.isTrashed) { out.skipped++; continue; }
    const title = (n.title || '').trim(), lines = linesOf(n), date = noteDate(title, n);
    if (!date) { out.skipped++; continue; }
    const r = parseShooting(title, lines);
    if (r) { docs[`shoot/${date}-keep`] = { date, rounds: r, src: 'keep', note: title.slice(0, 80) }; out.shoot++; continue; }
    const w = parseWorkout(lines);
    if (w) { docs[`lift/${date}-keep`] = { date, ss: w, note: 'From Keep: ' + title.replace(/^\d+°\s*/, '').slice(0, 60), src: 'keep' }; out.lift++; continue; }
    out.skipped++;
  }
  S.importDocs(docs);
  return out;
}

export async function restoreBackup(file) {
  const j = JSON.parse(await file.text());
  if (!j || j.app !== 'levelup' || !j.docs) throw new Error('That file is not a Level up backup.');
  return S.importDocs(j.docs);
}
export function downloadBackup() {
  const blob = new Blob([JSON.stringify(S.exportAll(), null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `levelup-backup-${ds(new Date())}.json`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
