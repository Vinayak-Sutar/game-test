// Force refresh, like The Game: compares this running build with the build GitHub Pages serves (arpg/version.json).
// - on the title screen a newer build reloads at once (nothing to lose); mid-run a banner offers "Refresh now"
// - "Force refresh" (title screen and the top-right menu) clears the offline caches, refreshes the service worker
//   and reloads through a cache-busting URL, so neither the HTTP cache nor the service worker can hand back old files.
import { BUILD } from '../version.js';

const $ = s => document.querySelector(s);
const fmt = b => (b && b.id ? b.id + (b.note ? ' · ' + b.note : '') : 'unknown');

async function fetchLive() {
  const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

export async function forceRefresh() {
  const msg = $('#updMsg'); if (msg) msg.textContent = 'Updating…';
  try {
    const within = (p, ms) => Promise.race([p, new Promise(res => setTimeout(res, ms))]);   // never let a stuck step block the reload
    if ('serviceWorker' in navigator) { const regs = await within(navigator.serviceWorker.getRegistrations(), 2000) || [];
      for (const reg of regs) { await within(reg.update().catch(() => {}), 2500); if (reg.waiting) reg.waiting.postMessage('skip'); } }
    if (window.caches) await within((async () => { for (const k of await caches.keys()) await caches.delete(k); })(), 2000);
  } catch (_) {}
  location.replace(location.pathname + '?u=' + Date.now());
}

export async function checkUpdate(manual) {
  const msg = $('#updMsg'), banner = $('#updBanner');
  try {
    const live = await fetchLive();
    if (live.id && live.id !== BUILD.id) {
      // still on the title screen: just take the new build (at most once a minute, in case the CDN is mid-update)
      const last = +sessionStorage.getItem('rw_autoRefresh') || 0;
      if (!$('#title').classList.contains('gone') && Date.now() - last > 60000) { sessionStorage.setItem('rw_autoRefresh', Date.now()); forceRefresh(); return true; }
      banner.hidden = false; banner.querySelector('span').textContent = 'New build available: ' + fmt(live);
      return true;
    }
    banner.hidden = true;
    if (manual && msg) msg.textContent = 'You are on the latest build.';
  } catch (e) {
    if (manual && msg) msg.textContent = navigator.onLine === false ? 'Offline.' : 'Could not reach the site (' + e.message + ').';
  }
  return false;
}

$('#buildInfo').textContent = 'Build ' + fmt(BUILD);
for (const id of ['#bForce', '#bForce2', '#bUpdNow']) $(id)?.addEventListener('click', forceRefresh);
// a quiet check right after launch, and whenever the tab comes back to the foreground
setTimeout(() => checkUpdate(false), 800);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(false); });
