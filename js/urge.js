// Urge toolkit: your reasons, a breathing guide and a 10-minute timer to ride the urge out.
import { esc } from './util.js';
import * as fx from './fx.js';

const SWAPS = ['20 push-ups', 'Cold water on your face', 'Step outside', 'Go shoot around', 'Take a shower', 'Leave the room'];
let tick = 0, el = null;

export function open(reasons) {
  close();
  el = document.createElement('div');
  el.className = 'urge';
  el.innerHTML = `<div class="ubox" role="dialog" aria-modal="true" aria-labelledby="uTitle">
    <h2 id="uTitle">You've got this</h2>
    <p class="msub">Urges rise, peak and pass, usually within 10 to 15 minutes. Ride this one out.</p>
    ${reasons.length ? `<div class="reasons"><b>Why you're doing this</b><ul>${reasons.map(r => `<li>${esc(r)}</li>`).join('')}</ul></div>` : ''}
    <div class="breath"><i></i><span id="brTxt">Breathe in</span></div>
    <p class="utime" id="uTime">10:00</p>
    <p class="small mut" style="font-weight:800;margin:4px 0 8px">Or do one of these right now:</p>
    <div class="tags swaps">${SWAPS.map(s => `<span class="chip">${s}</span>`).join('')}</div>
    <button class="btn big pri" data-a="urgeWin" style="width:100%;margin-top:18px">I beat it · +10 XP</button>
    <button class="btn ghost" data-a="urgeClose" style="width:100%;margin-top:8px">Close</button></div>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('on'));
  const end = Date.now() + 10 * 60000, t0 = Date.now();
  let done = false;
  tick = setInterval(() => {
    const left = Math.max(0, end - Date.now()), m = Math.floor(left / 60000), sec = Math.floor(left / 1000) % 60;
    const tEl = el?.querySelector('#uTime'), b = el?.querySelector('#brTxt');
    if (tEl) tEl.textContent = left ? `${m}:${String(sec).padStart(2, '0')}` : 'Time! How do you feel?';
    if (b) b.textContent = ((Date.now() - t0) % 10000) < 4000 ? 'Breathe in' : 'Breathe out';
    if (!left && !done) { done = true; fx.sfx.timer(); }
  }, 250);
  el.querySelector('[data-a=urgeWin]').focus();
}

export function close() {
  clearInterval(tick);
  if (el) { el.remove(); el = null; }
}
