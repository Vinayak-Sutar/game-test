// Fullscreen button + iOS home-screen (standalone) handling. iPhone Safari has no fullscreen API,
// so there the only route is Share → Add to Home Screen; we detect that and show a tip instead.
const $ = s => document.querySelector(s);
const fsOK = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
const isFS = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
export const standalone = () => navigator.standalone === true || matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: standalone)').matches;
const IOS = /iP(hone|od|ad)/.test(navigator.platform || '') || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
document.body.classList.toggle('standalone', standalone());
function label() { for (const b of document.querySelectorAll('.bFull')) { b.hidden = standalone(); b.textContent = isFS() ? 'Exit fullscreen' : 'Fullscreen'; } }
function fail() { $('#fsMsg').textContent = IOS ? 'On iPhone: tap Share, then "Add to Home Screen", and open The Game from your Home Screen to play fullscreen.' : 'This view blocks fullscreen.'; }
export function goFull() {
  try {
    if (isFS()) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
    const d = document.documentElement, fs = d.requestFullscreen || d.webkitRequestFullscreen; if (!fs || !fsOK()) throw 0;
    const pr = fs.call(d, { navigationUI: 'hide' });
    const ok = () => { try { screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {}); } catch (_) {} };
    if (pr && pr.then) pr.then(ok).catch(fail); else ok();
  } catch (_) { fail(); }
}
for (const b of document.querySelectorAll('.bFull')) b.addEventListener('click', goFull);
document.addEventListener('fullscreenchange', label); document.addEventListener('webkitfullscreenchange', label); label();
if (IOS && !standalone() && !fsOK()) $('#fsMsg').textContent = 'Tip: Share, then "Add to Home Screen" to play fullscreen.';
for (const ev of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) document.addEventListener(ev, e => e.preventDefault(), { passive: false });
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {}));
