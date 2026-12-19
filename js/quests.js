// Daily quests and chests.
import * as G from './game.js';
import * as S from './store.js';
import { today, addD, isWk, seeded, clamp, sum } from './util.js';

const round10 = n => Math.round(n / 10) * 10;

// Ask for a specific shot, favoring the moves used least in the last 2 weeks.
function shotTypeQuest(c, T) {
  const recent = G.shootList().filter(s => s.date >= addD(T, -14)), n = {};
  recent.forEach(s => s.rounds.forEach(r => { const k = G.roundMove(r).mv; n[k] = (n[k] || 0) + r.a; }));
  const pool = G.shotMoves(c).filter(m => m.id !== 'spot').sort((a, b) => (n[a.id] || 0) - (n[b.id] || 0)).slice(0, 4), rnd = seeded('st' + T);
  if (!pool.length) return null;
  const mv = pool[Math.floor(rnd() * pool.length)], dir = ['l', 'r', 's'][Math.floor(rnd() * 3)];
  return { type: 'shotType', target: 10, mv: mv.id, dir, label: k => `Take ${k} ${mv.name.toLowerCase()} threes${dir === 's' ? '' : ' going ' + G.DIRNAME[dir]}` };
}

function templates(c, T) {
  const avg7 = sum([1, 2, 3, 4, 5, 6, 7].map(i => G.dayXP(S.get('days/' + addD(T, -i))))) / 7;
  const wk = G.weekCount('workout', G.wkStart(T)), per = G.hab(c, 'workout')?.per || 2;
  const t = [];
  t.push({ type: 'xp', target: clamp(round10(avg7 * 1.1), 60, 400), label: n => `Earn ${n} XP` });
  t.push({ type: 'perfect', target: 1, label: () => 'Get a Perfect Day' });
  t.push({ type: 'habits', target: 3, label: n => `Check off ${n} habits` });
  if (G.allSteps(c).some(s => !s.done)) t.push({ type: 'step', target: 1, label: () => 'Complete a life-goal step' });
  if (isWk(T)) {
    t.push({ type: 'shoot', target: G.shTarget('spot'), label: n => `Shoot ${n}% or better on spot-up threes` });
    { const st = shotTypeQuest(c, T); if (st) t.push(st); }
    t.push({ type: 'shots', target: 100, label: n => `Take ${n} three-point shots` });
    t.push({ type: 'stretch', target: 2, label: () => 'Do both stretch routines' });
  }
  if (wk < per) t.push({ type: 'workout', target: 1, label: () => 'Finish a workout' });
  if (G.hab(c, 'sleep')) t.push({ type: 'sleep', target: 1, label: () => `Log ${G.SLEEP_LO}–${G.SLEEP_HI} h of sleep` });
  const eve = ['eat', 'mood', 'clean'].filter(id => G.hab(c, id));
  if (eve.length) t.push({ type: 'evening', target: eve.length, label: () => 'Do the evening check-in' });
  if (G.hab(c, 'apply')) t.push({ type: 'apply', target: 2, label: n => `Send ${n} job applications` });
  return t;
}

export function questsFor(T = today()) {
  const g = G.game();
  if (g.quests[T]) return g.quests[T];
  const c = G.cfg(), all = templates(c, T), rnd = seeded('q' + T);
  const first = all.shift();
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  const qs = [first, ...all.slice(0, 2)].map((q, i) => ({ id: T + '-' + i, type: q.type, target: q.target, label: q.label(q.target), claimed: null, ...(q.mv ? { mv: q.mv, dir: q.dir } : {}) }));
  // keep only the last 14 days of quest history
  const keep = {}; Object.keys(g.quests).sort().slice(-13).forEach(k => keep[k] = g.quests[k]); keep[T] = qs;
  g.quests = keep; G.saveGame(g);
  return qs;
}

export function progress(q, T = today()) {
  const c = G.cfg(), d = G.day(T);
  switch (q.type) {
    case 'xp': return G.dayXP(d);
    case 'perfect': return d.perfect ? 1 : 0;
    case 'habits': return c.habits.filter(h => d.done[h.id]).length;
    case 'step': return G.allSteps(c).filter(s => s.done === T).length;
    case 'shoot': return Math.max(0, ...G.shootList().filter(s => s.date === T && G.ofMove(s.rounds, 'spot').length).map(s => G.movePct(s, 'spot')));
    case 'shotType': return sum(G.shootList().filter(s => s.date === T).map(s => G.shotsOf(G.ofMove(s.rounds, q.mv, q.dir))[1]));
    case 'shots': return sum(G.shootList().filter(s => s.date === T).map(s => G.shotsOf(s.rounds)[1]));
    case 'stretch': return ['sciatica', 'groin'].filter(k => d.done[k]).length;
    case 'workout': return d.done.workout ? 1 : 0;
    case 'sleep': return d.sleep >= G.SLEEP_LO && d.sleep <= G.SLEEP_HI ? 1 : 0;
    case 'evening': return ['eat', 'mood', 'clean'].filter(id => G.hab(c, id) && d.done[id]).length;
    case 'apply': return (d.cnt || {}).apply || 0;
  }
  return 0;
}
export const isDone = (q, T) => progress(q, T) >= q.target;

// Roll and apply a chest reward. kind: 'quest' | 'path'
export function openChest(kind, id) {
  const r = Math.random(), T = today();
  let reward;
  if (kind === 'path') reward = r < 0.35 ? { type: 'freeze', xp: 100 } : { type: 'xp', xp: 150 };
  else reward = r < 0.6 ? { type: 'xp', xp: 20 + Math.round(Math.random() * 30) } : r < 0.85 ? { type: 'boost' } : { type: 'freeze' };
  if (reward.xp) reward.xp = G.award(T, 'chest:' + id, reward.xp, { noBoost: true });
  const g = G.game();
  if (reward.type === 'boost') g.boostUntil = Math.max(Date.now(), g.boostUntil || 0) + 15 * 60000;
  if (reward.type === 'freeze') g.freezeBonus = (g.freezeBonus || 0) + 1;
  if (kind === 'quest') { const qs = g.quests[T]; const q = qs && qs.find(x => x.id === id); if (q) q.claimed = reward; }
  else g.chests[id] = reward;
  G.saveGame(g);
  return reward;
}
export const rewardText = r => r.type === 'boost' ? 'Double XP for 15 minutes' : r.type === 'freeze' ? (r.xp ? `Streak freeze + ${r.xp} XP` : 'Streak freeze') : `+${r.xp} XP`;
