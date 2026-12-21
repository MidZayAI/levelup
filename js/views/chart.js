import { esc } from '../util.js';
// series: [{pts:[{x,y}], c, dots, noLine}]
export function chart(el, series, { goal, band, shade, fmt = v => Math.round(v * 10) / 10, h = 220 } = {}) {
  const W = el.clientWidth || el.parentElement?.clientWidth || 560, H = h, P = { l: 44, r: 14, t: 16, b: 28 };
  el.setAttribute('viewBox', `0 0 ${W} ${H}`); el.setAttribute('height', H);
  if (!series.some(s => s.pts.length)) { el.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle">No data yet</text>`; return; }
  const ys = series.flatMap(s => s.pts.map(p => p.y)).filter(y => y != null).concat(goal != null ? [goal] : [], band || []);
  let lo = Math.min(...ys), hi = Math.max(...ys); const pad = (hi - lo) * 0.15 || 2; lo = Math.max(0, lo - pad); hi += pad;
  const n = Math.max(...series.map(s => s.pts.length));
  const X = i => P.l + (n < 2 ? (W - P.l - P.r) / 2 : i * (W - P.l - P.r) / (n - 1));
  const Y = v => P.t + (hi - v) / (hi - lo) * (H - P.t - P.b);
  let o = band ? `<rect x="${P.l}" width="${W - P.l - P.r}" y="${Y(band[1])}" height="${Y(band[0]) - Y(band[1])}" fill="var(--good-bg)"/>` : '';
  if (shade) { const hw = n < 2 ? 20 : Math.max(5, (W - P.l - P.r) / (n - 1) / 2); shade.forEach(i => { const a = Math.max(P.l, X(i) - hw), b = Math.min(W - P.r, X(i) + hw); o += `<rect class="shade" x="${a}" width="${b - a}" y="${P.t}" height="${H - P.t - P.b}" fill="var(--teal)" opacity=".18"/>`; }); }
  for (let k = 0; k <= 3; k++) { const v = lo + (hi - lo) * k / 3; o += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)" stroke-width="2"/><text x="${P.l - 8}" y="${Y(v) + 4}" text-anchor="end">${esc(fmt(v))}</text>`; }
  if (goal != null) o += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(goal)}" y2="${Y(goal)}" stroke="var(--blue)" stroke-width="2" stroke-dasharray="6 6"/><text x="${W - P.r}" y="${Y(goal) - 7}" text-anchor="end" style="fill:var(--blue)">target ${esc(fmt(goal))}</text>`;
  for (const s of series) {
    if (!s.noLine && s.pts.length > 1) o += `<path d="${s.pts.map((p, i) => p.y == null ? '' : (i && s.pts[i - 1].y != null ? 'L' : 'M') + X(i) + ' ' + Y(p.y)).join('')}" fill="none" stroke="${s.c}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>`;
    o += s.pts.map((p, i) => p.y == null || p.skip ? '' : `<circle cx="${X(i)}" cy="${Y(p.y)}" r="${s.dots ? 4 : 6}" fill="${s.dots ? p.c || s.c : 'var(--bg)'}" stroke="${p.c || s.c}" stroke-width="3"><title>${esc(p.x)}: ${esc(fmt(p.y))}${p.note ? ' · ' + esc(p.note) : ''}</title></circle>`).join('');
  }
  const f = series.find(s => s.pts.length).pts;
  o += `<text x="${X(0)}" y="${H - 8}" text-anchor="${n < 2 ? 'middle' : 'start'}">${esc(f[0].x)}</text>`;
  if (f.length > 1) o += `<text x="${X(f.length - 1)}" y="${H - 8}" text-anchor="end">${esc(f[f.length - 1].x)}</text>`;
  el.innerHTML = o;
}
