import * as S from './store.js';
import * as Sync from './sync.js';
import * as G from './game.js';
import * as Q from './quests.js';
import * as L from './league.js';
import * as fx from './fx.js';
import { $, $$, esc, ic, FLAME, CHEST, today, addD, fmtD } from './util.js';
import * as today_ from './views/today.js';
import * as path_ from './views/path.js';
import * as quests_ from './views/quests.js';
import * as league_ from './views/league.js';
import * as hoops_ from './views/hoops.js';
import * as lift_ from './views/lift.js';
import * as goals_ from './views/goals.js';
import * as progress_ from './views/progress.js';
import * as settings_ from './views/settings.js';
import * as shop_ from './views/shop.js';
import * as money_ from './views/money.js';
import * as body_ from './views/body.js';
import * as Review from './views/review.js';
import * as Wrapped from './views/wrapped.js';

const VIEWS = {
  today: { v: today_, label: 'Today', icon: 'home' },
  path: { v: path_, label: 'Path', icon: 'path' },
  quests: { v: quests_, label: 'Quests', icon: 'quest' },
  league: { v: league_, label: 'League', icon: 'league' },
  hoops: { v: hoops_, label: 'Hoops', icon: 'ball' },
  lift: { v: lift_, label: 'Lift', icon: 'lift' },
  goals: { v: goals_, label: 'Life goals', icon: 'goal' },
  shop: { v: shop_, label: 'Treat shop', icon: 'quest' },
  money: { v: money_, label: 'Money', icon: 'coin' },
  body: { v: body_, label: 'Body', icon: 'camera' },
  progress: { v: progress_, label: 'Progress', icon: 'chart' },
  settings: { v: settings_, label: 'Settings', icon: 'gear' },
};
const TABS = ['today', 'path', 'hoops', 'lift', 'more'];
let view = 'today', firstPaint = {};

// ---------- shared context for views ----------
const ctx = {
  get c() { return G.cfg(); },
  get T() { return today(); },
  go: v => { location.hash = v; },
  act(fn) {
    const T = today(), before = { s: G.streakInfo().s, L: G.levelInfo().L, pf: G.day(T).perfect > 0, qd: Q.questsFor(T).filter(q => Q.isDone(q, T)).length };
    fn();
    const after = G.levelInfo(), d = G.day(T);
    if (d.perfect > 0 && !before.pf) fx.moment({ kind: 'gold', title: 'Perfect Day!', sub: 'Every daily habit done. Bonus XP earned.', art: `<div class="art">${FLAME('art')}</div>`, stats: [{ label: 'Bonus', value: d.perfect, prefix: '+', suffix: ' XP', color: 'var(--gold-d)' }], sound: fx.sfx.perfect, confetti: true });
    if (after.L > before.L) fx.moment({ title: 'Level ' + after.L + '!', sub: G.isBoss(after.L + 1) ? 'A boss is next on your path. Beat it with a life-goal step.' : 'Keep climbing the path.', art: levelArt(after.L), sound: fx.sfx.level, confetti: true, button: 'Continue' });
    const st = G.streakInfo().s, sc = G.STREAK_COINS[st], g = G.game(), sk = 'streak' + st + ':' + T;
    if (st > before.s && sc && !(g.paid || {})[sk]) {
      g.paid = { ...(g.paid || {}), [sk]: 1 }; G.saveGame(g); G.addCoins(sc, `${st}-day streak`);
      fx.moment({ kind: 'gold', title: `${st}-day streak!`, sub: 'Consistency pays. Spend these in the Treat shop.', art: `<div class="art">${FLAME('art')}</div>`, stats: [{ label: 'Bonus coins', value: sc, prefix: '+', color: 'var(--gold-d)' }], sound: fx.sfx.perfect, confetti: true });
    }
    const qd = Q.questsFor(T).filter(q => Q.isDone(q, T)).length;
    if (qd > before.qd) { fx.sfx.chest(); fx.toast('Quest complete! Open your chest on Quests.'); }
  },
  stepDone(gid, sid, on) {
    const c = G.cfg(), g = c.goals.find(x => x.id === gid), s = g && g.steps.find(x => x.id === sid);
    if (!s) return;
    ctx.act(() => {
      if (on && !s.done) { s.done = today(); G.saveCfg(c); G.award(today(), 'step:' + sid, 75); }
      else if (!on && s.done) { const was = s.done; s.done = null; G.saveCfg(c); const d = G.day(was); delete d.done['step:' + sid]; G.saveDay(was, d); }
    });
    if (on) { fx.sfx.level(); fx.toast('Life-goal step done. +75 XP'); }
  },
  rerender: () => render(),
};
function levelArt(n) {
  return `<svg class="art" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="54" fill="#ff7a1a"/><circle cx="60" cy="60" r="44" fill="#ff9a4d"/><text x="60" y="76" text-anchor="middle" font-family="Nunito,sans-serif" font-weight="900" font-size="46" fill="#fff">${n}</text></svg>`;
}

// ---------- chrome ----------
function topbarHTML() {
  const s = G.streakInfo(), lv = G.levelInfo(), lg = G.game().league || { tier: 0 };
  return `<span title="Day streak">${FLAME()}${s.s}</span>
    <span title="Streak freezes" style="color:var(--blue)">${ic('snow')}${s.fr}</span>
    <span title="Level" style="color:var(--orange)">${ic('star')}${lv.L}</span>
    <a href="#shop" title="Coins" class="coins">${shop_.COIN()}${G.coinInfo().bal.toLocaleString()}</a>
    <span title="League" style="color:${L.TIERS[lg.tier].color}">${ic('league')}</span>`;
}
function railHTML() {
  const T = today(), qs = Q.questsFor(T), lg = L.settle(), rows = L.table(G.wkStart(T), lg.tier), rk = L.rankOf(rows), s = G.streakInfo();
  return `<div class="topbar">${topbarHTML()}</div>
  <div class="card"><div class="row"><h3 class="sp">${esc(L.TIERS[lg.tier].name)} League</h3><a href="#league" class="small" style="color:var(--blue);font-weight:800">View</a></div>
    <p class="mut small">You're <b style="color:var(--head)">#${rk}</b> with ${G.weekXP(G.wkStart(T))} XP this week. ${rk <= 3 ? 'Promotion zone!' : rk >= 8 ? 'Demotion zone. Earn XP to climb.' : 'Top 3 move up.'}</p></div>
  <div class="card"><div class="row"><h3 class="sp">Daily quests</h3><a href="#quests" class="small" style="color:var(--blue);font-weight:800">View all</a></div>
    ${qs.map(q => { const p = Math.min(Q.progress(q, T), q.target); return `<div style="margin:10px 0"><div class="small" style="font-weight:800;color:var(--head)">${esc(q.label)}</div><div class="row" style="gap:8px;margin-top:6px"><div class="pbar sm gold sp"><i style="width:${p / q.target * 100}%"></i></div>${q.claimed ? ic('check') : CHEST(false, 'mini')}</div></div>`; }).join('')}</div>
  <div class="card"><div class="row" style="gap:12px">${FLAME()}<div><h3 style="margin:0">${s.s} day streak</h3><p class="mut small">${s.todayOk ? 'Today counts. Nice.' : s.hist[T] === 'sick' ? 'Paused while you recover.' : 'Check off 60% of today\'s habits to keep it.'}</p></div></div></div>`;
}
// Only touch the page when the markup actually changed (no needless repaints).
const setH = (el, h) => { if (el && el.__h !== h) { el.innerHTML = h; el.__h = h; } };
function navHTML() {
  setH($('#nav'), Object.entries(VIEWS).map(([k, x]) => `<a href="#${k}" class="${k === view ? 'on' : ''}">${ic(x.icon)}${x.label}</a>`).join(''));
  setH($('#tabbar'), TABS.map(k => k === 'more'
    ? `<a href="#more" aria-label="More" class="${['quests', 'league', 'goals', 'shop', 'money', 'body', 'progress', 'settings', 'more'].includes(view) ? 'on' : ''}">${ic('more')}</a>`
    : `<a href="#${k}" aria-label="${VIEWS[k].label}" class="${k === view ? 'on' : ''}">${ic(VIEWS[k].icon)}</a>`).join(''));
}
function moreHTML() {
  return `<h1 style="margin-bottom:16px">More</h1>${['quests', 'league', 'goals', 'shop', 'money', 'body', 'progress', 'settings'].map(k => `<a href="#${k}" class="habit" style="text-decoration:none"><span class="hi">${ic(VIEWS[k].icon)}</span><span class="nm">${VIEWS[k].label}</span></a>`).join('')}`;
}

// ---------- render ----------
let raf = 0;
export function render() {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(() => {
    navHTML();
    setH($('#topM'), topbarHTML());
    const rail = $('#rail'); if (getComputedStyle(rail).display !== 'none') setH(rail, railHTML());
    const el = $('#view'), a = document.activeElement;
    if (a && el.contains(a) && a.matches('input:not([type=checkbox]):not([type=file]),select,textarea')) return; // don't wipe what you're typing
    if (view === 'more') { el.innerHTML = moreHTML(); return; }
    VIEWS[view].v.render(el, ctx, !firstPaint[view]);
    firstPaint[view] = true;
  });
}

function route() {
  const h = location.hash.slice(1);
  view = VIEWS[h] || h === 'more' ? h : 'today';
  firstPaint[view] = false;
  if (document.activeElement && $('#view').contains(document.activeElement)) document.activeElement.blur(); // a focused field would block the new screen
  window.scrollTo(0, 0);
  render();
}

// ---------- events ----------
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a;
  for (const k in VIEWS) { const acts = VIEWS[k].v.actions; if (acts && acts[a]) { e.preventDefault(); acts[a](b, ctx, e); return; } }
});
document.addEventListener('focusout', () => setTimeout(() => { const a = document.activeElement; if (!a || a === document.body || !$('#view').contains(a)) render(); }, 0));

// ---------- boot ----------
async function boot() {
  await S.init();
  fx.setSound(G.cfg().sound !== false);
  S.subscribe(() => { fx.setSound(G.cfg().sound !== false); render(); });
  Sync.onStatus(st => {
    const map = { local: ['', 'Local only'], 'signed-out': ['bad', 'Not signed in'], idle: ['', 'Sync ready'], syncing: ['busy', 'Syncing…'], synced: ['ok', 'Synced'], offline: ['busy', 'Offline, will sync later'], error: ['bad', 'Sync problem'] }[st.state] || ['', st.state];
    $('#syncSide').innerHTML = `<i class="dot ${map[0]}"></i><span>${esc(map[1])}</span>`;
    $('#syncSide').title = st.msg || '';
    if (view === 'settings') { const l = $('#syncLabel'); if (l && Sync.user()) l.textContent = settings_.syncText(); else if (!l || !Sync.user()) render(); } // just the status line, not the whole screen
  });
  Sync.start();
  addEventListener('hashchange', route);
  let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(render, 200); });
  route();
  // Day rollover
  let T = today();
  setInterval(() => { if (today() !== T) { T = today(); render(); } }, 30000);
  setTimeout(welcomeMoments, 600);
  const dev = location.hostname === 'localhost' && !location.search.includes('sw=1');
  if ('serviceWorker' in navigator && location.protocol !== 'file:' && !dev) navigator.serviceWorker.register('sw.js').catch(() => {});
  // When a new version takes over, reload once so you see it right away.
  if ('serviceWorker' in navigator && navigator.serviceWorker.controller) { let r = false; navigator.serviceWorker.addEventListener('controllerchange', () => { if (!r) { r = true; location.reload(); } }); }
}
function welcomeMoments() {
  const g = G.game(), s = G.streakInfo(), y = addD(today(), -1);
  if (s.used.includes(y) && g.seenSaved !== y) {
    fx.moment({ kind: 'blue', title: 'Streak saved!', sub: `A streak freeze covered ${fmtD(y)}. Your ${s.s}-day streak lives on.`, art: `<div class="art" style="color:var(--blue)">${ic('snow', 'art')}</div>`, sound: fx.sfx.perfect, then: () => { const gg = G.game(); gg.seenSaved = y; G.saveGame(gg); } });
  }
  if (!Wrapped.maybeShow()) Review.maybeShow(); // one big recap per open
  const lg = L.settle();
  if (lg.last && !lg.seen) {
    const up = lg.last.to > lg.last.from, down = lg.last.to < lg.last.from;
    fx.moment({ title: up ? `Promoted to ${L.TIERS[lg.last.to].name}!` : down ? `Moved down to ${L.TIERS[lg.last.to].name}` : `You stayed in ${L.TIERS[lg.last.to].name}`, sub: `Last week you finished #${lg.last.rank} with ${lg.last.xp} XP.${down ? ' New week, new shot.' : ''}`, art: league_.shield(lg.last.to, 'art'), confetti: up, sound: up ? fx.sfx.level : fx.sfx.tap, stats: [{ label: 'Rank', value: lg.last.rank, prefix: '#', color: L.TIERS[lg.last.to].color }, { label: 'XP', value: lg.last.xp, color: 'var(--orange)' }], then: () => { const gg = G.game(); gg.league.seen = true; G.saveGame(gg); } });
  }
}
boot();
