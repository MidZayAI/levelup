// Game rules: habits, XP, levels, bosses, streaks, perfect days.
import * as S from './store.js';
import { clone, today, addD, isWk, wkStart, daysBetween, sum, uid } from './util.js';

const st = (id, text) => ({ id, text, done: null });
// Built-in trackers with their own controls. XP comes from what you log, not a fixed size.
export const TRACKERS = [
  { id: 'sleep', name: 'Sleep', xp: 15, sched: 'daily', kind: 'sleep', icon: 'moon' },
  { id: 'eat', name: 'Eating today', xp: 20, sched: 'daily', kind: 'rating', icon: 'leaf' },
  { id: 'mood', name: 'Mood', xp: 5, sched: 'daily', kind: 'mood', icon: 'smile' },
  { id: 'clean', name: 'Clean streak', xp: 20, sched: 'daily', kind: 'clean', icon: 'shield' },
];
export const isTracker = h => ['sleep', 'rating', 'mood', 'clean'].includes(h.kind);
export const DEF = {
  habits: [
    { id: 'teeth_am', name: 'Brush teeth (morning)', xp: 5, sched: 'daily', icon: 'star' },
    { id: 'creatine', name: 'Creatine', xp: 5, sched: 'daily', icon: 'bolt' },
    { id: 'weigh', name: 'Weigh in', xp: 5, sched: 'daily', kind: 'weight', icon: 'scale' },
    { id: 'sciatica', name: 'Sciatica stretches', xp: 15, sched: 'daily', icon: 'bolt' },
    { id: 'groin', name: 'Groin stretches before hoops', xp: 10, sched: 'weekdays', icon: 'bolt' },
    { id: 'hoops', name: 'Basketball session', xp: 40, sched: 'weekdays', icon: 'ball' },
    { id: 'workout', name: 'Workout', xp: 50, sched: 'weekly', per: 2, icon: 'lift' },
    { id: 'apply', name: 'Job application sent', xp: 10, sched: 'counter', icon: 'goal' },
    { id: 'teeth_pm', name: 'Brush teeth (night)', xp: 5, sched: 'daily', icon: 'star' },
    ...TRACKERS,
  ],
  goals: [
    { id: 'career', name: 'Find a long-term career path', why: 'So the next job is a stepping stone, not autopilot.', steps: [
      st('c1', 'Watch 2 "day in the life of an electrician" videos and write what you liked and hated'),
      st('c2', 'Talk to one working electrician for 15 minutes'),
      st('c3', 'Contact your local American Job Center about pre-apprenticeships'),
      st('c4', 'Pick 2 other paths to compare with electrician'),
      st('c5', 'Do the same research for those 2 paths'),
      st('c6', 'Choose one path to try for 30 days')] },
    { id: 'job', name: 'Land a job (temporary)', why: 'Money and structure while the bigger plan keeps moving.', steps: [
      st('j1', 'Update your resume'), st('j2', 'Pick 3 kinds of jobs to apply for'),
      st('j3', 'Send 10 applications (count them on Today)'), st('j4', 'Once hired: set a "this job is temporary" check-in date')] },
    { id: 'social', name: 'Be more social with friends', why: '', steps: [
      st('s1', 'Text one friend just to talk'), st('s2', 'Reply to a group chat you have been ignoring'),
      st('s3', 'Make one plan to hang out'), st('s4', 'Go to one pickup game or group thing with new people')] },
    { id: 'therapy', name: 'Start therapy', why: '', steps: [
      st('t1', 'Spend 10 minutes looking up low-cost or sliding-scale therapy near you'),
      st('t2', 'Write down 3 things you want help with'), st('t3', 'Call or book one first appointment')] },
  ],
  ex: {},
  sound: true,
  dailyGoal: 100,
  v: 4,
  wake: { goal: '09:00' },
  tags: ['Hooped', 'Worked out', 'Went outside', 'Productive', 'Stayed in', 'Gaming', 'Slept badly'],
  reasons: ['I want my energy and focus back', 'I want to feel proud of how I spend my time', 'Real life over a screen'],
  treats: [
    { id: 't1', name: 'Guilt-free gaming night', price: 150 },
    { id: 't2', name: 'Order takeout', price: 300 },
    { id: 't3', name: 'New sneakers', price: 2000 },
  ],
  money: false,
  remind: { wake: { on: true, t: '09:00' }, eve: { on: true, t: '20:00' }, risk: { on: true, t: '22:00' } },
  body: { start: null, goal: null, step: 5 },
  routines: [
    { id: 'am', name: 'Morning routine', habits: ['teeth_am', 'creatine', 'weigh', 'sciatica'] },
    { id: 'pm', name: 'Night routine', habits: ['teeth_pm'] },
  ],
};

// ---------- config ----------
export function cfg() {
  const c = S.get('config/main'); if (!c) return clone(DEF);
  const out = { ...clone(DEF), ...clone(c) };
  if ((c.v || 1) < 2) { // add the new trackers once to setups made before them; later deletes stick
    TRACKERS.forEach(t => { if (!out.habits.some(h => h.id === t.id)) out.habits.push(clone(t)); });
    out.v = 2;
  }
  if ((c.v || 1) < 3) out.v = 3; // v3 only added new settings, which come from DEF above
  if ((c.v || 1) < 4) { // v4: creatine habit, added once (a later delete sticks)
    if (!out.habits.some(h => h.id === 'creatine')) { const i = out.habits.findIndex(h => h.id === 'teeth_am'); out.habits.splice(i >= 0 ? i + 1 : 0, 0, clone(DEF.habits.find(h => h.id === 'creatine'))); }
    out.v = 4;
  }
  return out;
}
export function saveCfg(c) { S.put('config/main', c); }
export const hab = (c, id) => c.habits.find(h => h.id === id);

// ---------- game state ----------
const GDEF = { freezeBonus: 0, chests: {}, quests: {}, league: { tier: 0, week: null, last: null, seen: true }, boostUntil: 0, seenSaved: null };
export function game() { const g = S.get('game/state'); return g ? { ...clone(GDEF), ...clone(g) } : clone(GDEF); }
export function saveGame(g) { S.put('game/state', g); }

// ---------- days ----------
export const days = () => S.list('days');
export const day = s => clone(S.get('days/' + s)) || { done: {}, cnt: {}, weight: null, perfect: 0 };
export const req = (c, s) => c.habits.filter(h => h.sched === 'daily' || (h.sched === 'weekdays' && isWk(s)));
export const dayXP = d => d ? sum(Object.values(d.done || {})) + (d.perfect || 0) : 0;
export function recalc(c, s, d) {
  const r = req(c, s);
  const all = r.length && r.every(h => d.done[h.id]);
  const base = sum(c.habits.map(h => d.done[h.id] || 0));
  d.perfect = all ? Math.round(base * 0.5) : 0;
  return d;
}
export function saveDay(s, d) { recalc(cfg(), s, d); S.put('days/' + s, d); }
export const boosted = () => Date.now() < (game().boostUntil || 0);
export const mult = () => (boosted() ? 2 : 1);

// Add XP under a key for a day. Returns xp actually given.
export function award(s, key, xp, { noBoost = false } = {}) {
  const d = day(s); const x = Math.round(xp * (noBoost ? 1 : mult()));
  d.done[key] = (d.done[key] || 0) + x; saveDay(s, d); return x;
}

// ---------- goals ----------
export const allSteps = c => c.goals.flatMap(g => g.steps);
export const stepsDone = c => allSteps(c).filter(x => x.done).length;

// ---------- levels + bosses ----------
export const need = L => 100 + 50 * (L - 1);   // XP from level L to L+1
export const isBoss = n => n % 3 === 0;          // levels 3, 6, 9... are boss gates
export const isChest = n => n % 5 === 0 && !isBoss(n);
export const bossesNeeded = n => Math.floor(n / 3); // steps needed to reach level n
function _totalXP() { return sum(Object.values(days()).map(dayXP)); }
function _levelInfo(c = cfg()) {
  const tot = totalXP(), steps = stepsDone(c);
  let L = 1, rest = tot;
  while (rest >= need(L) && steps >= bossesNeeded(L + 1)) { rest -= need(L); L++; }
  const gated = rest >= need(L) && steps < bossesNeeded(L + 1);
  return { tot, L, need: need(L), rest: Math.min(rest, need(L)), banked: Math.max(0, rest - need(L)), gated, steps };
}

// ---------- streaks ----------
export function counts(c, s, d) {
  if (!d) return false;
  const r = req(c, s);
  if (!r.length) return dayXP(d) > 0;
  return r.filter(h => d.done[h.id]).length >= Math.ceil(r.length * (easeDay(s) ? 0.3 : 0.6)); // first day back from being sick asks for half
}
function _streakInfo(c = cfg(), g = game()) {
  const D = days(), ks = Object.keys(D).sort(), T = today();
  let s = 0, best = 0, fr = 1 + (g.freezeBonus || 0), run = 0, cur = ks[0] || T;
  const used = [], hist = {};
  while (cur < T) {
    if (counts(c, cur, D[cur])) { s++; run++; hist[cur] = 'on'; if (run % 7 === 0 && fr < 5) fr++; }
    else if (sickOn(cur)) hist[cur] = 'sick'; // paused: no gain, no loss, no freeze used
    else if (fr > 0 && s > 0) { fr--; used.push(cur); hist[cur] = 'frz'; }
    else { s = 0; run = 0; hist[cur] = 'off'; }
    best = Math.max(best, s);
    cur = addD(cur, 1);
  }
  const todayOk = counts(c, T, D[T]);
  if (todayOk) { s++; hist[T] = 'on'; } else if (sickOn(T)) hist[T] = 'sick';
  best = Math.max(best, s);
  return { s, best, fr, todayOk, used, hist };
}

// ---------- shooting + lifting helpers ----------
export const shotsOf = r => r.reduce((a, x) => [a[0] + x.m, a[1] + x.a], [0, 0]);
export const pct = (m, a) => (a ? Math.round(m / a * 100) : 0);
export const shootList = () => Object.entries(S.list('shoot')).map(([id, v]) => ({ id, ...v })).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
// ---------- three-point shot types ----------
export const DIFFS = [['Easy', 1], ['Medium', 1.1], ['Hard', 1.25], ['Very hard', 1.4]];
export const SHOT_MOVES = [
  { id: 'spot', name: 'Spot-up', ab: 'Spot', d: 1 }, { id: 'cs', name: 'Catch & shoot', ab: 'C&S', d: 1 },
  { id: 'tt', name: 'Triple threat', ab: 'TT', d: 1.1 }, { id: 'pull', name: 'Pull-up', ab: 'Pull', d: 1.25 },
  { id: 'cross', name: 'Crossover', ab: 'X', d: 1.3 }, { id: 'step', name: 'Stepback', ab: 'SB', d: 1.4 },
  { id: 'xstep', name: 'Cross → stepback', ab: 'X-SB', d: 1.5 }, { id: 'side', name: 'Sidestep', ab: 'Side', d: 1.25 },
  { id: 'reloc', name: 'Relocate', ab: 'Reloc', d: 1.25 },
];
export const shotMoves = (c = cfg()) => [...SHOT_MOVES, ...(c.shotMoves || [])];
export const moveOf = (id, c) => shotMoves(c).find(m => m.id === id) || SHOT_MOVES[0];
export const DIRS = { l: '←', s: '', r: '→' }, DIRNAME = { l: 'left', s: 'straight', r: 'right' };
export const roundMove = r => ({ mv: r.mv || 'spot', dir: r.dir || 's' });
const ofMove = (rounds, mv, dir) => rounds.filter(r => { const x = roundMove(r); return x.mv === mv && (!dir || x.dir === dir); });
// Target for one move: average of the last 3 sessions with 5+ tries of it, +2. New moves start near 40% ÷ difficulty.
export function shTarget(mv = 'spot') {
  const l = shootList().map(s => shotsOf(ofMove(s.rounds, mv))).filter(([, a]) => a >= 5).slice(-3);
  if (!l.length) return Math.round(40 / moveOf(mv).d);
  return Math.min(95, Math.round(sum(l.map(([m, a]) => m / a * 100)) / l.length) + 2);
}
// Makes you'd expect for this mix of shots, at each move's own target.
export function mixTarget(rounds) {
  const t = {}; return sum(rounds.map(r => { const { mv } = roundMove(r); t[mv] = t[mv] ?? shTarget(mv); return r.a * t[mv] / 100; }));
}
// All-time stats per move: {mv: {m, a, l:[m,a], r:[m,a], last}}
function _moveStats(L = shootList()) {
  const out = {};
  for (const s of L) for (const r of s.rounds) {
    const { mv, dir } = roundMove(r), o = out[mv] = out[mv] || { m: 0, a: 0, l: [0, 0], r: [0, 0], s: [0, 0], last: null };
    o.m += r.m; o.a += r.a; o[dir][0] += r.m; o[dir][1] += r.a;
  }
  for (const mv in out) { const s = L.slice().reverse().find(x => ofMove(x.rounds, mv).length); out[mv].last = s ? pct(...shotsOf(ofMove(s.rounds, mv))) : null; }
  return out;
}
export const movePct = (s, mv, dir) => pct(...shotsOf(ofMove(s.rounds, mv, dir)));
export { ofMove };
export const liftList = () => Object.entries(S.list('lift')).map(([id, v]) => ({ id, ...v })).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
export const cellV = (w, n, r, ab) => { const v = w.ss?.[n]?.[r]?.[ab]; return typeof v === 'number' ? v : null; };
export function lfTarget(n, r, ab) {
  const L = liftList().reverse();
  const vals = L.map(w => cellV(w, n, r, ab)).filter(v => v != null);
  if (!vals.length) return null;
  const gap = L[0] ? daysBetween(L[0].date, today()) : 0;
  if (gap > 30) return Math.max(1, Math.round(Math.max(...vals.slice(0, 3)) * 0.8));
  return vals[0] + 1;
}
export const weekCount = (id, ws) => { let n = 0; for (let i = 0; i < 7; i++) { const d = S.get('days/' + addD(ws, i)); if (d && d.done[id]) n++; } return n; };
export const weekXP = ws => { let n = 0; for (let i = 0; i < 7; i++) n += dayXP(S.get('days/' + addD(ws, i))); return n; };

// ---------- sleep ----------
export const SLEEP_LO = 7, SLEEP_HI = 9;
export function sleepXP(h) {
  if (h >= SLEEP_LO && h <= SLEEP_HI) return { xp: 15, label: 'Sweet spot' };
  if (h >= 6 && h <= 10) return { xp: 10, label: 'Close' };
  return { xp: 5, label: 'Logged. Honest data is how you improve.' };
}
// This week's stepping-stone: last 7 nights' average minus 30 minutes, never asking for less than 9 h.
export function sleepTarget(T = today()) {
  const v = [1, 2, 3, 4, 5, 6, 7].map(i => S.get('days/' + addD(T, -i))?.sleep).filter(x => x > 0);
  if (v.length < 3) return null;
  const avg = sum(v) / v.length;
  if (avg <= SLEEP_HI) return null; // already in or under the healthy range
  return Math.max(SLEEP_HI, Math.round((avg - 0.5) * 2) / 2);
}

// ---------- eating + mood ----------
export const EAT = [
  { v: 4, label: 'Great', xp: 20 }, { v: 3, label: 'Good', xp: 15 }, { v: 2, label: 'Okay', xp: 10 },
  { v: 1, label: 'Tough day', xp: 10, msg: "Logging a tough day still counts. Tomorrow's a fresh plate." },
];
export const MOODS = ['Rough', 'Low', 'Okay', 'Good', 'Great'];

// ---------- clean streak ----------
// Only a slip resets the streak. A day you forgot to log doesn't break it; total and best never go down.
export const MILESTONES = [1, 3, 7, 14, 30, 60, 90];
export const isMilestone = n => MILESTONES.includes(n) || (n > 90 && n % 30 === 0);
function _cleanInfo(upTo = today()) {
  const D = days(), ks = Object.keys(D).filter(k => k <= upTo && D[k].clean).sort();
  let cur = 0, best = 0, total = 0, slips = 0;
  for (const k of ks) {
    if (D[k].clean === 'y') { cur++; total++; best = Math.max(best, cur); } else { cur = 0; slips++; }
  }
  const next = cur < 90 ? MILESTONES.find(m => m > cur) : (Math.floor(cur / 30) + 1) * 30;
  return { cur, best, total, slips, next };
}

// ---------- coins (spending them never touches XP or level) ----------
function _coinInfo(g = game()) {
  const earned = Math.floor(totalXP() / 10) + (g.coinBonus || 0);
  const spent = sum((g.buys || []).map(b => b.price));
  return { earned, spent, bal: earned - spent };
}
export function addCoins(n, why) { const g = game(); g.coinBonus = (g.coinBonus || 0) + n; (g.coinLog = g.coinLog || []).push({ n, why, at: today() }); g.coinLog = g.coinLog.slice(-30); saveGame(g); }
export const STREAK_COINS = { 7: 50, 14: 100, 30: 250, 60: 400, 100: 750 };

// ---------- wake goal ----------
export const toMin = t => { const [h, m] = String(t || '0:0').split(':').map(Number); return h * 60 + (m || 0); };
export const fromMin = m => `${String(Math.floor(((m % 1440) + 1440) % 1440 / 60)).padStart(2, '0')}:${String(((m % 60) + 60) % 60).padStart(2, '0')}`;
export const fmtTime = t => { const m = toMin(t), h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
export const wakeOnTime = (t, goal) => toMin(t) <= toMin(goal) + 30;
export function wakeWeek(T = today(), goal = cfg().wake?.goal) {
  return [0, 1, 2, 3, 4, 5, 6].map(i => S.get('days/' + addD(T, -i))?.wake).filter(w => w && wakeOnTime(w, goal)).length;
}

// ---------- weekly focus: one habit gets 1.5x XP for the week ----------
export function focusMult(id, s = today()) { const f = game().focus; return f && f.week === wkStart(s) && f.id === id ? 1.5 : 1; }
export { wkStart, uid };


// ---------- body: weight trend, goal, milestones, photo days ----------
// 7-day trailing average for every weigh-in day, oldest first: [{k, w, y, held}]. One pass, no repeated date parsing.
// Weigh-ins while sick or just after (held) are mostly water, so they stay out of the average; y carries the last real one.
function _weightAvg(D) {
  const ws = Object.keys(D).sort().filter(k => D[k] && D[k].weight > 0), dn = ws.map(k => Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10)) / 864e5);
  const out = [], q = []; let tot = 0, y = null; // q: [day number, weight] inside the window
  for (let i = 0; i < ws.length; i++) {
    const w = D[ws[i]].weight, held = weightHeld(ws[i]);
    if (!held) {
      q.push([dn[i], w]); tot += w;
      while (dn[i] - q[0][0] >= 7) tot -= q.shift()[1];
      y = Math.round(tot / q.length * 10) / 10;
    }
    out.push({ k: ws[i], w, y, held });
  }
  return out;
}
export function weightAvg(D) { return D ? _weightAvg(D) : memo('wavg', () => _weightAvg(days())); }
function _bodyInfo(D) {
  const b = { start: null, goal: null, step: 5, ...(cfg().body || {}) }, a = weightAvg(D).filter(x => !x.held);
  const start = +b.start || (a.length ? a[0].w : null), cur = a.length ? a[a.length - 1].y : null, step = Math.max(1, +b.step || 5);
  const down = start && cur ? Math.round((start - cur) * 10) / 10 : 0, goal = +b.goal || null;
  const pct = goal && start && start > goal ? Math.max(0, Math.min(100, (start - cur) / (start - goal) * 100)) : null;
  return { start, goal, step, cur, down, toGo: goal && cur ? Math.max(0, Math.round((cur - goal) * 10) / 10) : null, pct, n: a.length };
}
// Newly reached 5-lb (step) milestones, based on the 7-day average. Each pays once, ever.
export function weightMilestone() {
  const b = bodyInfo(); if (!b.start || b.n < 3 || b.down < b.step) return null;
  const g = game(); g.paid = g.paid || {}; let top = 0;
  for (let lb = b.step; lb <= b.down; lb += b.step) if (!g.paid['wt' + lb]) { g.paid['wt' + lb] = 1; top = lb; }
  if (!top) return null;
  saveGame(g);
  const p = photos(); p.milestone = top; delete p.snooze; S.put('photos/main', p);
  return top;
}
export const photos = () => ({ sessions: [], ...clone(S.get('photos/main') || {}) });
export const PHOTO_EVERY = 14;
// null, or {why:'first'|'2wk'|'5lb', lb}
export function photoDue(T = today()) {
  const p = photos();
  if (p.snooze && T < p.snooze) return null;
  if (p.milestone && bodyInfo().down >= p.milestone - 1) return { why: '5lb', lb: p.milestone };
  const last = p.sessions.length ? p.sessions.map(x => x.date).sort().pop() : null;
  if (!last) return { why: 'first' };
  return daysBetween(last, T) >= PHOTO_EVERY ? { why: '2wk' } : null;
}
export function nextPhotoDate(T = today()) {
  const p = photos(), last = p.sessions.length ? p.sessions.map(x => x.date).sort().pop() : null;
  if (!last) return T; const n = addD(last, PHOTO_EVERY); return p.snooze && p.snooze > n ? p.snooze : n;
}

// ---------- cache: heavy numbers are recomputed only when data (or the day) changes ----------
const cache = new Map(); let cacheVer = -1, cacheDay = '';
function memo(key, f) {
  const v = S.version(), d = today();
  if (v !== cacheVer || d !== cacheDay) { cache.clear(); cacheVer = v; cacheDay = d; }
  if (!cache.has(key)) cache.set(key, f());
  return cache.get(key);
}
export function totalXP() { return memo('txp', _totalXP); }
export function levelInfo(c) { return c ? _levelInfo(c) : memo('lv', () => _levelInfo(cfg())); }
export function streakInfo(c, g) { return c || g ? _streakInfo(c || cfg(), g || game()) : memo('st', () => _streakInfo(cfg(), game())); }
export function moveStats(L) { return L ? _moveStats(L) : memo('ms', () => _moveStats(shootList())); }
export function cleanInfo(upTo) { const u = upTo || today(); return memo('cl' + u, () => _cleanInfo(u)); }
export function coinInfo(g) { return g ? _coinInfo(g) : memo('coin', () => _coinInfo(game())); }
export function bodyInfo(D) { return D ? _bodyInfo(D) : memo('body', () => _bodyInfo(undefined)); }

// ---------- never miss twice ----------
// True when a daily/weekday habit was missed on its last scheduled day, but done on the scheduled day before that.
export function schedOn(h, s) { return h.sched === 'daily' || (h.sched === 'weekdays' && isWk(s)); }
function prevSched(h, s) { let k = addD(s, -1); for (let i = 0; i < 60 && (!schedOn(h, k) || sickOn(k)); i++) k = addD(k, -1); return k; }
export function bounceFor(h, T = today()) {
  if (!h || !['daily', 'weekdays'].includes(h.sched) || isTracker(h)) return false;
  const y = prevSched(h, T), y2 = prevSched(h, y), dy = S.get('days/' + y), d2 = S.get('days/' + y2);
  return !(dy && dy.done && dy.done[h.id]) && !!(d2 && d2.done && d2.done[h.id]);
}

// ---------- habit history: grid, streaks, strength ----------
// Days from `from` to `to`: [{k, sched, done}]. Weekly/counter/bonus habits have no fixed days (sched false).
export function habitHistory(h, from, to) {
  const out = []; for (let k = from; k <= to; k = addD(k, 1)) { const d = S.get('days/' + k), done = !!(d && d.done && (d.done[h.id] || (d.cnt || {})[h.id])); const sick = !!sickOn(k); out.push({ k, sched: schedOn(h, k) && (done || !sick), done, sick }); }
  return out;
}
export function habitStats(h, T = today()) {
  return memo('hs:' + h.id + ':' + T, () => {
    const keys = Object.keys(days()).sort(), first = keys[0] || T, hist = habitHistory(h, first < addD(T, -400) ? addD(T, -400) : first, T);
    const total = hist.filter(x => x.done).length;
    if (!['daily', 'weekdays'].includes(h.sched)) {
      // weekly-style: strength from weekly completion vs target
      const per = h.per || 1, wk = {}, ill = {}; hist.forEach(x => { const w = wkStart(x.k); if (x.sick) ill[w] = 1; wk[w] = (wk[w] || 0) + (x.done ? 1 : 0); });
      let s = 0; Object.keys(wk).sort().forEach(w => { if (wk[w] >= per || (w < wkStart(T) && !ill[w])) s += (Math.min(1, wk[w] / per) - s) / 4; });
      return { total, strength: h.sched === 'weekly' ? Math.round(s * 100) : null, cur: null, best: null };
    }
    let s = 0, cur = 0, best = 0, run = 0;
    for (const x of hist) {
      if (!x.sched) continue;
      if (x.k === T && !x.done) continue; // today isn't over
      s += ((x.done ? 1 : 0) - s) / 14;
      run = x.done ? run + 1 : 0; best = Math.max(best, run);
    }
    cur = run;
    return { total, strength: Math.round(s * 100), cur, best };
  });
}
export const strengthLabel = n => n == null ? '' : n >= 80 ? 'Locked in' : n >= 50 ? 'Solid' : n >= 20 ? 'Building' : 'Just starting';

// ---------- sick days ----------
// One doc: sick/main {eps: [{id, from, to (null = still sick), sy: [symptoms], note}]}
export const SYMPTOMS = ['Vomiting', 'Diarrhea', 'Nausea', 'Fever', 'Cold', 'Cough', 'Sore throat', 'Headache', 'Body aches', 'Exhausted'];
export const RECOVER = [
  { id: 'rc_fluids', name: 'Drink fluids', sub: 'Small sips, often. Electrolytes help.', icon: 'drop' },
  { id: 'rc_rest', name: 'Rest', sub: 'Naps count. This is the workout today.', icon: 'moon' },
  { id: 'rc_food', name: 'Eat something, if you can', sub: 'Plain and small is fine.', icon: 'leaf' },
];
export const HOLD_DAYS = 3; // weigh-ins stay out of the trend this long after you're better, while water comes back
export const sickEps = () => memo('sick', () => clone((S.get('sick/main') || {}).eps || []).sort((a, b) => (a.from < b.from ? -1 : 1)));
export const sickOn = k => sickEps().find(e => k >= e.from && k <= (e.to || today())) || null;
export const sickNow = () => sickEps().find(e => !e.to) || null;
export const easeDay = k => !sickOn(k) && sickEps().some(e => e.to && addD(e.to, 1) === k);
// The episode a weigh-in is held for (sick that day, or up to HOLD_DAYS after), or null.
export const weightHeld = k => sickOn(k) || sickEps().find(e => e.to && k > e.to && k <= addD(e.to, HOLD_DAYS)) || null;
export const isGut = e => (e.sy || []).some(x => x === 'Vomiting' || x === 'Diarrhea');
export const sickText = e => (e.sy || []).length ? e.sy.map((x, i) => (i ? x.toLowerCase() : x)).join(', ') : 'Sick';
export const sickCount = (from, to) => { let n = 0; for (let k = from; k <= to; k = addD(k, 1)) if (sickOn(k)) n++; return n; };
// Save an episode. Any it overlaps are folded into it, so a day is never in two.
export function saveSick(e) {
  const end = x => x.to || '9999', eps = clone(sickEps()).filter(x => x.id !== e.id), hit = eps.filter(x => x.from <= end(e) && end(x) >= e.from);
  const m = { ...clone(e), id: e.id || uid(), sy: [...new Set([...(e.sy || []), ...hit.flatMap(x => x.sy || [])])], note: [e.note, ...hit.map(x => x.note)].filter(Boolean).join(' · ') };
  for (const x of hit) { if (x.from < m.from) m.from = x.from; if (!x.to || !m.to) m.to = null; else if (x.to > m.to) m.to = x.to; }
  S.put('sick/main', { eps: [...eps.filter(x => !hit.includes(x)), m] });
  return m;
}
export function delSick(id) { S.put('sick/main', { eps: clone(sickEps()).filter(x => x.id !== id) }); }
// A sudden drop since the last weigh-in (within 3 days) that isn't explained by a sick day yet: {lbs, since} or null.
export function bigDrop(T = today()) {
  const d = S.get('days/' + T); if (!d || !(d.weight > 0) || d.wAsk || weightHeld(T)) return null;
  for (let i = 1; i <= 3; i++) { const k = addD(T, -i), w = S.get('days/' + k)?.weight; if (w > 0) { const lbs = Math.round((w - d.weight) * 10) / 10; return lbs >= 3 && lbs / w >= 0.015 ? { lbs, since: k } : null; } }
  return null;
}
