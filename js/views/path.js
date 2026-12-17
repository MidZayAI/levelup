import * as G from '../game.js';
import * as Q from '../quests.js';
import * as fx from '../fx.js';
import { esc, ic, CHEST, $ } from '../util.js';

const UNITS = [
  ['Comeback season', 'Rebuild the basics: teeth, stretches, hoops.', '#ff7a1a', '#d45d00'],
  ['Building the habit', 'Stack days. Protect the streak.', '#2f6bff', '#1d4ed1'],
  ['Locked in', 'Workouts twice a week, every week.', '#19b5c9', '#0f8b9b'],
  ['Momentum', 'Your career plan starts taking shape.', '#e3a400', '#b58200'],
  ['New standard', 'This is just who you are now.', '#ff4f6d', '#d42c4b'],
];
const ZIG = [0, 48, 76, 48, 0, -48, -76, -48];
let open = null;

function nodeHTML(n, lv, c, g) {
  const boss = G.isBoss(n), chest = G.isChest(n);
  const done = n <= lv.L, cur = n === lv.L + 1;
  const x = ZIG[(n - 1) % ZIG.length];
  let cls = 'node', inner = '', bubble = '';
  if (chest) {
    const claimed = g.chests['L' + n];
    cls += ' chestn' + (done && !claimed ? ' ready' : done ? '' : ' locked');
    inner = CHEST(!!claimed);
  } else {
    cls += boss ? ' boss' : '';
    cls += done ? ' done' : cur ? ' cur' : '';
    inner = ic(boss ? 'crown' : done ? 'check' : cur ? 'star' : 'lock');
  }
  if (cur && !chest) bubble = `<span class="bubble">${boss ? (G.stepsDone(c) >= G.bossesNeeded(n) ? 'Boss · almost there' : 'Boss · needs a goal step') : 'Next level'}</span>`;
  if (cur && chest) bubble = `<span class="bubble">Chest ahead</span>`;
  return `<div style="position:relative;translate:${x}px 0;margin-bottom:${boss ? 14 : 8}px;z-index:${open === n ? 20 : 1}">
    <button class="${cls}" data-a="pnode" data-n="${n}" aria-label="Level ${n}${boss ? ' boss' : chest ? ' chest' : ''}">${bubble}${inner}<span class="lvn">${boss ? 'Boss ' : ''}${n}</span></button>
    ${open === n ? popHTML(n, lv, c, g) : ''}</div>`;
}
function popHTML(n, lv, c, g) {
  const boss = G.isBoss(n), chest = G.isChest(n), done = n <= lv.L, cur = n === lv.L + 1;
  if (chest) {
    const cl = g.chests['L' + n];
    if (cl) return `<div class="pop gray"><h3>Chest opened</h3><p>${esc(Q.rewardText(cl))}</p></div>`;
    if (done) return `<div class="pop"><h3>Level ${n} chest</h3><p>A big reward for reaching level ${n}.</p><button class="btn" data-a="pchest" data-n="${n}">Open chest</button></div>`;
    return `<div class="pop gray"><h3>Level ${n} chest</h3><p>Reach level ${n} to open it.</p></div>`;
  }
  if (boss) {
    const needSteps = G.bossesNeeded(n), have = G.stepsDone(c);
    const next = c.goals.map(g => ({ g, s: g.steps.find(x => !x.done) })).find(x => x.s);
    if (done) return `<div class="pop blue"><h3>Boss ${n} beaten</h3><p>You pushed a life goal forward to get here.</p></div>`;
    return `<div class="pop blue"><h3>Boss: level ${n}</h3><p>${have >= needSteps ? `Boss unlocked. Earn the XP to pass it.` : `Habits alone can't beat this one. Finish ${needSteps - have} life-goal step${needSteps - have > 1 ? 's' : ''} to pass.`}</p>
      ${have < needSteps && next ? `<p><b>${esc(next.s.text)}</b></p><button class="btn" data-a="step" data-g="${esc(next.g.id)}" data-s="${esc(next.s.id)}">Done · +75 XP</button>` : `<button class="btn" data-a="goto" data-v="today">Earn XP</button>`}</div>`;
  }
  if (done) return `<div class="pop gray"><h3>Level ${n} complete</h3><p>Nice work.</p></div>`;
  if (cur) return `<div class="pop"><h3>Level ${n}</h3><p>${lv.gated ? 'Beat the boss first.' : `${lv.need - lv.rest} XP to go.`}</p><div class="pbar" style="margin-bottom:12px;background:#0002"><i style="width:${lv.rest / lv.need * 100}%;background:#fff"></i></div><button class="btn" data-a="goto" data-v="today">Earn XP</button></div>`;
  return `<div class="pop gray"><h3>Level ${n}</h3><p>Locked. Keep climbing.</p></div>`;
}

export function render(el, ctx, first) {
  const c = ctx.c, g = G.game(), lv = G.levelInfo(c);
  const lastUnit = Math.floor((lv.L + 8) / 10) + 1;
  let h = `<h1 style="margin-bottom:4px">Your path</h1><p class="mut" style="margin-bottom:8px">Level nodes, chests every 5 levels, and a boss every 3rd level. Bosses only fall to life-goal steps.</p>`;
  for (let u = 0; u < lastUnit; u++) {
    const U = UNITS[u] || [`Unit ${u + 1}`, 'Keep climbing.', '#7a5af8', '#5b3fd6'];
    h += `<div class="unit" style="background:${U[2]};border-bottom-color:${U[3]}"><p class="small" style="font-weight:900;letter-spacing:.06em;text-transform:uppercase">Unit ${u + 1} · Levels ${u * 10 + 1}–${u * 10 + 10}</p><h2>${esc(U[0])}</h2><p>${esc(U[1])}</p></div><div class="path">`;
    for (let n = u * 10 + 1; n <= u * 10 + 10; n++) h += nodeHTML(n, lv, c, g);
    h += '</div>';
  }
  el.innerHTML = h;
  if (first) { open = null; const cur = el.querySelector('.node.cur') || el.querySelector('.node.chestn.ready'); if (cur) cur.scrollIntoView({ block: 'center' }); }
}

export const actions = {
  pnode(b, ctx) { const n = +b.dataset.n; open = open === n ? null : n; fx.sfx.tap(); ctx.rerender(); },
  pchest(b, ctx) {
    const n = +b.dataset.n; let reward;
    ctx.act(() => { reward = Q.openChest('path', 'L' + n); });
    open = null;
    chestMoment(reward, `Level ${n} chest`);
  },
  goto(b, ctx) { ctx.go(b.dataset.v); },
};
export function chestMoment(reward, title) {
  fx.moment({ title, sub: 'You got:', art: CHEST(false, 'art'), extra: `<p class="bignum" style="font-size:30px;margin:0 0 22px;color:var(--orange)">${esc(Q.rewardText(reward))}</p>`, sound: fx.sfx.chest, confetti: true,
    onShow: o => { const l = o.querySelector('.lid'); if (l) l.style.transform = 'rotate(-28deg) translate(-4px,-6px)'; } });
}
