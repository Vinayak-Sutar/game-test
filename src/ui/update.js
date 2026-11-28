// "Check for updates": compares this running build with the build GitHub Pages currently serves (version.json),
// and on request clears the offline caches, refreshes the service worker and reloads fresh.
// Also checks once on launch and shows a banner when a newer build is live.
import { BUILD } from '../version.js';

const $ = s => document.querySelector(s);
const fmt = b => (b && b.id ? b.id + (b.note ? ' · ' + b.note : '') : 'unknown');

async function fetchLive() {
  const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

export async function applyUpdate() {
  const msg = $('#updMsg'); if (msg) msg.textContent = 'Updating…';
  try {
    const within = (p, ms) => Promise.race([p, new Promise(res => setTimeout(res, ms))]);   // never let a stuck step block the update
    if ('serviceWorker' in navigator) { const reg = await within(navigator.serviceWorker.getRegistration(), 2000); if (reg) { await within(reg.update().catch(() => {}), 2500); if (reg.waiting) reg.waiting.postMessage('skip'); } }
    if (window.caches) await within((async () => { for (const k of await caches.keys()) await caches.delete(k); })(), 2000);
  } catch (_) {}
  // cache-busting query so even the HTTP cache can't hand back the old page
  location.replace(location.pathname + '?u=' + Date.now());
}

export async function checkUpdate(manual) {
  const msg = $('#updMsg'), banner = $('#updBanner');
  if (manual && msg) msg.textContent = 'Checking GitHub Pages for the latest build…';
  try {
    const live = await fetchLive();
    if (live.id && live.id !== BUILD.id) {
      banner.hidden = false; banner.querySelector('span').textContent = 'New build available: ' + fmt(live);
      if (msg) msg.textContent = 'You have ' + BUILD.id + '. Latest is ' + live.id + '.';
      return true;
    }
    banner.hidden = true;
    if (manual && msg) msg.textContent = 'You are on the latest build (' + BUILD.id + ').';
  } catch (e) {
    if (manual && msg) msg.textContent = navigator.onLine === false ? 'Offline: connect to the internet to check for updates.' : 'Could not reach the site (' + e.message + ').';
  }
  return false;
}

$('#buildInfo').textContent = 'Build ' + fmt(BUILD);
$('#bUpdate').addEventListener('click', () => checkUpdate(true));
$('#bUpdNow').addEventListener('click', applyUpdate);
$('#bForce').addEventListener('click', applyUpdate);
// quiet check shortly after launch (and whenever the app comes back to the foreground)
setTimeout(() => checkUpdate(false), 1500);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(false); });
