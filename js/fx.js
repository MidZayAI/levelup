// Sounds, confetti, count-ups, toasts and full-screen moments.
import { $, esc } from './util.js';

let soundOn = true;
export const setSound = v => { soundOn = v; };
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
let ac;
function ctx() { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); return ac; } catch (e) { return null; } }
function notes(fs, { dur = 0.09, type = 'triangle', vol = 0.16, gap } = {}) {
  if (!soundOn) return; const a = ctx(); if (!a) return; const t = a.currentTime; gap = gap ?? dur;
  fs.forEach((f, i) => {
    const o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t + i * gap);
    g.gain.exponentialRampToValueAtTime(vol, t + i * gap + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + i * gap + dur * 2.2);
    o.connect(g).connect(a.destination); o.start(t + i * gap); o.stop(t + i * gap + dur * 2.4);
  });
}
export const sfx = {
  tap: () => notes([520], { dur: 0.04, vol: 0.08 }),
  check: () => notes([660, 990], { dur: 0.07 }),
  crit: () => notes([784, 1175, 1568], { dur: 0.06 }),
  undo: () => notes([440, 330], { dur: 0.06, vol: 0.08 }),
  key: m => notes([360 + m * 45], { dur: 0.05, vol: 0.1 }),
  level: () => notes([523, 659, 784, 1046, 1318], { dur: 0.1 }),
  perfect: () => notes([659, 784, 988, 1318], { dur: 0.09 }),
  chest: () => notes([392, 523, 659, 784, 1046], { dur: 0.07, type: 'square', vol: 0.07 }),
  fail: () => notes([300, 240], { dur: 0.12, vol: 0.08 }),
  timer: () => notes([880, 880, 1175], { dur: 0.12, gap: 0.18 }),
};

export function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 2600);
}

// Confetti on a canvas
export function confetti(n = 120) {
  if (reduce) return;
  const c = document.createElement('canvas'); c.className = 'confetti'; document.body.appendChild(c);
  const W = c.width = innerWidth * devicePixelRatio, H = c.height = innerHeight * devicePixelRatio, x = c.getContext('2d');
  const cols = ['#ff7a1a', '#2f6bff', '#ffc53d', '#19b5c9', '#ff4f6d', '#ffffff'];
  const ps = Array.from({ length: n }, () => ({ x: W / 2 + (Math.random() - 0.5) * W * 0.3, y: H * 0.35, vx: (Math.random() - 0.5) * 26, vy: -Math.random() * 26 - 8, r: Math.random() * 6 + 5, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.4, c: cols[Math.floor(Math.random() * cols.length)] }));
  let f = 0;
  setTimeout(() => c.remove(), 4000); // in case animation frames are paused
  (function step() {
    x.clearRect(0, 0, W, H);
    ps.forEach(p => { p.vy += 0.7; p.vx *= 0.985; p.x += p.vx; p.y += p.vy; p.a += p.va; x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillStyle = p.c; x.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); x.restore(); });
    if (++f < 140) requestAnimationFrame(step); else c.remove();
  })();
}

export function countUp(el, to, ms = 900, prefix = '', suffix = '') {
  if (reduce) { el.textContent = prefix + to + suffix; return; }
  const t0 = performance.now();
  (function step(t) { const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3); el.textContent = prefix + Math.round(to * e) + suffix; if (k < 1) requestAnimationFrame(step); })(t0);
}

// Floating "+XP" from an element
export function floatXP(el, text, crit) {
  if (!el) return; const r = el.getBoundingClientRect();
  const f = document.createElement('div'); f.className = 'floatxp' + (crit ? ' crit' : ''); f.textContent = text;
  f.style.left = (r.right - 60) + 'px'; f.style.top = (r.top + scrollY - 4) + 'px';
  document.body.appendChild(f); setTimeout(() => f.remove(), 1100);
}

// Full-screen moment: {kind, title, sub, stats:[{label,value,suffix}], button, extra}
let queue = [], showing = false;
export function moment(m) { queue.push(m); if (!showing) next(); }
function next() {
  const m = queue.shift(); if (!m) { showing = false; return; } showing = true;
  const o = $('#moment');
  o.className = 'moment on ' + (m.kind || '');
  o.innerHTML = `<div class="mbox" role="dialog" aria-modal="true" aria-labelledby="mtitle">
    ${m.art || ''}
    <h2 id="mtitle">${esc(m.title)}</h2>
    ${m.sub ? `<p class="msub">${esc(m.sub)}</p>` : ''}
    ${m.stats ? `<div class="mstats">${m.stats.map((s, i) => `<div class="mstat" style="--c:${s.color || 'var(--orange)'}"><b>${esc(s.label)}</b><span id="ms${i}">0</span></div>`).join('')}</div>` : ''}
    ${m.extra || ''}
    <button class="btn big pri" id="mbtn">${esc(m.button || 'Continue')}</button></div>`;
  (m.sound || (() => {}))();
  if (m.confetti) confetti();
  (m.stats || []).forEach((s, i) => typeof s.value === 'number' ? countUp($('#ms' + i), s.value, 900, s.prefix || '', s.suffix || '') : ($('#ms' + i).textContent = s.value));
  if (m.onShow) setTimeout(() => m.onShow(o), 380);
  o.scrollTop = 0;
  const b = $('#mbtn'); b.focus({ preventScroll: true });
  b.onclick = () => { o.className = 'moment'; o.innerHTML = ''; m.then && m.then(); setTimeout(next, 120); };
}
