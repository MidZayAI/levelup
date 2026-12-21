// Weekly leagues against ghost players paced on your own past weeks.
import * as G from './game.js';
import { today, addD, wkStart, pd, seeded, daysBetween } from './util.js';

export const TIERS = [
  { name: 'Bronze', color: '#c27c4a', lo: 0.4, hi: 1.1 },
  { name: 'Silver', color: '#8f9bb0', lo: 0.5, hi: 1.25 },
  { name: 'Gold', color: '#e3a400', lo: 0.6, hi: 1.4 },
  { name: 'Sapphire', color: '#2f6bff', lo: 0.7, hi: 1.55 },
  { name: 'Diamond', color: '#19b5c9', lo: 0.8, hi: 1.7 },
];
const NAMES = ['Splash Mode', 'Glass Cleaner', 'Rec League Ray', 'Iron Monday', 'Corner Three', 'Early Riser', 'Mid-Range Mo', 'Big Streak', 'Quiet Grinder', 'Rest Day Rick', 'Sunday Hooper', 'Rep Counter', 'Fadeaway Fin', 'Free Throw Flo'];

function baseFor(ws) {
  const w = [1, 2, 3, 4].map(i => G.weekXP(addD(ws, -7 * i))).filter(x => x > 0);
  if (w.length) return w.reduce((a, b) => a + b, 0) / w.length;
  // No history yet: scale rivals to the part of the week you've actually been using the app.
  const first = Object.keys(G.days()).sort()[0];
  if (first && first > ws) return 500 * Math.max(1, 7 - daysBetween(ws, first)) / 7;
  return 500;
}
function elapsed(ws) {
  const T = today(), end = addD(ws, 7);
  if (T >= end) return 1;
  const now = new Date(), frac = (now.getHours() * 60 + now.getMinutes()) / 1440;
  return Math.min(1, (daysBetween(ws, T) + frac) / 7);
}
export function table(ws, tier) {
  const t = TIERS[tier], rnd = seeded('lg' + ws + tier), base = baseFor(ws), e = elapsed(ws);
  const names = NAMES.slice(); for (let i = names.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [names[i], names[j]] = [names[j], names[i]]; }
  const rows = names.slice(0, 9).map((name, i) => {
    const f = t.lo + (t.hi - t.lo) * (i / 8) + (rnd() - 0.5) * 0.08;
    const final = Math.round(base * f), curve = 0.8 + rnd() * 0.4;
    return { name, xp: Math.round(final * Math.pow(e, curve)), ghost: true };
  });
  rows.push({ name: 'You', xp: G.weekXP(ws), you: true });
  rows.sort((a, b) => b.xp - a.xp || (a.you ? -1 : 1));
  return rows;
}
export const rankOf = rows => rows.findIndex(r => r.you) + 1;

// Settle any finished weeks. Returns the league state.
export function settle() {
  const g = G.game(), cur = wkStart(today());
  const L = g.league || { tier: 0, week: null, last: null, seen: true };
  if (!L.week) { L.week = cur; g.league = L; G.saveGame(g); return L; }
  let w = L.week, guard = 0, changed = false;
  while (w < cur && guard++ < 60) {
    const rows = table(w, L.tier), rank = rankOf(rows), from = L.tier;
    if (rank <= 3 && L.tier < TIERS.length - 1) L.tier++;
    else if (rank >= 8 && L.tier > 0 && !G.sickCount(w, addD(w, 6))) L.tier--; // no dropping a league for being sick
    L.last = { week: w, rank, from, to: L.tier, xp: G.weekXP(w) }; L.seen = false;
    w = addD(w, 7); changed = true;
  }
  if (changed) { L.week = cur; g.league = L; G.saveGame(g); }
  return L;
}
export function endsIn() {
  const end = pd(addD(wkStart(today()), 7)), ms = end - new Date();
  const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24;
  return d > 0 ? `${d}d ${h}h` : `${h}h`;
}
